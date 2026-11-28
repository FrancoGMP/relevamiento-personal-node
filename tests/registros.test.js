// Pruebas de las correcciones del administrador, las tareas hechas y la asistencia. Necesitan MySQL/MariaDB encendido.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { preparar, asignacion, CONTRASENA, TEST_DB } = require('./ayuda');

const SIN_SESION = { mensaje: 'Inicia sesión para continuar' };
const SIN_PERMISO = { mensaje: 'No tienes permiso para hacer esto' };
const CSRF = { mensaje: 'La petición no es válida. Recarga la página.' };
const NO_ACTIVIDAD = { mensaje: 'La actividad no existe' };
const SOLO_HOY = { mensaje: 'Solo puedes deshacerlo el mismo día. Pide al administrador que lo corrija.' };
const YA_ENTRO = { mensaje: 'Ya registraste la entrada. Registra primero la salida.' };
const SIN_ABIERTA = { mensaje: 'No hay una entrada abierta. Pide al administrador que la corrija.' };
const SOLAPE = { mensaje: 'Se solapa con otro registro del empleado' };

let contexto;
let admin;
let pedir;
let jefa;
let uno; // Sesión del empleado 1
let dos; // Sesión del empleado 2

before(async () => {
    contexto = await preparar();
    ({ admin, pedir } = contexto);
    await admin.query(`
        INSERT INTO usuarios (usuario, password_hash, rol, empleado_id)
        SELECT 'empleado.dos', password_hash, 'empleado', 2 FROM usuarios WHERE usuario = 'empleado.uno'
    `);
    jefa = await contexto.iniciarSesion('jefa');
    uno = await contexto.iniciarSesion('empleado.uno');
    dos = await contexto.iniciarSesion('empleado.dos');
});

beforeEach(async () => {
    await admin.query('DELETE FROM actividades; DELETE FROM turnos; DELETE FROM asistencias;');
});

after(async () => {
    await contexto?.cerrar();
});

const filas = async (sql, valores) => (await admin.query(sql, valores))[0];
const actividades = () => filas(`
    SELECT id, empleado_id, descripcion, turno_id,
           DATE_FORMAT(completada_en, '%Y-%m-%d %H:%i:%s') AS completada_en
    FROM actividades ORDER BY id`);
const turnos = () => filas(`
    SELECT id, empleado_id, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, horario_inicio, horario_fin
    FROM turnos ORDER BY id`);
const asistencias = () => filas(`
    SELECT id, empleado_id, DATE_FORMAT(entrada, '%Y-%m-%d %H:%i:%s') AS entrada,
           DATE_FORMAT(salida, '%Y-%m-%d %H:%i:%s') AS salida
    FROM asistencias ORDER BY id`);
const estado = async () => ({ actividades: await actividades(), turnos: await turnos(), asistencias: await asistencias() });

const comprobar = async (res, codigo, cuerpo, caso) => {
    assert.equal(res.status, codigo, caso);
    if (cuerpo) assert.deepEqual(await res.json(), cuerpo, caso);
};

// Crea una actividad por la API y devuelve su fila
async function crear(empleadoId = 1, descripcion = 'tarea') {
    const res = await pedir('/guardarTareaYTurno', {
        sesion: jefa, metodo: 'POST',
        cuerpo: [asignacion(empleadoId, descripcion, '2026-03-02', '09:00', '13:00')]
    });
    assert.equal(res.status, 200);
    return (await actividades()).at(-1);
}

const cambio = (otros = {}) => ({
    descripcion: 'corregida',
    turno: { fecha: '2026-04-10', horario_inicio: '22:00', horario_fin: '06:00' },
    ...otros
});
const editar = (id, cuerpo = cambio()) => pedir(`/actividades/${id}`, { sesion: jefa, metodo: 'PUT', cuerpo });
const borrar = id => pedir(`/actividades/${id}`, { sesion: jefa, metodo: 'DELETE' });
const marcar = (id, hecha, sesion = uno) =>
    pedir(`/mis/actividades/${id}/hecha`, { sesion, metodo: 'PUT', cuerpo: { hecha } });
