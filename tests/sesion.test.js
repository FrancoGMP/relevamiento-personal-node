// Pruebas del inicio de sesión, los permisos y la protección de las peticiones.
// Necesitan MySQL/MariaDB encendido.
// El límite de intentos vive en memoria: aquí no se deben superar 5 fallos por usuario ni 20 en total.
// Sus pruebas están en limite-usuario.test.js y limite-equipo.test.js.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const mysql = require('mysql2/promise');
const { preparar, asignacion, CONTRASENA, TEST_DB } = require('./ayuda');

const MINUTO = 60 * 1000;

let contexto;
let admin;
let pedir;
let entrar;
let iniciarSesion;

before(async () => {
    contexto = await preparar();
    ({ admin, pedir, entrar, iniciarSesion } = contexto);
});

beforeEach(async () => {
    await admin.query(`
        DELETE FROM actividades; DELETE FROM turnos; DELETE FROM sesiones;
        UPDATE usuarios SET activo = TRUE;
        UPDATE usuarios SET rol = 'administrador' WHERE usuario = 'jefa';
    `);
});

after(async () => {
    await contexto?.cerrar();
});

const envio = () => [asignacion(1, 'A', '2026-03-02', '09:00', '10:00')];
const guardar = (sesion, opciones = {}) =>
    pedir('/guardarTareaYTurno', { sesion, metodo: 'POST', cuerpo: envio(), ...opciones });
const salir = (sesion, opciones = {}) => pedir('/sesion', { sesion, metodo: 'DELETE', ...opciones });

// Identificador de sesión que viaja en la cookie (sin la firma) y su fila en la base
const identificador = sesion => decodeURIComponent(sesion.cookie.split('=')[1]).slice(2).split('.')[0];
const huella = sesion => createHash('sha256').update(identificador(sesion)).digest('hex');
const filaDe = async sesion => {
    const [[fila]] = await admin.query('SELECT datos, expira FROM sesiones WHERE id = ?', [huella(sesion)]);
    return fila;
};
const totalSesiones = async () => (await admin.query('SELECT COUNT(*) AS n FROM sesiones'))[0][0].n;
const SIN_NADA = { actividades: 0, turnos: 0 };

test('con credenciales correctas se entra y solo se devuelven los datos de la sesión', async () => {
    for (const [usuario, rol, empleado_id] of [['jefa', 'administrador', null], ['empleado.uno', 'empleado', 1]]) {
        const sesion = await iniciarSesion(usuario);
        assert.match(sesion.csrf, /^[\w-]{43}$/);
        // deepEqual: ni el hash ni ninguna otra columna
        assert.deepEqual(sesion.datos, { usuario, rol, empleado_id, csrf: sesion.csrf });

        const res = await pedir('/sesion', { sesion });
        assert.equal(res.status, 200);
        assert.deepEqual(await res.json(), sesion.datos);
    }
});

test('la contraseña y su hash no salen de la base', async () => {
    const sesion = await iniciarSesion('jefa');
    const [[{ password_hash }]] = await admin.query("SELECT password_hash FROM usuarios WHERE usuario = 'jefa'");
    assert.match(password_hash, /^scrypt\$131072\$8\$1\$/);
    assert.ok(!password_hash.includes(CONTRASENA));

    for (const ruta of ['/sesion', '/obtenerEmpleados', '/obtenerReporte/1']) {
        const texto = await (await pedir(ruta, { sesion })).text();
        assert.doesNotMatch(texto, /scrypt|password|hash|contrasena/i, ruta);
    }
    const { datos } = await filaDe(sesion);
    assert.doesNotMatch(datos, /scrypt|password/i);
    assert.ok(!datos.includes(CONTRASENA));
});

test('una contraseña errónea y un usuario inexistente reciben la misma respuesta, sin sesión', async () => {
    for (const [usuario, contrasena] of [['jefa', 'otra-contraseña-larga'], ['nadie', CONTRASENA]]) {
        const res = await entrar(usuario, contrasena);
        assert.equal(res.status, 401, usuario);
        assert.deepEqual(await res.json(), { mensaje: 'Usuario o contraseña incorrectos' }, usuario);
        assert.deepEqual(res.headers.getSetCookie(), [], usuario);
    }
    assert.equal(await totalSesiones(), 0);
});

