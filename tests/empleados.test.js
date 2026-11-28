// Pruebas de la gestión de empleados y de la activación de cuentas. Necesitan MySQL/MariaDB encendido.
// Los límites de intentos viven en memoria: se ponen a cero antes de cada prueba y de cada fallo en bucle.
// El límite de activaciones se prueba en limite-activacion.test.js.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const mysql = require('mysql2/promise');
const { preparar, asignacion, CONTRASENA, TEST_DB } = require('./ayuda');

const HORA = 60 * 60 * 1000;
const NUEVA = 'otra-contraseña-segura-456';
const NO_VALIDO = { mensaje: 'El código no es válido o ha caducado' };
const EN_USO = { mensaje: 'Ese nombre de usuario ya está en uso' };
const NO_EXISTE = { mensaje: 'El empleado no existe' };
const FORMATO_CODIGO = /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

let contexto;
let admin;
let pedir;
let entrar;
let iniciarSesion;
let jefa; // Sesión de la administradora
let cuentaUno; // Fila original de empleado.uno, para restaurarla
let limiteDeActivacion;
let limiteDeIntentos;

before(async () => {
    contexto = await preparar();
    ({ admin, pedir, entrar, iniciarSesion } = contexto);
    ({ limiteDeActivacion, limiteDeIntentos } = require('../dist/middlewares/autenticacion'));
    [[cuentaUno]] = await admin.query("SELECT * FROM usuarios WHERE usuario = 'empleado.uno'");
    jefa = await iniciarSesion('jefa');
});

const reiniciarLimites = () => {
    limiteDeActivacion.resetKey('127.0.0.1');
    limiteDeIntentos[0].resetKey('127.0.0.1');
};

beforeEach(async () => {
    reiniciarLimites();
    await admin.query(`
        DELETE FROM actividades; DELETE FROM turnos; DELETE FROM activaciones;
        DELETE FROM usuarios WHERE usuario <> 'jefa';
        DELETE FROM empleados WHERE id > 2;
        UPDATE empleados SET nombre = IF(id = 1, 'Uno', 'Dos'), apellido = 'Prueba', dni = id, puesto = 'Tester',
            activo = TRUE, estado = 'trabajando';
    `);
    await admin.query(
        "INSERT INTO usuarios (usuario, password_hash, rol, empleado_id) VALUES ('empleado.uno', ?, 'empleado', 1)",
        [cuentaUno.password_hash]
    );
});

after(async () => {
    await contexto?.cerrar();
});

const ficha = (cambios = {}) => ({
    nombre: 'Ana',
    apellido: 'Nueva',
    dni: '30111222',
    puesto: 'Analista',
    fecha_ingreso: '2026-02-01',
    horario_entrada: '08:00',
    horario_salida: '16:00',
    ...cambios
});
const alta = (cuerpo = ficha(), sesion = jefa) => pedir('/empleados', { sesion, metodo: 'POST', cuerpo });
const editar = (id, cuerpo = ficha()) => pedir(`/empleados/${id}`, { sesion: jefa, metodo: 'PUT', cuerpo });
const cambiarActivo = (id, activo) =>
    pedir(`/empleados/${id}/activo`, { sesion: jefa, metodo: 'PUT', cuerpo: { activo } });
const pedirCodigo = id => pedir(`/empleados/${id}/codigo`, { sesion: jefa, metodo: 'POST' });
const activar = (codigo, usuario = 'ana.nueva', contrasena = CONTRASENA) =>
    pedir('/activacion', { metodo: 'POST', cuerpo: { codigo, usuario, contrasena } });

const codigoDe = async id => {
    const res = await pedirCodigo(id);
    assert.equal(res.status, 201);
    return (await res.json()).codigo;
};
const comprobar = async (res, estado, cuerpo, caso) => {
    assert.equal(res.status, estado, caso);
    if (cuerpo) assert.deepEqual(await res.json(), cuerpo, caso);
};