const entrada = (sesion = uno) => pedir('/mis/asistencias/entrada', { sesion, metodo: 'POST' });
const salida = (sesion = uno) => pedir('/mis/asistencias/salida', { sesion, metodo: 'POST' });
const mias = async (sesion = uno) => (await pedir('/mis/asistencias', { sesion })).json();
const corregir = (id, cuerpo) => pedir(`/asistencias/${id}`, { sesion: jefa, metodo: 'PUT', cuerpo });
const rango = (desde, hasta) => ({ entrada: desde, salida: hasta });

// Registro con horas fijas
const registro = async (desde, hasta, empleadoId = 1) => (await admin.query(
    'INSERT INTO asistencias (empleado_id, entrada, salida) VALUES (?, ?, ?)', [empleadoId, desde, hasta]
))[0].insertId;
// Entrada sin salida registrada hace los minutos indicados
const abiertaHace = async (minutos, empleadoId = 1) => (await admin.query(
    'INSERT INTO asistencias (empleado_id, entrada) VALUES (?, NOW() - INTERVAL ? MINUTE)', [empleadoId, minutos]
))[0].insertId;
// Momento según el reloj de la base, desplazado en minutos
const momento = async minutos => (await filas(
    "SELECT DATE_FORMAT(NOW() + INTERVAL ? MINUTE, '%Y-%m-%d %H:%i:%s') AS m", [minutos]
))[0].m;

const rutasDeAdmin = (actividad, asistencia) => [
    ['PUT', `/actividades/${actividad}`, cambio()],
    ['DELETE', `/actividades/${actividad}`],
    ['PUT', `/actividades/${actividad}/pendiente`],
    ['GET', '/empleados/1/asistencias'],
    ['PUT', `/asistencias/${asistencia}`, rango('2026-03-02 09:00', '2026-03-02 10:00')]
];
const rutasPropias = actividad => [
    ['GET', '/mis/actividades'],
    ['PUT', `/mis/actividades/${actividad}/hecha`, { hecha: true }],
    ['GET', '/mis/asistencias'],
    ['POST', '/mis/asistencias/entrada'],
    ['POST', '/mis/asistencias/salida']
];

async function datosParaPermisos() {
    const { id } = await crear();
    const asistencia = await abiertaHace(60);
    return { id, asistencia, antes: await estado() };
}

// Permisos y CSRF

test('correcciones y rutas propias: sin sesión responden 401 y no cambian nada', async () => {
    const { id, asistencia, antes } = await datosParaPermisos();
    for (const [metodo, ruta, cuerpo] of [...rutasDeAdmin(id, asistencia), ...rutasPropias(id)]) {
        const res = await pedir(ruta, { metodo, cuerpo, cabeceras: { 'X-CSRF-Token': jefa.csrf } });
        await comprobar(res, 401, SIN_SESION, `${metodo} ${ruta}`);
    }
    assert.deepEqual(await estado(), antes);
});

test('un empleado no usa las correcciones del administrador, ni sobre sí mismo', async () => {
    const { id, asistencia, antes } = await datosParaPermisos();
    for (const [metodo, ruta, cuerpo] of rutasDeAdmin(id, asistencia)) {
        await comprobar(await pedir(ruta, { sesion: uno, metodo, cuerpo }), 403, SIN_PERMISO, `${metodo} ${ruta}`);
    }
    assert.deepEqual(await estado(), antes);
});

test('el administrador no usa las rutas propias del empleado', async () => {
    const { id, antes } = await datosParaPermisos();
    for (const [metodo, ruta, cuerpo] of rutasPropias(id)) {
        await comprobar(await pedir(ruta, { sesion: jefa, metodo, cuerpo }), 403, SIN_PERMISO, `${metodo} ${ruta}`);
    }
    assert.deepEqual(await estado(), antes);
});

