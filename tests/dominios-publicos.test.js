// Pruebas con DOMINIOS_PUBLICOS definido (publicación tras un proxy con HTTPS).
// Necesitan MySQL/MariaDB encendido. La configuración se lee al importar: por eso van en archivo propio.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

// Con espacios, mayúsculas y huecos a propósito
process.env.DOMINIOS_PUBLICOS = ' App.Ejemplo.test , otro.ejemplo.test,,';
process.env.SESSION_SECRET = 's'.repeat(32);

const { preparar, CONTRASENA, TEST_DB } = require('./ayuda');

const DOMINIO = 'app.ejemplo.test';
const RAIZ = path.join(__dirname, '..');
const HSTS = 'max-age=31536000';

let contexto;
let puerto;

before(async () => {
    contexto = await preparar();
    puerto = Number(new URL(contexto.baseUrl).port);
});

after(async () => {
    await contexto?.cerrar();
});

// fetch no permite fijar la cabecera Host, por eso se usa node:http
const pedir = ({ ruta = '/', metodo = 'GET', host = DOMINIO, cabeceras = {}, cuerpo } = {}) =>
    new Promise((resolve, reject) => {
        const datos = cuerpo === undefined ? undefined : JSON.stringify(cuerpo);
        const peticion = http.request({
            hostname: '127.0.0.1',
            port: puerto,
            path: ruta,
            method: metodo,
            headers: {
                ...(datos === undefined ? {} : {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(datos)
                }),
                ...cabeceras,
                Host: host
            }
        }, res => {
            let texto = '';
            res.setEncoding('utf8');
            res.on('data', trozo => { texto += trozo; });
            res.on('end', () => resolve({ status: res.statusCode, cabeceras: res.headers, texto }));
        });
        peticion.on('error', reject);
        peticion.end(datos);
    });

const POR_HTTPS = { 'X-Forwarded-Proto': 'https' };
const entrar = (cabeceras, usuario = 'jefa', contrasena = CONTRASENA) =>
    pedir({ ruta: '/sesion', metodo: 'POST', cabeceras, cuerpo: { usuario, contrasena } });

test('se atienden los dominios configurados y los del propio equipo', async () => {
    const nombres = [DOMINIO, 'APP.EJEMPLO.TEST', 'otro.ejemplo.test', 'localhost', '127.0.0.1', '[::1]'];
    for (const host of nombres.flatMap(nombre => [nombre, `${nombre}:443`])) {
        assert.equal((await pedir({ host })).status, 200, host);
    }
});

test('cualquier otro Host recibe 403, también con X-Forwarded-Host de un dominio admitido', async () => {
    const hosts = [
        'ejemplo.test',
        'sub.app.ejemplo.test',
        'app.ejemplo.test.atacante.test',
        'appxejemplo.test',
        'app.ejemplo.test.',
        'app.ejemplo.test@atacante.test',
        'app.ejemplo.test, otro.ejemplo.test',
        'atacante.test'
    ];
    for (const host of hosts) {
        for (const ruta of ['/', '/sesion']) {
            const res = await pedir({ host, ruta, cabeceras: { 'X-Forwarded-Host': DOMINIO } });
            assert.equal(res.status, 403, `${host} ${ruta}`);
            assert.deepEqual(JSON.parse(res.texto), { mensaje: 'Acceso no permitido' });
        }
    }
});

test('envía Strict-Transport-Security en páginas, API, errores y rechazos', async () => {
    const casos = [
        [200, { ruta: '/' }],
        [401, { ruta: '/sesion' }],
        [404, { ruta: '/no-existe' }],
        [403, { ruta: '/', host: 'atacante.test' }]
    ];
    for (const [status, peticion] of casos) {
        const res = await pedir(peticion);
        assert.equal(res.status, status, peticion.ruta);
        assert.equal(res.cabeceras['strict-transport-security'], HSTS, `${status} ${peticion.ruta}`);
    }
});