const filas = async sql => (await admin.query(sql))[0];
const empleados = () => filas('SELECT * FROM empleados ORDER BY id');
const usuarios = () => filas('SELECT * FROM usuarios ORDER BY id');
const activaciones = () => filas('SELECT * FROM activaciones ORDER BY empleado_id');
const estado = async () => ({ empleados: await empleados(), usuarios: await usuarios(), activaciones: await activaciones() });
const huella = codigo => createHash('sha256').update(codigo.replaceAll('-', '')).digest('hex');

const rutasDeGestion = [
    ['GET', '/empleados'],
    ['POST', '/empleados', ficha()],
    ['PUT', '/empleados/1', ficha()],
    ['PUT', '/empleados/1/activo', { activo: false }],
    ['POST', '/empleados/1/codigo']
];

// Permisos

test('gestión de empleados: sin sesión responde 401 y no cambia nada', async () => {
    const antes = await estado();
    for (const [metodo, ruta, cuerpo] of rutasDeGestion) {
        const res = await pedir(ruta, { metodo, cuerpo, cabeceras: { 'X-CSRF-Token': jefa.csrf } });
        await comprobar(res, 401, { mensaje: 'Inicia sesión para continuar' }, `${metodo} ${ruta}`);
    }
    assert.deepEqual(await estado(), antes);
});

test('gestión de empleados: un empleado recibe 403 aunque envíe su token, también sobre sí mismo', async () => {
    const sesion = await iniciarSesion('empleado.uno');
    const antes = await estado();
    for (const [metodo, ruta, cuerpo] of rutasDeGestion) {
        const res = await pedir(ruta, { sesion, metodo, cuerpo });
        await comprobar(res, 403, { mensaje: 'No tienes permiso para hacer esto' }, `${metodo} ${ruta}`);
    }
    assert.deepEqual(await estado(), antes);
});

test('gestión de empleados: sin token CSRF o con uno erróneo no se modifica nada', async () => {
    const antes = await estado();
    for (const token of [undefined, '', 'x'.repeat(jefa.csrf.length)]) {
        for (const [metodo, ruta, cuerpo] of rutasDeGestion.filter(([m]) => m !== 'GET')) {
            const res = await pedir(ruta, { sesion: jefa, metodo, cuerpo, cabeceras: { 'X-CSRF-Token': token } });
            await comprobar(res, 403, { mensaje: 'La petición no es válida. Recarga la página.' }, `${metodo} ${ruta}`);
        }
    }
    assert.deepEqual(await estado(), antes);
});

test('la activación no exige sesión, pero un Origin ajeno recibe 403 y no consume el código', async () => {
    const codigo = await codigoDe(2);
    const res = await pedir('/activacion', {
        metodo: 'POST',
        cuerpo: { codigo, usuario: 'dos', contrasena: CONTRASENA },
        cabeceras: { Origin: 'http://ejemplo.com' }
    });
    assert.equal(res.status, 403);
    assert.equal((await activaciones()).length, 1);

    const valida = await activar(codigo, 'dos');
    await comprobar(valida, 200, { mensaje: 'Cuenta activada. Ya puedes iniciar sesión.' });
    assert.deepEqual(valida.headers.getSetCookie(), [], 'activar no inicia sesión');
});

// Alta, listado y edición

test('el alta guarda la ficha recortada y solo la huella del código, válido 48 horas', async () => {
    const antes = Date.now();
    const res = await alta({ ...ficha({ nombre: '  Íñigo  ', dni: ' 30111222 ' }), activo: false, id: 77 });
    assert.equal(res.status, 201);
    const cuerpo = await res.json();
    assert.deepEqual(Object.keys(cuerpo).sort(), ['codigo', 'id', 'vence']);
    assert.match(cuerpo.codigo, FORMATO_CODIGO);
    assert.ok(cuerpo.vence >= antes + 48 * HORA && cuerpo.vence <= Date.now() + 48 * HORA);
    assert.notEqual(cuerpo.id, 77);

    const [fila] = await filas(`SELECT * FROM empleados WHERE id = ${Number(cuerpo.id)}`);
    assert.deepEqual(
        [fila.nombre, fila.dni, fila.activo, fila.estado], ['Íñigo', '30111222', 1, 'trabajando']
    );
    const guardadas = await activaciones();
    assert.deepEqual(guardadas.map(a => [Number(a.empleado_id), a.codigo_hash, Number(a.expira)]),
        [[cuerpo.id, huella(cuerpo.codigo), cuerpo.vence]]);
    const volcado = JSON.stringify(await estado());
    assert.ok(!volcado.includes(cuerpo.codigo));
    assert.ok(!volcado.includes(cuerpo.codigo.replaceAll('-', '')));
    assert.equal((await usuarios()).length, 2, 'el alta no crea la cuenta');
});