test('sin token CSRF, con uno erróneo o con el de otra sesión no se modifica nada', async () => {
    const { id, asistencia, antes } = await datosParaPermisos();
    const grupos = [[jefa, rutasDeAdmin(id, asistencia), uno], [uno, rutasPropias(id), dos]];
    for (const [sesion, rutas, otra] of grupos) {
        for (const token of [undefined, '', 'x'.repeat(sesion.csrf.length), otra.csrf]) {
            for (const [metodo, ruta, cuerpo] of rutas.filter(([m]) => m !== 'GET')) {
                const res = await pedir(ruta, { sesion, metodo, cuerpo, cabeceras: { 'X-CSRF-Token': token } });
                await comprobar(res, 403, CSRF, `${metodo} ${ruta}`);
            }
        }
    }
    assert.deepEqual(await estado(), antes);
});

// Lo ajeno

test('un empleado solo ve sus actividades y asistencias', async () => {
    await crear(1, 'de uno');
    await crear(2, 'de dos');
    await registro('2026-03-02 09:00', '2026-03-02 10:00', 1);
    const idDos = await registro('2026-03-03 09:00', '2026-03-03 10:00', 2);

    const lista = await (await pedir('/mis/actividades?empleado_id=1', { sesion: dos })).json();
    assert.deepEqual(lista.map(a => a.descripcion), ['de dos']);
    assert.equal(lista[0].completada_en, null);
    assert.equal(lista[0].puede_deshacer, false);
    assert.deepEqual((await mias(dos)).map(a => a.id), [idDos]);
});

test('marcar o deshacer una actividad ajena responde 404, como una inexistente, sin cambiarla', async () => {
    const { id } = await crear(2);
    for (const hecha of [true, false]) {
        await comprobar(await marcar(id, hecha), 404, NO_ACTIVIDAD);
        await comprobar(await marcar(999999, hecha), 404, NO_ACTIVIDAD);
    }
    assert.equal((await actividades())[0].completada_en, null);

    assert.equal((await marcar(id, true, dos)).status, 200);
    const antes = await actividades();
    await comprobar(await marcar(id, false), 404, NO_ACTIVIDAD);
    await comprobar(await pedir(`/mis/actividades/${id}/hecha`, {
        sesion: uno, metodo: 'PUT', cuerpo: { hecha: false, empleado_id: 2 }
    }), 404, NO_ACTIVIDAD);
    assert.deepEqual(await actividades(), antes);
});

test('la entrada y la salida ignoran el empleado y la hora que envíe el navegador', async () => {
    await abiertaHace(60, 2);
    const cuerpo = { empleado_id: 2, entrada: '2020-01-01 00:00', salida: '2020-01-01 01:00' };
    await comprobar(await pedir('/mis/asistencias/salida', { sesion: uno, metodo: 'POST', cuerpo }), 400, SIN_ABIERTA);
    const desde = await momento(0);
    await comprobar(await pedir('/mis/asistencias/entrada', { sesion: uno, metodo: 'POST', cuerpo }),
        201, { mensaje: 'Entrada registrada' });
    const [ajena, propia] = await asistencias();
    assert.equal(ajena.salida, null);
    assert.equal(propia.empleado_id, 1);
    assert.ok(propia.entrada >= desde && propia.entrada <= await momento(0));
});

// Tareas hechas

test('marcar es repetible sin cambiar la hora, y se puede deshacer el mismo día', async () => {
    const { id } = await crear();
    await comprobar(await marcar(id, false), 200, { mensaje: 'Tarea marcada como pendiente' });
    await comprobar(await marcar(id, true), 200, { mensaje: 'Tarea marcada como hecha' });
    await admin.query('UPDATE actividades SET completada_en = CURDATE()');
    const antes = await actividades();
    assert.equal((await marcar(id, true)).status, 200);
    assert.deepEqual(await actividades(), antes);

    const [vista] = await (await pedir('/mis/actividades', { sesion: uno })).json();
    assert.equal(vista.puede_deshacer, true);
    assert.equal((await marcar(id, false)).status, 200);
    assert.equal((await actividades())[0].completada_en, null);
});