test('tras el proxy con HTTPS la cookie es Secure, sirve para la sesión y permite salir', async () => {
    const res = await entrar({ ...POR_HTTPS, Origin: `https://${DOMINIO}` });
    assert.equal(res.status, 200);
    const [setCookie] = res.cabeceras['set-cookie'];
    assert.match(setCookie, /^sesion=/);
    assert.match(setCookie, /; Secure(;|$)/);
    assert.match(setCookie, /; HttpOnly(;|$)/);
    assert.match(setCookie, /; SameSite=Strict(;|$)/);

    const cabeceras = { ...POR_HTTPS, Cookie: setCookie.split(';')[0] };
    const actual = await pedir({ ruta: '/sesion', cabeceras });
    assert.equal(actual.status, 200);
    assert.equal(JSON.parse(actual.texto).usuario, 'jefa');
    // La renovación en cada petición también va como Secure
    assert.match(actual.cabeceras['set-cookie'][0], /; Secure(;|$)/);

    const salida = await pedir({
        ruta: '/sesion',
        metodo: 'DELETE',
        cabeceras: { ...cabeceras, 'X-CSRF-Token': JSON.parse(actual.texto).csrf, Origin: `https://${DOMINIO}` }
    });
    assert.equal(salida.status, 204);
    assert.equal((await pedir({ ruta: '/sesion', cabeceras })).status, 401);
});

test('sin X-Forwarded-Proto: https no se emite la cookie de sesión', async () => {
    for (const cabeceras of [{}, { 'X-Forwarded-Proto': 'http' }]) {
        const res = await entrar(cabeceras);
        assert.equal(res.cabeceras['set-cookie'], undefined, JSON.stringify(cabeceras));
    }
});

test('un Origin ajeno sigue rechazado en el dominio público', async () => {
    const res = await entrar({ ...POR_HTTPS, Origin: 'https://atacante.test' });
    assert.equal(res.status, 403);
    assert.equal(res.cabeceras['set-cookie'], undefined);
});

test('el límite de intentos usa la IP que añade el proxy, no la que declara el cliente', async () => {
    const fallar = ip => entrar({ ...POR_HTTPS, 'X-Forwarded-For': ip }, 'nadie', 'contraseña-errónea-123');
    for (let i = 0; i < 5; i++) assert.equal((await fallar('203.0.113.10')).status, 401, `intento ${i + 1}`);

    assert.equal((await fallar('203.0.113.10')).status, 429);
    // Anteponer direcciones inventadas no cambia el equipo: cuenta la última
    assert.equal((await fallar('198.51.100.7, 203.0.113.10')).status, 429);
    // Otro equipo no queda bloqueado
    assert.equal((await fallar('203.0.113.11')).status, 401);
});

describe('arranque con DOMINIOS_PUBLICOS', () => {
    // Termina cuando el proceso sale o, si llega a escuchar, en cuanto lo anuncia
    const arrancar = (argumentos, secreto) => new Promise((resolve, reject) => {
        const env = {
            ...process.env,
            DB_NAME: TEST_DB,
            DOMINIOS_PUBLICOS: DOMINIO,
            SESSION_SECRET: secreto,
            HOST: '127.0.0.1',
            PORT: '0'
        };
        const proceso = spawn(process.execPath, argumentos, { cwd: RAIZ, env });
        let escucho = false;
        let errores = '';
        const limite = setTimeout(() => proceso.kill(), 10000);
        proceso.stdout.on('data', trozo => {
            if (String(trozo).includes('Aplicación disponible')) {
                escucho = true;
                proceso.kill();
            }
        });
        proceso.stderr.on('data', trozo => { errores += trozo; });
        proceso.on('error', reject);
        proceso.on('close', codigo => {
            clearTimeout(limite);
            resolve({ codigo, escucho, errores });
        });
    });

    // Cadena vacía y no ausente: así un .env no puede aportar el valor
    const insuficientes = [['sin definir', ''], ['de 31 caracteres', 'x'.repeat(31)]];
    for (const [caso, secreto] of insuficientes) {
        for (const argumentos of [['dist/server.js'], ['app.js']]) {
            test(`falla ${argumentos[0]} con SESSION_SECRET ${caso}`, async () => {
                const { codigo, escucho, errores } = await arrancar(argumentos, secreto);
                assert.equal(escucho, false);
                assert.equal(codigo, 1, errores);
                assert.match(errores, /Con DOMINIOS_PUBLICOS hay que definir SESSION_SECRET/);
            });
        }
    }

    test('arranca con SESSION_SECRET de 32 caracteres', async () => {
        const { escucho, errores } = await arrancar(['dist/server.js'], 'x'.repeat(32));
        assert.equal(escucho, true, errores);
    });
});