test('GET /empleados devuelve las fichas completas, con bajas y usuario, sin datos de la cuenta', async () => {
    await cambiarActivo(2, false);
    const res = await pedir('/empleados', { sesion: jefa });
    assert.equal(res.status, 200);
    const comun = {
        apellido: 'Prueba', puesto: 'Tester', fecha_ingreso: '2024-01-01',
        horario_entrada: '09:00:00', horario_salida: '17:00:00'
    };
    assert.deepEqual(await res.json(), [
        { id: 2, nombre: 'Dos', dni: '2', ...comun, activo: false, usuario: null },
        { id: 1, nombre: 'Uno', dni: '1', ...comun, activo: true, usuario: 'empleado.uno' }
    ]);
});

test('alta y edición rechazan fichas inválidas sin guardar nada', async () => {
    const casos = {
        'cuerpo vacío': {},
        'cuerpo como lista': [],
        'sin nombre': ficha({ nombre: undefined }),
        'nombre en blanco': ficha({ nombre: '   ' }),
        'nombre largo': ficha({ nombre: 'a'.repeat(256) }),
        'sin apellido': ficha({ apellido: '' }),
        'apellido numérico': ficha({ apellido: 5 }),
        'apellido largo': ficha({ apellido: 'a'.repeat(256) }),
        'sin DNI': ficha({ dni: null }),
        'DNI numérico': ficha({ dni: 30111222 }),
        'DNI largo': ficha({ dni: '1'.repeat(51) }),
        'puesto como lista': ficha({ puesto: ['x'] }),
        'puesto largo': ficha({ puesto: 'a'.repeat(256) }),
        'fecha inexistente': ficha({ fecha_ingreso: '2026-02-30' }),
        'fecha con otro formato': ficha({ fecha_ingreso: '01/02/2026' }),
        'sin hora de entrada': ficha({ horario_entrada: undefined }),
        'hora de entrada imposible': ficha({ horario_entrada: '24:00' }),
        'hora de salida con texto': ficha({ horario_salida: 'tarde' })
    };
    const antes = await estado();
    for (const [nombre, cuerpo] of Object.entries(casos)) {
        for (const res of [await alta(cuerpo), await editar(1, cuerpo)]) {
            assert.equal(res.status, 400, nombre);
            assert.equal(typeof (await res.json()).mensaje, 'string', nombre);
        }
    }
    assert.deepEqual(await estado(), antes);
});

test('se admiten los largos máximos y un horario que cruza la medianoche', async () => {
    const res = await alta(ficha({
        nombre: 'n'.repeat(255), apellido: 'a'.repeat(255), dni: '9'.repeat(50), puesto: 'p'.repeat(255),
        horario_entrada: '22:00', horario_salida: '06:00:00'
    }));
    assert.equal(res.status, 201);
});

test('un DNI repetido responde 400 en el alta y en la edición, sin cambiar nada', async () => {
    const antes = await estado();
    for (const res of [await alta(ficha({ dni: ' 1 ' })), await editar(2, ficha({ dni: '1' }))]) {
        await comprobar(res, 400, { mensaje: 'Ya hay un empleado con ese DNI' });
    }
    assert.deepEqual(await estado(), antes);
});