test('una cuenta inactiva no puede entrar y recibe la misma respuesta', async () => {
    await admin.query("UPDATE usuarios SET activo = FALSE WHERE usuario = 'empleado.uno'");
    const res = await entrar('empleado.uno');
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { mensaje: 'Usuario o contraseña incorrectos' });
    assert.deepEqual(res.headers.getSetCookie(), []);
    assert.equal(await totalSesiones(), 0);
});

test('entrar con datos mal formados responde 400', async () => {
    // Los 400 también cuentan como intento fallido: se usa otro nombre para no bloquear a 'jefa'
    const casos = {
        'sin cuerpo': undefined,
        'sin contraseña': { usuario: 'formato' },
        'usuario vacío': { usuario: '', contrasena: CONTRASENA },
        'usuario como lista': { usuario: ['formato2'], contrasena: CONTRASENA },
        'contraseña numérica': { usuario: 'formato', contrasena: 123456789012 },
        'usuario demasiado largo': { usuario: 'a'.repeat(101), contrasena: CONTRASENA },
        'contraseña demasiado larga': { usuario: 'formato', contrasena: 'a'.repeat(129) }
    };
    for (const [nombre, cuerpo] of Object.entries(casos)) {
        const res = await pedir('/sesion', { metodo: 'POST', cuerpo });
        assert.equal(res.status, 400, nombre);
        assert.deepEqual(await res.json(), { mensaje: 'Indica el usuario y la contraseña' }, nombre);
    }
});

test('sin sesión, o con una cookie inventada o alterada, cada ruta protegida responde 401', async () => {
    const valida = await iniciarSesion('jefa');
    const cookies = {
        'sin cookie': undefined,
        'cookie inventada': 'sesion=s%3Ainventada.firma',
        'identificador sin firma': `sesion=${identificador(valida)}`,
        'firma alterada': `${valida.cookie}x`,
        'huella guardada en la base': `sesion=${huella(valida)}`
    };
    const rutas = [
        ['GET', '/sesion'], ['DELETE', '/sesion'], ['GET', '/obtenerEmpleados'],
        ['GET', '/obtenerReporte/1'], ['POST', '/guardarTareaYTurno']
    ];
    for (const [nombre, Cookie] of Object.entries(cookies)) {
        for (const [metodo, ruta] of rutas) {
            const caso = `${nombre}: ${metodo} ${ruta}`;
            const res = await pedir(ruta, {
                metodo,
                cuerpo: metodo === 'POST' ? envio() : undefined,
                cabeceras: { Cookie, 'X-CSRF-Token': valida.csrf }
            });
            assert.equal(res.status, 401, caso);
            assert.deepEqual(await res.json(), { mensaje: 'Inicia sesión para continuar' }, caso);
            assert.deepEqual(res.headers.getSetCookie(), [], caso);
        }
    }
    assert.deepEqual(await contexto.contar(), SIN_NADA);
});

test('un empleado solo consulta su propio reporte: no ve otros, ni lista, ni guarda', async () => {
    const sesion = await iniciarSesion('empleado.uno');
    assert.equal((await pedir('/obtenerReporte/1', { sesion })).status, 200);

    const prohibidas = [
        pedir('/obtenerReporte/2', { sesion }),
        pedir('/obtenerReporte/999', { sesion }),
        pedir('/obtenerReporte/01', { sesion }),
        pedir('/obtenerReporte/abc', { sesion }),
        pedir('/OBTENERREPORTE/2/', { sesion }),
        pedir('/obtenerEmpleados', { sesion }),
        guardar(sesion) // Con su token CSRF válido: lo impide el rol
    ];
    for (const res of await Promise.all(prohibidas)) {
        assert.equal(res.status, 403, res.url);
        assert.deepEqual(await res.json(), { mensaje: 'No tienes permiso para hacer esto' }, res.url);
    }
    assert.deepEqual(await contexto.contar(), SIN_NADA);
});

