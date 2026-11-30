// MODO_DEMO: topes totales de 500 actividades y 30 empleados. Necesitan MySQL/MariaDB local.
require('./entorno-local');
process.env.MODO_DEMO = 'true';

const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, asignacion } = require('./ayuda');

const LLENA = { mensaje: 'La demostración llegó a su límite de datos. Se restablece cada día.' };

let contexto;
let admin;
let pedir;
let contar;
let jefa;
let uno;

before(async () => {
    contexto = await preparar();
    ({ admin, pedir, contar } = contexto);
    jefa = await contexto.iniciarSesion('jefa');
    uno = await contexto.iniciarSesion('empleado.uno');
}, { timeout: 330000 }); // puede esperar su turno por la base (hasta 300 s)

// Quedan los empleados 1 y 2 de la preparación y ninguna actividad
beforeEach(async () => {
    await admin.query('DELETE FROM actividades');
    await admin.query('DELETE FROM turnos');
    await admin.query('DELETE FROM activaciones WHERE empleado_id > 2');
    await admin.query('DELETE FROM empleados WHERE id > 2');
});

after(async () => {
    await contexto?.cerrar();
});

const sembrarActividades = cantidad => admin.query(
    'INSERT INTO actividades (empleado_id, descripcion, fecha) VALUES ?',
    [Array.from({ length: cantidad }, () => [1, 'Sembrada', '2026-03-01'])]
);
// Completa hasta el total pedido, contando los dos de la preparación. La mitad son bajas: también ocupan
const sembrarEmpleados = total => admin.query(
    `INSERT INTO empleados (nombre, apellido, dni, puesto, fecha_ingreso, estado, horario_entrada, horario_salida, activo)
     VALUES ?`,
    [Array.from({ length: total - 2 }, (_, i) =>
        ['Sembrado', 'Demo', `SEMBRADO${i}`, 'Tester', '2024-01-01', 'trabajando', '09:00', '17:00', i % 2])]
);
const cuantos = async tabla => (await admin.query(`SELECT COUNT(*) AS n FROM ${tabla}`))[0][0].n;

const guardar = (cantidad, sesion = jefa) => pedir('/guardarTareaYTurno', {
    sesion,
    metodo: 'POST',
    cuerpo: Array.from({ length: cantidad }, () => asignacion(1, 'Tarea', '2026-03-02', '09:00', '13:00'))
});
const ficha = dni => ({
    nombre: 'Visita', apellido: 'Demo', dni, puesto: 'Tester',
    fecha_ingreso: '2026-01-05', horario_entrada: '09:00', horario_salida: '17:00'
});
const darDeAlta = (dni, sesion = jefa) => pedir('/empleados', { sesion, metodo: 'POST', cuerpo: ficha(dni) });

const comprobarLlena = async res => {
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), LLENA);
};

test('se puede llegar a 500 actividades justas, y ni una más', async () => {
    await sembrarActividades(480);
    assert.equal((await guardar(20)).status, 200);
    assert.equal(await cuantos('actividades'), 500);

    const antes = await contar();
    await comprobarLlena(await guardar(1));
    assert.deepEqual(await contar(), antes);
});

test('un envío que pasaría de 500 se rechaza entero, aunque parte cupiera', async () => {
    await sembrarActividades(481);
    await comprobarLlena(await guardar(20));
    assert.deepEqual(await contar(), { actividades: 481, turnos: 0 });

    assert.equal((await guardar(19)).status, 200);
    assert.deepEqual(await contar(), { actividades: 500, turnos: 19 });
});

test('con el tope de actividades lleno se puede corregir y borrar, y borrar libera sitio', async () => {
    await sembrarActividades(499);
    assert.equal((await guardar(1)).status, 200);
    const [[{ id }]] = await admin.query('SELECT id FROM actividades WHERE turno_id IS NOT NULL');

    const correccion = await pedir(`/actividades/${id}`, {
        sesion: jefa,
        metodo: 'PUT',
        cuerpo: { descripcion: 'Corregida', turno: { fecha: '2026-03-02', horario_inicio: '10:00', horario_fin: '11:00' } }
    });
    assert.equal(correccion.status, 200);
    assert.equal((await pedir(`/actividades/${id}`, { sesion: jefa, metodo: 'DELETE' })).status, 200);
    assert.equal((await guardar(1)).status, 200);
});

test('se puede llegar a 30 empleados justos, contando las bajas, y ni uno más', async () => {
    await sembrarEmpleados(29);
    assert.equal((await darDeAlta('ALTA30')).status, 201);
    assert.equal(await cuantos('empleados'), 30);

    const codigos = await cuantos('activaciones');
    await comprobarLlena(await darDeAlta('ALTA31'));
    assert.equal(await cuantos('empleados'), 30);
    assert.equal(await cuantos('activaciones'), codigos);
    // Editar a quien ya existe no es un alta
    const edicion = await pedir('/empleados/1', { sesion: jefa, metodo: 'PUT', cuerpo: ficha('EDITADO1') });
    assert.equal(edicion.status, 200);
});

test('con los topes llenos siguen mandando la sesión y el permiso', async () => {
    await sembrarActividades(500);
    await sembrarEmpleados(30);
    for (const enviar of [sesion => guardar(1, sesion), sesion => darDeAlta('OTRO', sesion)]) {
        assert.equal((await enviar(null)).status, 401);
        assert.equal((await enviar(uno)).status, 403);
    }
});

test('si no se puede contar, responde 500 sin detalles internos', async () => {
    await admin.query('RENAME TABLE actividades TO actividades_oculta');
    try {
        const res = await guardar(1);
        assert.equal(res.status, 500);
        assert.deepEqual(await res.json(), { mensaje: 'Error interno del servidor' });
        assert.equal(await cuantos('turnos'), 0);
    } finally {
        await admin.query('RENAME TABLE actividades_oculta TO actividades');
    }
});

test('peticiones simultáneas tampoco superan las 500 actividades', async () => {
    await sembrarActividades(480);
    const respuestas = await Promise.all(Array.from({ length: 8 }, () => guardar(20)));
    const estados = respuestas.map(res => res.status);
    const total = await cuantos('actividades');
    assert.ok(total <= 500, `quedaron ${total} actividades; respuestas: ${estados.join(', ')}`);
});

test('peticiones simultáneas tampoco superan los 30 empleados', async () => {
    await sembrarEmpleados(29);
    const respuestas = await Promise.all(Array.from({ length: 8 }, (_, i) => darDeAlta(`SIMULTANEA${i}`)));
    const estados = respuestas.map(res => res.status);
    const total = await cuantos('empleados');
    assert.ok(total <= 30, `quedaron ${total} empleados; respuestas: ${estados.join(', ')}`);
});