test('si no se puede guardar el código, el alta tampoco queda guardada', async () => {
    await admin.query(`
        CREATE TRIGGER fallo_activacion BEFORE INSERT ON activaciones FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo simulado'
    `);
    try {
        await comprobar(await alta(), 500, { mensaje: 'Error al dar de alta al empleado' });
        assert.equal((await empleados()).length, 2);
        assert.deepEqual(await activaciones(), []);
    } finally {
        await admin.query('DROP TRIGGER fallo_activacion');
    }
});

test('editar cambia la ficha, admite repetir los mismos datos y no toca el estado ni la cuenta', async () => {
    await cambiarActivo(2, false);
    const antes = await usuarios();
    for (let vez = 0; vez < 2; vez++) {
        await comprobar(await editar(2, { ...ficha(), activo: true }), 200, { mensaje: 'Cambios guardados' });
    }
    const [, dos] = await empleados();
    assert.deepEqual(
        [dos.nombre, dos.dni, dos.puesto, dos.horario_entrada, dos.activo],
        ['Ana', '30111222', 'Analista', '08:00:00', 0]
    );
    assert.deepEqual(await usuarios(), antes);
});

test('un empleado inexistente responde 404 y un ID no válido responde 400', async () => {
    const llamadas = [id => editar(id), id => cambiarActivo(id, false), id => pedirCodigo(id)];
    const antes = await estado();
    for (const llamar of llamadas) {
        await comprobar(await llamar(999), 404, NO_EXISTE);
        for (const id of ['abc', '0', '-1', '1.5', '1abc', '9007199254740993']) {
            await comprobar(await llamar(id), 400, { mensaje: 'El empleado no es válido' }, id);
        }
    }
    assert.deepEqual(await estado(), antes);
});

test('cambiar el estado exige un booleano', async () => {
    for (const activo of [undefined, null, 'false', 0, 1]) {
        await comprobar(await cambiarActivo(1, activo), 400, { mensaje: 'Indica si el empleado queda activo' });
    }
    assert.equal((await empleados())[0].activo, 1);
});

// Activación

test('activar crea una cuenta de empleado y el código sirve una sola vez', async () => {
    const { id, codigo } = await (await alta()).json();
    // Escrito a mano: en minúsculas y sin guiones
    assert.equal((await activar(codigo.toLowerCase().replaceAll('-', ''))).status, 200);
    await comprobar(await activar(codigo, 'otro.usuario'), 400, NO_VALIDO);

    const cuenta = (await usuarios()).find(u => u.usuario === 'ana.nueva');
    assert.deepEqual([Number(cuenta.empleado_id), cuenta.rol, cuenta.activo], [id, 'empleado', 1]);
    assert.match(cuenta.password_hash, /^scrypt\$/);
    assert.equal((await usuarios()).length, 3);
    assert.deepEqual(await activaciones(), []);

    const sesion = await iniciarSesion('ana.nueva');
    assert.equal(sesion.datos.empleado_id, id);
    assert.equal((await pedir(`/obtenerReporte/${id}`, { sesion })).status, 200);
    assert.equal((await pedir('/obtenerReporte/1', { sesion })).status, 403);
});

test('un código inventado, caducado o anulado por uno nuevo no sirve', async () => {
    await comprobar(await activar('AAAA-BBBB-CCCC'), 400, NO_VALIDO);

    const caducado = await codigoDe(2);
    await admin.query('UPDATE activaciones SET expira = ?', [Date.now() - 1]);
    await comprobar(await activar(caducado), 400, NO_VALIDO);

    const anterior = await codigoDe(2);
    const vigente = await codigoDe(2);
    assert.notEqual(anterior, vigente);
    assert.equal((await activaciones()).length, 1);
    await comprobar(await activar(anterior), 400, NO_VALIDO);
    assert.equal((await usuarios()).length, 2);
    assert.equal((await activar(vigente)).status, 200);
});