test('una baja o un cambio de rol se aplican a la sesión ya abierta', async () => {
    const sesion = await iniciarSesion('jefa');

    await admin.query("UPDATE usuarios SET rol = 'empleado', empleado_id = 2 WHERE usuario = 'jefa'");
    try {
        assert.equal((await pedir('/obtenerEmpleados', { sesion })).status, 403);
        assert.equal((await guardar(sesion)).status, 403);
    } finally {
        await admin.query("UPDATE usuarios SET rol = 'administrador', empleado_id = NULL WHERE usuario = 'jefa'");
    }

    await admin.query("UPDATE usuarios SET activo = FALSE WHERE usuario = 'jefa'");
    assert.equal((await guardar(sesion)).status, 401);
    assert.equal(await filaDe(sesion), undefined, 'la sesión debe borrarse');
    assert.deepEqual(await contexto.contar(), SIN_NADA);

    // Reactivar la cuenta no revive la sesión
    await admin.query("UPDATE usuarios SET activo = TRUE WHERE usuario = 'jefa'");
    assert.equal((await pedir('/sesion', { sesion })).status, 401);
});

test('sin token CSRF, o con uno erróneo, no se guarda ni se cierra la sesión', async () => {
    const sesion = await iniciarSesion('jefa');
    const otra = await iniciarSesion('jefa');
    const tokens = {
        ausente: undefined,
        vacío: '',
        'de otra longitud': 'corto',
        'de la misma longitud': 'x'.repeat(sesion.csrf.length),
        'de otra sesión': otra.csrf
    };
    for (const [nombre, token] of Object.entries(tokens)) {
        const cabeceras = { 'X-CSRF-Token': token };
        for (const res of [await guardar(sesion, { cabeceras }), await salir(sesion, { cabeceras })]) {
            assert.equal(res.status, 403, nombre);
            assert.deepEqual(await res.json(), { mensaje: 'La petición no es válida. Recarga la página.' }, nombre);
        }
    }
    assert.deepEqual(await contexto.contar(), SIN_NADA);
    assert.equal((await pedir('/sesion', { sesion })).status, 200);
});

test('un Origin ajeno no puede entrar, guardar ni cerrar la sesión', async () => {
    const sesion = await iniciarSesion('jefa');
    const { port, host } = new URL(contexto.baseUrl);
    const origenes = ['http://ejemplo.com', `http://localhost.ejemplo.com:${port}`,
        `http://127.0.0.1:${Number(port) + 1}`, 'null', 'no es una url'];

    for (const Origin of origenes) {
        const cabeceras = { Origin };
        const respuestas = [
            await entrar('jefa', CONTRASENA, { cabeceras }),
            await guardar(sesion, { cabeceras: { ...cabeceras } }),
            await salir(sesion, { cabeceras })
        ];
        for (const res of respuestas) {
            assert.equal(res.status, 403, Origin);
            assert.deepEqual(res.headers.getSetCookie(), [], Origin);
        }
    }
    assert.deepEqual(await contexto.contar(), SIN_NADA);
    assert.equal(await totalSesiones(), 1);

    // El origen de la propia aplicación sí se admite
    const cabeceras = { Origin: `http://${host}` };
    assert.equal((await guardar(sesion, { cabeceras })).status, 200);
    assert.equal((await salir(sesion, { cabeceras })).status, 204);
});

test('la cookie es HttpOnly y SameSite=Strict y la base no guarda el identificador', async () => {
    const sesion = await iniciarSesion('jefa');
    const atributos = sesion.setCookie.split(';').map(parte => parte.trim());
    assert.ok(atributos[0].startsWith('sesion=s%3A'), atributos[0]);
    assert.ok(atributos.includes('HttpOnly'));
    assert.ok(atributos.includes('SameSite=Strict'));
    assert.ok(atributos.includes('Path=/'));
    assert.ok(!atributos.some(a => /^Domain=/i.test(a)));
    assert.ok(!atributos.includes('Secure'), 'por HTTP el navegador la descartaría');

    const [filas] = await admin.query('SELECT id FROM sesiones');
    assert.deepEqual(filas.map(f => f.id), [huella(sesion)]);
    assert.notEqual(filas[0].id, identificador(sesion));
});

test('al volver a entrar cambian el identificador y el token, y los anteriores dejan de servir', async () => {
    const primera = await iniciarSesion('jefa');
    const segunda = await iniciarSesion('jefa', { cabeceras: { Cookie: primera.cookie } });
    assert.notEqual(identificador(segunda), identificador(primera));
    assert.notEqual(segunda.csrf, primera.csrf);
    assert.equal((await pedir('/sesion', { sesion: primera })).status, 401);
    assert.equal((await pedir('/sesion', { sesion: segunda })).status, 200);
    assert.equal(await totalSesiones(), 1);

    // Una cookie fijada de antemano no se adopta
    const fijada = 'sesion=s%3Afijada-por-otro.firma';
    const tercera = await iniciarSesion('jefa', { cabeceras: { Cookie: fijada } });
    assert.notEqual(tercera.cookie, fijada);
    assert.equal((await pedir('/sesion', { cabeceras: { Cookie: fijada } })).status, 401);
});