test('lo marcado otro día no se puede deshacer, aunque haga un minuto', async () => {
    const { id } = await crear();
    await admin.query('UPDATE actividades SET completada_en = CURDATE() - INTERVAL 1 SECOND');
    const antes = await actividades();
    const [vista] = await (await pedir('/mis/actividades', { sesion: uno })).json();
    assert.equal(vista.puede_deshacer, false);
    await comprobar(await marcar(id, false), 400, SOLO_HOY);
    assert.equal((await marcar(id, true)).status, 200, 'volver a marcar no renueva el plazo');
    await comprobar(await marcar(id, false), 400, SOLO_HOY);
    assert.deepEqual(await actividades(), antes);
});

test('marcar rechaza valores no booleanos e identificadores no válidos', async () => {
    const { id } = await crear();
    for (const hecha of [undefined, null, 'true', 1, 0]) {
        await comprobar(await marcar(id, hecha), 400, { mensaje: 'La petición no es válida' });
    }
    for (const malo of ['abc', '0', '-1', '1.5']) {
        assert.equal((await marcar(malo, true)).status, 400, malo);
    }
    assert.equal((await actividades())[0].completada_en, null);
});

// Entradas y salidas

test('entrada y salida: no admite dos entradas ni salida sin entrada, y permite otra jornada', async () => {
    await comprobar(await salida(), 400, SIN_ABIERTA);
    assert.equal((await entrada()).status, 201);
    await comprobar(await entrada(), 400, YA_ENTRO);
    assert.equal((await mias())[0].abierta, true);
    await comprobar(await salida(), 200, { mensaje: 'Salida registrada' });
    await comprobar(await salida(), 400, SIN_ABIERTA);
    assert.equal((await entrada()).status, 201);
    assert.equal((await asistencias()).length, 2);
});

test('una jornada que cruza la medianoche se cierra con la salida', async () => {
    // Entrada a las 23:59 de ayer, o hace una hora si eso quedara a más de 15 horas
    await admin.query(`
        INSERT INTO asistencias (empleado_id, entrada)
        VALUES (1, IF(HOUR(NOW()) < 15, CURDATE() - INTERVAL 1 MINUTE, NOW() - INTERVAL 1 HOUR))`);
    await comprobar(await entrada(), 400, YA_ENTRO);
    assert.equal((await salida()).status, 200);
    const [fila] = await asistencias();
    assert.ok(fila.salida > fila.entrada);
});

test('hasta 16 horas la entrada sigue abierta y se puede cerrar', async () => {
    await abiertaHace(16 * 60 - 1);
    assert.equal((await mias())[0].abierta, true);
    await comprobar(await entrada(), 400, YA_ENTRO);
    assert.equal((await salida()).status, 200);
});

test('pasadas 16 horas la entrada queda pendiente: no se cierra y se puede entrar de nuevo', async () => {
    const vieja = await abiertaHace(16 * 60 + 1);
    assert.equal((await mias())[0].abierta, false);
    await comprobar(await salida(), 400, SIN_ABIERTA);
    assert.equal((await entrada()).status, 201);
    assert.equal((await salida()).status, 200);
    const [pendiente, nueva] = await asistencias();
    assert.equal(pendiente.id, vieja);
    assert.equal(pendiente.salida, null);
    assert.notEqual(nueva.salida, null);
});

test('los listados de asistencia devuelven los 30 más recientes', async () => {
    for (let dia = 1; dia <= 31; dia++) {
        const fecha = `2026-01-${String(dia).padStart(2, '0')}`;
        await registro(`${fecha} 09:00`, `${fecha} 10:00`);
    }
    const propios = await mias();
    const deAdmin = await (await pedir('/empleados/1/asistencias', { sesion: jefa })).json();
    assert.equal(propios.length, 30);
    assert.equal(propios[0].entrada, '2026-01-31 09:00:00');
    assert.equal(propios.at(-1).entrada, '2026-01-02 09:00:00');
    assert.deepEqual(deAdmin, propios);
});