test('una activación con datos inválidos responde 400 y no consume el código', async () => {
    const codigo = await codigoDe(2);
    const base = { codigo, usuario: 'dos', contrasena: CONTRASENA };
    const casos = {
        'sin código': { ...base, codigo: undefined },
        'código en blanco': { ...base, codigo: '   ' },
        'código numérico': { ...base, codigo: 123 },
        'código largo': { ...base, codigo: 'A'.repeat(41) },
        'sin usuario': { ...base, usuario: undefined },
        'usuario corto': { ...base, usuario: 'ab' },
        'usuario con espacio': { ...base, usuario: 'dos ' },
        'usuario con tilde': { ...base, usuario: 'jéfa' },
        'usuario largo': { ...base, usuario: 'a'.repeat(101) },
        'sin contraseña': { ...base, contrasena: undefined },
        'contraseña corta': { ...base, contrasena: 'a'.repeat(11) },
        'contraseña larga': { ...base, contrasena: 'a'.repeat(129) }
    };
    for (const [nombre, cuerpo] of Object.entries(casos)) {
        reiniciarLimites();
        const res = await pedir('/activacion', { metodo: 'POST', cuerpo });
        assert.equal(res.status, 400, nombre);
        assert.equal(typeof (await res.json()).mensaje, 'string', nombre);
    }
    assert.equal((await usuarios()).length, 2);
    assert.equal((await activar(codigo, 'dos')).status, 200);
});

test('un usuario repetido responde 400 sin consumir el código ni tocar la otra cuenta', async () => {
    const codigo = await codigoDe(2);
    const antes = await usuarios();
    for (const usuario of ['empleado.uno', 'jefa', 'JEFA']) {
        await comprobar(await activar(codigo, usuario, NUEVA), 400, EN_USO, usuario);
    }
    assert.deepEqual(await usuarios(), antes);
    assert.equal((await activaciones()).length, 1);
    assert.equal((await activar(codigo, 'dos')).status, 200);

    // Al restablecer pasa lo mismo: la cuenta queda como estaba
    const otro = await codigoDe(1);
    const intermedio = await usuarios();
    await comprobar(await activar(otro, 'jefa', NUEVA), 400, EN_USO);
    assert.deepEqual(await usuarios(), intermedio);
    assert.equal((await activar(otro, 'empleado.uno')).status, 200);
});

test('un código nuevo restablece la misma cuenta y cierra sus sesiones', async () => {
    const sesion = await iniciarSesion('empleado.uno');
    const [, antes] = await usuarios();

    const codigo = await codigoDe(1);
    assert.equal((await pedir('/sesion', { sesion })).status, 200, 'generar el código no cierra la sesión');
    assert.equal((await activar(codigo, 'uno.nuevo', NUEVA)).status, 200);

    const despues = await usuarios();
    assert.equal(despues.length, 2);
    assert.deepEqual([despues[1].id, despues[1].usuario, despues[1].rol], [antes.id, 'uno.nuevo', 'empleado']);
    assert.equal((await pedir('/sesion', { sesion })).status, 401);
    assert.equal((await pedir('/sesion', { sesion: jefa })).status, 200);
    assert.equal((await entrar('empleado.uno')).status, 401);
    assert.equal((await entrar('uno.nuevo', CONTRASENA)).status, 401);
    assert.equal((await entrar('uno.nuevo', NUEVA)).status, 200);
});

test('restablecer con el mismo usuario y la misma contraseña también cierra las sesiones', async () => {
    const sesion = await iniciarSesion('empleado.uno');
    assert.equal((await activar(await codigoDe(1), 'empleado.uno')).status, 200);
    assert.equal((await pedir('/sesion', { sesion })).status, 401);
});

test('ni un código ni una baja tocan una cuenta de administrador', async () => {
    await admin.query("UPDATE usuarios SET empleado_id = 2 WHERE usuario = 'jefa'");
    try {
        const [antes] = await usuarios();
        const codigo = await codigoDe(2);
        await comprobar(await activar(codigo, 'intruso', NUEVA), 400, NO_VALIDO);
        assert.deepEqual((await usuarios())[0], antes);
        assert.equal((await usuarios()).length, 2);

        const lista = await (await pedir('/empleados', { sesion: jefa })).json();
        assert.equal(lista.find(e => e.id === 2).usuario, null);

        assert.equal((await cambiarActivo(2, false)).status, 200);
        assert.deepEqual((await usuarios())[0], antes);
        assert.equal((await pedir('/empleados', { sesion: jefa })).status, 200);
    } finally {
        await admin.query("UPDATE usuarios SET empleado_id = NULL, activo = TRUE WHERE usuario = 'jefa'");
    }
});