test('cerrar la sesión la borra, vacía la cookie y no afecta a las demás', async () => {
    const sesion = await iniciarSesion('jefa');
    const otra = await iniciarSesion('empleado.uno');

    const res = await salir(sesion);
    assert.equal(res.status, 204);
    assert.match(res.headers.getSetCookie().join(), /^sesion=;.*Expires=Thu, 01 Jan 1970/);
    assert.equal(await filaDe(sesion), undefined);
    assert.equal((await pedir('/sesion', { sesion })).status, 401);
    assert.equal((await guardar(sesion)).status, 401);
    assert.equal((await pedir('/sesion', { sesion: otra })).status, 200);
});

test('una petición que estaba en curso al cerrar la sesión no la revive', async () => {
    const sesion = await iniciarSesion('jefa');
    const bloqueo = await mysql.createConnection({ ...contexto.servidor, database: TEST_DB });
    let enCurso;
    try {
        // Deja el reporte esperando en la base, ya con la sesión leída
        await bloqueo.query('LOCK TABLES actividades WRITE');
        enCurso = pedir('/obtenerReporte/1', { sesion });
        let esperando = false;
        for (let intento = 0; intento < 200 && !esperando; intento++) {
            const [filas] = await admin.query(
                "SELECT 1 FROM information_schema.processlist WHERE db = ? AND state LIKE '%lock%'", [TEST_DB]
            );
            esperando = filas.length > 0;
            if (!esperando) await new Promise(resolve => setTimeout(resolve, 25));
        }
        assert.ok(esperando, 'el reporte no llegó a quedar en espera');
        assert.equal((await salir(sesion)).status, 204);
    } finally {
        await bloqueo.query('UNLOCK TABLES');
        await bloqueo.end();
    }
    assert.equal((await enCurso).status, 200);

    assert.equal((await pedir('/sesion', { sesion })).status, 401, 'la sesión cerrada vuelve a servir');
    assert.equal(await filaDe(sesion), undefined);
});

test('caduca por inactividad, y cada petición alarga el plazo 30 minutos', async () => {
    const sesion = await iniciarSesion('jefa');
    const cercaDe30Minutos = expira => Math.abs(Number(expira) - Date.now() - 30 * MINUTO) < MINUTO;
    assert.ok(cercaDe30Minutos((await filaDe(sesion)).expira));

    await admin.query('UPDATE sesiones SET expira = ?', [Date.now() + MINUTO]);
    const res = await pedir('/sesion', { sesion });
    assert.equal(res.status, 200);
    assert.match(res.headers.getSetCookie().join(), /Expires=/, 'la cookie debe renovarse');
    assert.ok(cercaDe30Minutos((await filaDe(sesion)).expira));

    await admin.query('UPDATE sesiones SET expira = ?', [Date.now() - 1]);
    assert.equal((await pedir('/sesion', { sesion })).status, 401);
    assert.equal((await guardar(sesion)).status, 401);

    // La siguiente entrada limpia las sesiones caducadas
    await iniciarSesion('jefa');
    assert.equal(await filaDe(sesion), undefined);
});

test('caduca a las 8 horas de entrar aunque esté en uso', async () => {
    const sesion = await iniciarSesion('jefa');
    const envejecer = async minutos => {
        const datos = JSON.parse((await filaDe(sesion)).datos);
        datos.creada = Date.now() - minutos * MINUTO;
        await admin.query('UPDATE sesiones SET datos = ? WHERE id = ?', [JSON.stringify(datos), huella(sesion)]);
    };

    await envejecer(8 * 60 - 1);
    assert.equal((await pedir('/sesion', { sesion })).status, 200);

    await envejecer(8 * 60 + 1);
    assert.equal((await guardar(sesion)).status, 401);
    assert.equal(await filaDe(sesion), undefined);
    assert.deepEqual(await contexto.contar(), SIN_NADA);
});