// Concurrencia: retiene la fila del empleado para que las entradas coincidan de verdad
test('varias entradas simultáneas dejan una sola jornada abierta', async () => {
    const bloqueo = await mysql.createConnection({ ...contexto.servidor, database: TEST_DB });
    let enCurso;
    try {
        await bloqueo.beginTransaction();
        await bloqueo.query('SELECT id FROM empleados WHERE id = 1 FOR UPDATE');
        enCurso = Array.from({ length: 5 }, () => entrada());
        let esperando = 0;
        for (let intento = 0; intento < 40 && esperando < 5; intento++) {
            await new Promise(resolve => setTimeout(resolve, 150));
            const [fila] = await filas(`
                SELECT COUNT(*) AS n FROM information_schema.innodb_trx t
                JOIN information_schema.processlist p ON p.id = t.trx_mysql_thread_id
                WHERE p.db = ? AND t.trx_state = 'LOCK WAIT'`, [TEST_DB]);
            esperando = Number(fila.n);
        }
        assert.equal(esperando, 5, 'las peticiones no llegaron a coincidir');
    } finally {
        await bloqueo.rollback();
        await bloqueo.end();
    }
    const respuestas = await Promise.all(enCurso);
    assert.deepEqual(respuestas.map(r => r.status).sort(), [201, 400, 400, 400, 400]);
    assert.equal((await asistencias()).length, 1);
});

// Correcciones de asistencia

test('corregir admite T, medianoche, 24 horas justas y cerrar una entrada pendiente', async () => {
    const id = await abiertaHace(20 * 60);
    const casos = [
        [rango('2026-03-02T22:00', '2026-03-03T06:00'), '2026-03-02 22:00:00', '2026-03-03 06:00:00'],
        [rango('2026-03-02 09:00:30', '2026-03-03 09:00:30'), '2026-03-02 09:00:30', '2026-03-03 09:00:30']
    ];
    for (const [cuerpo, desde, hasta] of casos) {
        await comprobar(await corregir(id, cuerpo), 200, { mensaje: 'Cambios guardados' });
        const [fila] = await asistencias();
        assert.deepEqual([fila.entrada, fila.salida], [desde, hasta]);
    }
});

test('corregir rechaza datos e identificadores no válidos sin cambiar nada', async () => {
    const id = await registro('2026-03-02 09:00', '2026-03-02 10:00');
    const antes = await asistencias();
    const bien = '2026-03-02 09:00';
    const casos = [
        {}, [], { entrada: bien }, rango(null, null), rango('2026-02-30 09:00', null), rango('2026-03-02', null),
        rango('2026-03-02 24:00', null), rango(`${bien} extra`, null), rango(123, null),
        rango(bien, ''), rango(bien, '10:00'), rango(bien, bien), rango(bien, '2026-03-02 08:59'),
        rango(bien, '2026-03-03 09:00:01')
    ];
    for (const cuerpo of casos) {
        const res = await corregir(id, cuerpo);
        assert.equal(res.status, 400, JSON.stringify(cuerpo));
        assert.equal(typeof (await res.json()).mensaje, 'string');
    }
    for (const malo of ['abc', '0', '-1', '1.5']) {
        assert.equal((await corregir(malo, rango(bien, null))).status, 400, malo);
        assert.equal((await pedir(`/empleados/${malo}/asistencias`, { sesion: jefa })).status, 400, malo);
    }
    await comprobar(await corregir(999999, rango(bien, null)), 404, { mensaje: 'El registro no existe' });
    assert.deepEqual(await asistencias(), antes);
});