// Baja y reactivación

test('la baja cierra la cuenta y las sesiones, anula el código y conserva el historial', async () => {
    const sesion = await iniciarSesion('empleado.uno');
    const guardar = cuerpo => pedir('/guardarTareaYTurno', { sesion: jefa, metodo: 'POST', cuerpo });
    assert.equal((await guardar([asignacion(1, 'previa', '2026-03-02', '09:00', '10:00')])).status, 200);
    const codigo = await codigoDe(1);

    await comprobar(await cambiarActivo(1, false), 200, { mensaje: 'Empleado dado de baja' });
    assert.equal((await cambiarActivo(1, false)).status, 200, 'repetir la baja no falla');

    const [uno] = await empleados();
    assert.deepEqual([uno.activo, uno.estado], [0, 'no']);
    assert.equal((await usuarios())[1].activo, 0);
    assert.deepEqual(await activaciones(), []);
    assert.equal((await pedir('/sesion', { sesion })).status, 401);
    assert.equal((await entrar('empleado.uno')).status, 401);
    await comprobar(await activar(codigo, 'empleado.uno'), 400, NO_VALIDO);
    await comprobar(await pedirCodigo(1), 400, { mensaje: 'El empleado está de baja: reactívalo antes' });
    assert.deepEqual(await activaciones(), []);

    const lista = await (await pedir('/obtenerEmpleados', { sesion: jefa })).json();
    assert.deepEqual(lista.map(e => e.id), [2]);
    const reporte = await (await pedir('/obtenerReporte/1', { sesion: jefa })).json();
    assert.deepEqual(reporte.map(f => f.descripcion), ['previa']);

    const res = await guardar([
        asignacion(2, 'activo', '2026-03-03', '09:00', '10:00'),
        asignacion('1', 'de baja', '2026-03-03', '09:00', '10:00')
    ]);
    await comprobar(res, 400, { mensaje: 'Alguno de los empleados está de baja' });
    assert.deepEqual(await contexto.contar(), { actividades: 1, turnos: 1 });
});

test('un código de un empleado de baja no sirve aunque siga en la base', async () => {
    const codigo = await codigoDe(2);
    await admin.query('UPDATE empleados SET activo = FALSE WHERE id = 2');
    await comprobar(await activar(codigo), 400, NO_VALIDO);
    assert.equal((await usuarios()).length, 2);
});

test('reactivar no reabre la cuenta ni revive la sesión hasta usar un código nuevo', async () => {
    const sesion = await iniciarSesion('empleado.uno');
    const [, antes] = await usuarios();
    const anulado = await codigoDe(1);
    await cambiarActivo(1, false);
    await comprobar(await cambiarActivo(1, true), 200, { mensaje: 'Empleado reactivado' });

    const [uno] = await empleados();
    assert.deepEqual([uno.activo, uno.estado], [1, 'trabajando']);
    assert.equal((await pedir('/sesion', { sesion })).status, 401);
    assert.equal((await entrar('empleado.uno')).status, 401);
    await comprobar(await activar(anulado, 'empleado.uno'), 400, NO_VALIDO);

    assert.equal((await activar(await codigoDe(1), 'empleado.uno')).status, 200);
    assert.equal((await usuarios())[1].id, antes.id);
    assert.equal((await entrar('empleado.uno')).status, 200);
});

// Concurrencia

