// Sin MODO_DEMO nada de la demostración se aplica. Necesitan MySQL/MariaDB local.
require('./entorno-local');
process.env.MODO_DEMO = ''; // vacía y no ausente: así un .env no puede activarla

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { preparar, asignacion, CONTRASENA } = require('./ayuda');

let contexto;
let admin;
let pedir;
let jefa;

before(async () => {
    contexto = await preparar();
    ({ admin, pedir } = contexto);
    jefa = await contexto.iniciarSesion('jefa');
}, { timeout: 330000 }); // puede esperar su turno por la base (hasta 300 s)

after(async () => {
    await contexto?.cerrar();
});

test('solo el valor exacto "true" activa el modo', () => {
    const casos = [['', false], ['false', false], ['TRUE', false], ['1', false], ['si', false], ['true', true]];
    for (const [valor, esperado] of casos) {
        const { status, stdout, stderr } = spawnSync(
            process.execPath,
            ['-e', "process.stdout.write(String(require('./dist/config/env').modoDemo))"],
            {
                cwd: path.join(__dirname, '..'),
                env: { ...process.env, MODO_DEMO: valor },
                encoding: 'utf8',
                timeout: 10000
            }
        );
        assert.equal(status, 0, stderr);
        assert.equal(stdout, String(esperado), JSON.stringify(valor));
    }
});

test('GET /demo no existe, ni sin sesión ni como administrador', async () => {
    for (const sesion of [undefined, jefa]) {
        const res = await pedir('/demo', { sesion });
        assert.equal(res.status, 404);
        assert.doesNotMatch(await res.text(), /demo\.admin|demo-portfolio/);
    }
});

test('la baja, la reactivación, el código y la activación funcionan', async () => {
    const activo = async () => (await admin.query('SELECT activo FROM empleados WHERE id = 2'))[0][0].activo;
    for (const valor of [false, true]) {
        const res = await pedir('/empleados/2/activo', { sesion: jefa, metodo: 'PUT', cuerpo: { activo: valor } });
        assert.equal(res.status, 200);
        assert.equal(Boolean(await activo()), valor);
    }

    const alta = await pedir('/empleados/2/codigo', { sesion: jefa, metodo: 'POST' });
    assert.equal(alta.status, 201);
    const { codigo } = await alta.json();
    const activacion = await pedir('/activacion',
        { metodo: 'POST', cuerpo: { codigo, usuario: 'empleado.dos', contrasena: CONTRASENA } });
    assert.equal(activacion.status, 200);
    assert.equal((await contexto.entrar('empleado.dos')).status, 200);
});

test('no se limitan las entradas correctas', async () => {
    for (let i = 1; i <= 35; i++) {
        const res = await contexto.entrar('jefa');
        assert.equal(res.status, 200, `entrada ${i}`);
        assert.doesNotMatch(res.headers.get('ratelimit-policy') ?? '', /q=30;/);
    }
});

test('no se limitan los cambios', async () => {
    for (let i = 1; i <= 105; i++) {
        const res = await pedir('/actividades/999999/pendiente', { sesion: jefa, metodo: 'PUT' });
        assert.equal(res.status, 404, `cambio ${i}`);
        assert.equal(res.headers.get('ratelimit-policy'), null);
    }
});

test('no hay tope total de actividades ni de empleados', async () => {
    await admin.query('INSERT INTO actividades (empleado_id, descripcion, fecha) VALUES ?',
        [Array.from({ length: 500 }, () => [1, 'Sembrada', '2026-03-01'])]);
    await admin.query(
        `INSERT INTO empleados (nombre, apellido, dni, puesto, fecha_ingreso, estado, horario_entrada, horario_salida)
         VALUES ?`,
        [Array.from({ length: 28 }, (_, i) =>
            ['Sembrado', 'Prueba', `SEMBRADO${i}`, 'Tester', '2024-01-01', 'trabajando', '09:00', '17:00'])]
    );
    try {
        const guardado = await pedir('/guardarTareaYTurno', {
            sesion: jefa, metodo: 'POST', cuerpo: [asignacion(1, 'Una más', '2026-03-02', '09:00', '13:00')]
        });
        assert.equal(guardado.status, 200);
        assert.deepEqual(await contexto.contar(), { actividades: 501, turnos: 1 });

        const alta = await pedir('/empleados', {
            sesion: jefa,
            metodo: 'POST',
            cuerpo: {
                nombre: 'Uno', apellido: 'Más', dni: 'ALTA31', puesto: 'Tester',
                fecha_ingreso: '2026-01-05', horario_entrada: '09:00', horario_salida: '17:00'
            }
        });
        assert.equal(alta.status, 201);
        const [[{ n }]] = await admin.query('SELECT COUNT(*) AS n FROM empleados');
        assert.equal(n, 31);
    } finally {
        await admin.query('DELETE FROM actividades');
        await admin.query('DELETE FROM turnos');
        await admin.query('DELETE FROM activaciones WHERE empleado_id > 2');
        await admin.query('DELETE FROM empleados WHERE id > 2');
    }
});

test('se admiten más de 20 asignaciones y descripciones de más de 500 caracteres, también al corregir', async () => {
    const turno = { fecha: '2026-03-02', horario_inicio: '09:00', horario_fin: '13:00' };
    const una = asignacion(1, 'a'.repeat(501), turno.fecha, turno.horario_inicio, turno.horario_fin);
    const guardado = await pedir('/guardarTareaYTurno',
        { sesion: jefa, metodo: 'POST', cuerpo: Array.from({ length: 21 }, () => una) });
    assert.equal(guardado.status, 200);
    assert.deepEqual(await contexto.contar(), { actividades: 21, turnos: 21 });

    const [[{ id }]] = await admin.query('SELECT MIN(id) AS id FROM actividades');
    const res = await pedir(`/actividades/${id}`,
        { sesion: jefa, metodo: 'PUT', cuerpo: { descripcion: 'b'.repeat(2000), turno } });
    assert.equal(res.status, 200);
    const [[fila]] = await admin.query('SELECT descripcion FROM actividades WHERE id = ?', [id]);
    assert.equal(fila.descripcion.length, 2000);
});
