// MODO_DEMO: límites de entradas y de cambios por equipo. Necesitan MySQL/MariaDB local.
// Las pruebas van en orden: comparten los contadores del proceso.
require('./entorno-local');
process.env.MODO_DEMO = 'true';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, asignacion, CONTRASENA } = require('./ayuda');

const DEMASIADAS = { mensaje: 'Demasiadas peticiones. Espera 15 minutos y vuelve a probar.' };

let contexto;
let admin;
let pedir;
let entrar;
let jefa;
let uno;

before(async () => {
    contexto = await preparar();
    ({ admin, pedir, entrar } = contexto);
}, { timeout: 330000 }); // puede esperar su turno por la base (hasta 300 s)

after(async () => {
    await contexto?.cerrar();
});

const contarSesiones = async () => (await admin.query('SELECT COUNT(*) AS n FROM sesiones'))[0][0].n;

test('tras 30 entradas, correctas o no, la 31 responde 429 aunque la contraseña sea buena', async () => {
    jefa = await contexto.iniciarSesion('jefa'); // 1
    uno = await contexto.iniciarSesion('empleado.uno'); // 2
    for (let i = 3; i <= 4; i++) {
        assert.equal((await entrar('jefa', 'contraseña-errónea-123')).status, 401, `entrada ${i}`);
    }
    assert.equal((await entrar('', '')).status, 400); // 5

    for (let i = 6; i <= 30; i++) {
        const res = await entrar(i % 2 ? 'jefa' : 'empleado.uno', CONTRASENA);
        assert.equal(res.status, 200, `entrada ${i}`);
        assert.match(res.headers.get('ratelimit-policy'), /q=30; w=900/);
    }

    const sesiones = await contarSesiones();
    for (const usuario of ['jefa', 'empleado.uno', 'otro']) {
        const res = await entrar(usuario);
        assert.equal(res.status, 429, usuario);
        assert.deepEqual(await res.json(), DEMASIADAS);
        assert.deepEqual(res.headers.getSetCookie(), []);
    }
    assert.equal(await contarSesiones(), sesiones);
    // Las sesiones abiertas siguen sirviendo
    assert.equal((await pedir('/sesion', { sesion: jefa })).status, 200);
});

test('los 100 cambios se comparten entre rutas y cuentas; el 101 responde 429 y no cambia nada', async () => {
    const turno = { fecha: '2026-03-02', horario_inicio: '09:00', horario_fin: '13:00' };
    const una = asignacion(1, 'Tarea', turno.fecha, turno.horario_inicio, turno.horario_fin);
    let hechos = 0;
    const cambiar = async (status, ruta, metodo, cuerpo, sesion = jefa) => {
        const res = await pedir(ruta, { sesion, metodo, cuerpo });
        hechos++;
        assert.equal(res.status, status, `cambio ${hechos}: ${metodo} ${ruta}`);
        assert.match(res.headers.get('ratelimit-policy'), /q=100; w=900/, `${metodo} ${ruta}`);
    };

    // Sin sesión o sin token no gastan cupo
    for (let i = 0; i < 5; i++) {
        assert.equal((await pedir('/empleados', { metodo: 'POST', cuerpo: {} })).status, 401);
        assert.equal((await pedir('/empleados',
            { sesion: { ...jefa, csrf: 'falso' }, metodo: 'POST', cuerpo: {} })).status, 403);
    }

    await cambiar(200, '/guardarTareaYTurno', 'POST', [una]);
    const [[{ id }]] = await admin.query('SELECT id FROM actividades');
    await cambiar(200, `/actividades/${id}`, 'PUT', { descripcion: 'Corregida', turno });
    await cambiar(200, `/mis/actividades/${id}/hecha`, 'PUT', { hecha: true }, uno);
    await cambiar(200, `/actividades/${id}/pendiente`, 'PUT');
    await cambiar(201, '/mis/asistencias/entrada', 'POST', undefined, uno);
    await cambiar(200, '/mis/asistencias/salida', 'POST', undefined, uno);
    await cambiar(400, '/empleados', 'POST', {});
    await cambiar(400, '/empleados/1', 'PUT', {});
    await cambiar(403, '/empleados/1/activo', 'PUT', { activo: false });
    await cambiar(403, '/empleados/1/codigo', 'POST');
    await cambiar(400, '/asistencias/1', 'PUT', {});
    await cambiar(404, '/actividades/999999', 'DELETE');
    while (hechos < 100) await cambiar(400, '/guardarTareaYTurno', 'POST', []);

    const foto = async () => {
        const consultar = async tabla => (await admin.query(`SELECT * FROM ${tabla} ORDER BY id`))[0];
        return {
            actividades: await consultar('actividades'),
            turnos: await consultar('turnos'),
            asistencias: await consultar('asistencias'),
            empleados: await consultar('empleados')
        };
    };
    const antes = await foto();
    const ficha = {
        nombre: 'Visita', apellido: 'Demo', dni: 'VISITA1', puesto: 'Tester',
        fecha_ingreso: '2026-01-05', horario_entrada: '09:00', horario_salida: '17:00'
    };
    const [asistencia] = antes.asistencias;
    const peticiones = [
        ['POST', '/guardarTareaYTurno', [una]],
        ['POST', '/empleados', ficha],
        ['PUT', '/empleados/1', ficha],
        ['PUT', '/empleados/1/activo', { activo: false }],
        ['POST', '/empleados/1/codigo'],
        ['PUT', `/actividades/${id}`, { descripcion: 'Otra', turno }],
        ['DELETE', `/actividades/${id}`],
        ['PUT', `/actividades/${id}/pendiente`],
        ['PUT', `/asistencias/${asistencia.id}`, { entrada: '2026-03-02 09:00', salida: '2026-03-02 10:00' }],
        ['PUT', `/mis/actividades/${id}/hecha`, { hecha: true }, uno],
        ['POST', '/mis/asistencias/entrada', undefined, uno],
        ['POST', '/mis/asistencias/salida', undefined, uno]
    ];
    for (const [metodo, ruta, cuerpo, sesion = jefa] of peticiones) {
        const res = await pedir(ruta, { sesion, metodo, cuerpo });
        assert.equal(res.status, 429, `${metodo} ${ruta}`);
        assert.deepEqual(await res.json(), DEMASIADAS);
    }
    assert.deepEqual(await foto(), antes);

    // Consultar y salir no son cambios limitados
    assert.equal((await pedir('/empleados', { sesion: jefa })).status, 200);
    assert.equal((await pedir('/mis/actividades', { sesion: uno })).status, 200);
    assert.equal((await pedir('/sesion', { sesion: uno, metodo: 'DELETE' })).status, 204);
});