test('corregir rechaza solapes y admite registros contiguos o de otro empleado', async () => {
    await registro('2026-03-02 09:00', '2026-03-02 12:00');
    await registro('2026-03-02 09:00', '2026-03-02 18:00', 2);
    const id = await registro('2026-03-03 09:00', '2026-03-03 10:00');
    const antes = await asistencias();
    const solapados = [
        ['08:00', '09:01'], ['11:59', '13:00'], ['10:00', '11:00'], ['08:00', '13:00'], ['09:00', '12:00']
    ];
    for (const [desde, hasta] of solapados) {
        await comprobar(await corregir(id, rango(`2026-03-02 ${desde}`, `2026-03-02 ${hasta}`)), 400, SOLAPE, desde);
    }
    await comprobar(await corregir(id, rango('2026-03-02 10:00', null)), 400, SOLAPE, 'abierta dentro de otra');
    assert.deepEqual(await asistencias(), antes);
    for (const [desde, hasta] of [['08:00', '09:00'], ['12:00', '13:00']]) {
        assert.equal((await corregir(id, rango(`2026-03-02 ${desde}`, `2026-03-02 ${hasta}`))).status, 200, desde);
    }
});

test('corregir no admite solaparse con la jornada en curso', async () => {
    await abiertaHace(120);
    const id = await registro('2026-01-01 09:00', '2026-01-01 10:00');
    const antes = await asistencias();
    await comprobar(await corregir(id, rango(await momento(-60), await momento(-30))), 400, SOLAPE);
    assert.deepEqual(await asistencias(), antes);
});

test('corregir no deja dos jornadas abiertas', async () => {
    await abiertaHace(120);
    const id = await registro('2026-01-01 09:00', '2026-01-01 10:00');
    const antes = await asistencias();
    await comprobar(await corregir(id, rango(await momento(-60), null)), 400);
    assert.deepEqual(await asistencias(), antes);
});

test('reabrir una jornada que envolvería a un registro posterior se rechaza por solape', async () => {
    await registro(await momento(-120), await momento(-60));
    const id = await registro('2026-01-01 09:00', '2026-01-01 10:00');
    const antes = await asistencias();
    await comprobar(await corregir(id, rango(await momento(-180), null)), 400, SOLAPE);
    assert.deepEqual(await asistencias(), antes);
});

test('corregir no admite una entrada futura sin salida', async () => {
    const id = await registro('2026-01-01 09:00', '2026-01-01 10:00');
    const antes = await asistencias();
    const res = await corregir(id, rango(await momento(24 * 60), null));
    assert.equal(res.status, 400);
    assert.deepEqual(await asistencias(), antes);
});

test('corregir no admite horas futuras en un registro cerrado', async () => {
    const id = await registro('2026-01-01 09:00', '2026-01-01 10:00');
    const antes = await asistencias();
    const casos = [
        rango(await momento(-60), await momento(60)),
        rango(await momento(60), await momento(120))
    ];
    for (const cuerpo of casos) {
        await comprobar(await corregir(id, cuerpo), 400,
            { mensaje: 'No se pueden registrar horas futuras' }, JSON.stringify(cuerpo));
    }
    assert.deepEqual(await asistencias(), antes);
});

// Valores que veía quien corrige ('anterior')

const CAMBIADO = { mensaje: 'El registro cambió mientras lo editabas. Vuelve a abrirlo.' };
const NUEVO = rango('2026-03-02 09:00', '2026-03-02 11:00');

test('corregir con "anterior" admite un registro guardado con duración cero', async () => {
    const igual = '2026-03-02 09:00:15';
    const id = await registro(igual, igual);
    await comprobar(await corregir(id, { ...NUEVO, anterior: rango(igual, igual) }),
        200, { mensaje: 'Cambios guardados' });
    const [fila] = await asistencias();
    assert.deepEqual([fila.entrada, fila.salida], ['2026-03-02 09:00:00', '2026-03-02 11:00:00']);
});

test('corregir con "anterior" admite una entrada sin salida que no ha cambiado', async () => {
    const id = await abiertaHace(20 * 60);
    const [{ entrada: desde }] = await asistencias();
    await comprobar(await corregir(id, { ...NUEVO, anterior: rango(desde, null) }),
        200, { mensaje: 'Cambios guardados' });
    const [fila] = await asistencias();
    assert.deepEqual([fila.entrada, fila.salida], ['2026-03-02 09:00:00', '2026-03-02 11:00:00']);
});