// Retiene la fila del empleado, lanza las peticiones en orden esperando a que cada una
// quede bloqueada en la base y las suelta todas a la vez
async function aLaVez(empleadoId, peticiones) {
    const bloqueo = await mysql.createConnection({ ...contexto.servidor, database: TEST_DB });
    const enCurso = [];
    try {
        await bloqueo.beginTransaction();
        await bloqueo.query('SELECT id FROM empleados WHERE id = ? FOR UPDATE', [empleadoId]);
        for (const peticion of peticiones) {
            enCurso.push(peticion());
            let esperando = 0;
            for (let intento = 0; intento < 40 && esperando < enCurso.length; intento++) {
                // innodb_trx se refresca como mucho cada 100 ms
                await new Promise(resolve => setTimeout(resolve, 150));
                const [[fila]] = await admin.query(`
                    SELECT COUNT(*) AS n FROM information_schema.innodb_trx t
                    JOIN information_schema.processlist p ON p.id = t.trx_mysql_thread_id
                    WHERE p.db = ? AND t.trx_state = 'LOCK WAIT'
                `, [TEST_DB]);
                esperando = Number(fila.n);
            }
            assert.equal(esperando, enCurso.length, 'las peticiones no llegaron a coincidir');
        }
    } finally {
        await bloqueo.rollback();
        await bloqueo.end();
    }
    return Promise.all(enCurso);
}

test('dos activaciones simultáneas del mismo código: solo una crea la cuenta', async () => {
    const codigo = await codigoDe(2);
    const respuestas = await aLaVez(2, [() => activar(codigo, 'primera'), () => activar(codigo, 'segunda')]);

    assert.deepEqual(respuestas.map(r => r.status).sort(), [200, 400]);
    assert.deepEqual(await respuestas.find(r => r.status === 400).json(), NO_VALIDO);
    assert.equal((await usuarios()).filter(u => Number(u.empleado_id) === 2).length, 1);
    assert.deepEqual(await activaciones(), []);
});

for (const bajaPrimero of [true, false]) {
    for (const [empleadoId, cuenta] of [[2, 'nueva'], [1, 'existente']]) {
        const orden = bajaPrimero ? 'la baja llega antes' : 'la activación llega antes';
        test(`baja y activación simultáneas (cuenta ${cuenta}, ${orden}): no queda acceso`, async () => {
            const codigo = await codigoDe(empleadoId);
            const baja = () => cambiarActivo(empleadoId, false);
            const activacion = () => activar(codigo, 'simultaneo', NUEVA);
            const respuestas = await aLaVez(empleadoId, bajaPrimero ? [baja, activacion] : [activacion, baja]);
            if (!bajaPrimero) respuestas.reverse();
            const [resBaja, resActivacion] = respuestas;

            assert.equal(resBaja.status, 200);
            assert.equal(resActivacion.status, bajaPrimero ? 400 : 200);
            assert.equal((await empleados()).find(e => Number(e.id) === empleadoId).activo, 0);
            assert.deepEqual((await usuarios()).filter(u => Number(u.empleado_id) === empleadoId && u.activo), []);
            assert.deepEqual(await activaciones(), []);
            assert.equal((await entrar('simultaneo', NUEVA)).status, 401);
        });
    }
}

test('códigos pedidos a la vez para empleados distintos se generan todos', async () => {
    const ids = [];
    for (let i = 0; i < 8; i++) ids.push((await (await alta(ficha({ dni: `c-${i}` }))).json()).id);

    for (let ronda = 0; ronda < 5; ronda++) {
        await admin.query('DELETE FROM activaciones'); // Ninguno tiene código vigente
        const respuestas = await Promise.all(ids.map(pedirCodigo));
        assert.deepEqual(respuestas.map(r => r.status), Array(8).fill(201), `ronda ${ronda + 1}`);
    }
});

test('varias altas simultáneas se guardan todas', async () => {
    for (let ronda = 0; ronda < 5; ronda++) {
        const respuestas = await Promise.all(
            Array.from({ length: 8 }, (_, i) => alta(ficha({ dni: `${ronda}-${i}` })))
        );
        assert.deepEqual(respuestas.map(r => r.status), Array(8).fill(201), `ronda ${ronda + 1}`);
    }
});