test('corregir responde 409 si el registro cambió y no lo pisa', async () => {
    const desde = '2026-03-02 09:00:00';
    const hasta = '2026-03-02 10:00:00';
    const id = await registro(desde, hasta);
    const antes = await asistencias();
    const viejos = [
        rango('2026-03-02 08:00:00', hasta),
        rango(desde, '2026-03-02 09:30:00'),
        rango(desde, null)
    ];
    for (const anterior of viejos) {
        await comprobar(await corregir(id, { ...NUEVO, anterior }), 409, CAMBIADO, JSON.stringify(anterior));
    }
    assert.deepEqual(await asistencias(), antes);
});

test('corregir responde 400 si "anterior" está mal formado, sin cambiar nada', async () => {
    const desde = '2026-03-02 09:00:00';
    const id = await registro(desde, '2026-03-02 10:00:00');
    const antes = await asistencias();
    const malos = [
        null, 'x', 5, true, [], {}, { entrada: desde }, { salida: null },
        rango(null, null), rango(123, null), rango(desde, 5)
    ];
    for (const anterior of malos) {
        await comprobar(await corregir(id, { ...NUEVO, anterior }), 400,
            { mensaje: 'Los datos anteriores no son válidos' }, JSON.stringify(anterior));
    }
    assert.deepEqual(await asistencias(), antes);
});

// Devolver a pendiente

const reabrir = id => pedir(`/actividades/${id}/pendiente`, { sesion: jefa, metodo: 'PUT' });

test('el administrador devuelve a pendiente una tarea hecha otro día, sin tocar las demás', async () => {
    const { id } = await crear(1);
    await crear(2, 'otra');
    await admin.query('UPDATE actividades SET completada_en = CURDATE() - INTERVAL 1 DAY');
    const [antes, otra] = await actividades();
    const turnosAntes = await turnos();
    const REABIERTA = { mensaje: 'La actividad vuelve a estar pendiente' };

    await comprobar(await reabrir(id), 200, REABIERTA);
    assert.deepEqual(await actividades(), [{ ...antes, completada_en: null }, otra]);
    assert.deepEqual(await turnos(), turnosAntes);
    await comprobar(await reabrir(id), 200, REABIERTA, 'repetir no es un error');
});

test('devolver a pendiente responde 404 si no existe y 400 si el identificador no es válido', async () => {
    const { id } = await crear();
    await marcar(id, true);
    const antes = await estado();
    await comprobar(await reabrir(999999), 404, NO_ACTIVIDAD);
    for (const malo of ['abc', '0', '-1', '1.5']) {
        await comprobar(await reabrir(malo), 400, { mensaje: 'El identificador no es válido' }, malo);
    }
    assert.deepEqual(await estado(), antes);
});

// Edición y borrado de actividades

test('editar cambia la descripción y su turno, sin tocar la marca de hecha ni otras actividades', async () => {
    const otra = await crear(2, 'otra');
    const propia = await crear(1);
    await marcar(propia.id, true);
    const [, antes] = await actividades();
    const [turnoOtra] = await turnos();

    await comprobar(await editar(propia.id), 200, { mensaje: 'Cambios guardados' });
    assert.deepEqual(await actividades(), [otra, { ...antes, descripcion: 'corregida' }]);
    assert.deepEqual(await turnos(), [turnoOtra, {
        id: propia.turno_id, empleado_id: 1, fecha: '2026-04-10', horario_inicio: '22:00:00', horario_fin: '06:00:00'
    }]);
});

test('editar una actividad sin turno le crea uno propio', async () => {
    await admin.query("INSERT INTO actividades (empleado_id, descripcion, fecha) VALUES (1, 'antigua', '2026-01-01')");
    const [{ id }] = await actividades();
    assert.equal((await editar(id)).status, 200);
    const [actividad] = await actividades();
    const creados = await turnos();
    assert.equal(creados.length, 1);
    assert.deepEqual([actividad.turno_id, creados[0].empleado_id], [creados[0].id, 1]);
});

test('editar una actividad con turno compartido crea otro y no cambia las demás', async () => {
    const a = await crear(1, 'a');
    const b = await crear(2, 'b');
    await admin.query('UPDATE actividades SET turno_id = ? WHERE id = ?', [a.turno_id, b.id]);
    await admin.query('DELETE FROM turnos WHERE id = ?', [b.turno_id]);
    const [original] = await turnos();

    assert.equal((await editar(b.id)).status, 200);
    const [primera, segunda] = await actividades();
    const todos = await turnos();
    assert.equal(primera.turno_id, original.id);
    assert.notEqual(segunda.turno_id, original.id);
    assert.deepEqual(todos[0], original);
    assert.deepEqual(todos.map(t => t.empleado_id), [1, 2]);
});

test('editar rechaza datos e identificadores no válidos sin cambiar nada', async () => {
    const { id } = await crear();
    const antes = await estado();
    const turno = cambio().turno;
    const casos = [
        {}, [], cambio({ descripcion: '  ' }), cambio({ descripcion: 5 }), cambio({ descripcion: 'ñ'.repeat(32768) }),
        cambio({ turno: undefined }), cambio({ turno: { ...turno, fecha: '2026-02-30' } }),
        cambio({ turno: { ...turno, horario_inicio: '24:00' } }), cambio({ turno: { ...turno, horario_fin: null } })
    ];
    for (const cuerpo of casos) assert.equal((await editar(id, cuerpo)).status, 400);
    for (const malo of ['abc', '0', '-1', '1.5']) {
        assert.equal((await editar(malo)).status, 400, malo);
        assert.equal((await borrar(malo)).status, 400, malo);
    }
    await comprobar(await editar(999999), 404, NO_ACTIVIDAD);
    await comprobar(await borrar(999999), 404, NO_ACTIVIDAD);
    assert.deepEqual(await estado(), antes);
});

test('si falla el guardado al editar una actividad sin turno, no queda un turno suelto', async () => {
    await admin.query("INSERT INTO actividades (empleado_id, descripcion, fecha) VALUES (1, 'antigua', '2026-01-01')");
    const antes = await estado();
    await admin.query(`
        CREATE TRIGGER fallo_edicion BEFORE UPDATE ON actividades FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo simulado'`);
    try {
        await comprobar(await editar(antes.actividades[0].id), 500, { mensaje: 'Error al guardar la actividad' });
        assert.deepEqual(await estado(), antes);
    } finally {
        await admin.query('DROP TRIGGER fallo_edicion');
    }
});

test('borrar quita la actividad con su turno, y repetirlo responde 404', async () => {
    const queda = await crear(2);
    const { id } = await crear(1);
    await comprobar(await borrar(id), 200, { mensaje: 'Actividad borrada' });
    assert.deepEqual(await actividades(), [queda]);
    assert.deepEqual((await turnos()).map(t => t.id), [queda.turno_id]);
    await comprobar(await borrar(id), 404, NO_ACTIVIDAD);
});

test('borrar conserva un turno compartido hasta que se borra su última actividad', async () => {
    const a = await crear(1, 'a');
    const b = await crear(2, 'b');
    await admin.query('UPDATE actividades SET turno_id = ? WHERE id = ?', [a.turno_id, b.id]);
    await admin.query('DELETE FROM turnos WHERE id = ?', [b.turno_id]);

    assert.equal((await borrar(a.id)).status, 200);
    assert.equal((await turnos()).length, 1);
    assert.equal((await borrar(b.id)).status, 200);
    assert.deepEqual(await contexto.contar(), { actividades: 0, turnos: 0 });
});

test('borrar una actividad sin turno funciona', async () => {
    await admin.query("INSERT INTO actividades (empleado_id, descripcion, fecha) VALUES (1, 'antigua', '2026-01-01')");
    const [{ id }] = await actividades();
    assert.equal((await borrar(id)).status, 200);
    assert.deepEqual(await actividades(), []);
});
