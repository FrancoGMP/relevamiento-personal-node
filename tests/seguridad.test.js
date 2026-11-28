// Pruebas del filtro de Host, las cabeceras de seguridad y el rechazo de arranque.
// No necesitan la base de datos: ninguna petición de este archivo llega a consultarla.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

// Si por error alguna petición llegara a la base, nunca sería a la real
process.env.DB_NAME = 'relevamiento_app_test';

const SERVIDOR = path.join(__dirname, '..', 'dist', 'server.js');

// fetch no permite fijar la cabecera Host, por eso se usa node:http
const pedir = (puerto, { ruta = '/', metodo = 'GET', host, cabeceras = {}, cuerpo } = {}) =>
    new Promise((resolve, reject) => {
        const peticion = http.request({
            hostname: '127.0.0.1',
            port: puerto,
            path: ruta,
            method: metodo,
            headers: { ...cabeceras, ...(host === undefined ? {} : { Host: host }) }
        }, res => {
            let texto = '';
            res.setEncoding('utf8');
            res.on('data', trozo => { texto += trozo; });
            res.on('end', () => resolve({ status: res.statusCode, cabeceras: res.headers, texto }));
        });
        peticion.on('error', reject);
        peticion.end(cuerpo);
    });

// Convierte la política en { directiva: [valores] }
const directivas = politica => Object.fromEntries(
    politica.split(';').map(parte => parte.trim().split(/\s+/)).map(([nombre, ...valores]) => [nombre, valores])
);

const comprobarCabeceras = (res, caso) => {
    assert.equal(res.cabeceras['x-content-type-options'], 'nosniff', caso);
    assert.equal(res.cabeceras['x-frame-options'], 'DENY', caso);
    assert.equal(res.cabeceras['referrer-policy'], 'same-origin', caso);
    assert.equal(res.cabeceras['x-powered-by'], undefined, caso);
    assert.ok(res.cabeceras['content-security-policy'], caso);
};

describe('peticiones a la aplicación', () => {
    let server;
    let puerto;
    let script; // Ruta del script compilado: su nombre cambia en cada compilación

    before(async () => {
        const app = require('../dist/app');
        await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
        puerto = server.address().port;
        script = (await pedir(puerto)).texto.match(/<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/i)?.[1];
        assert.ok(script, 'la página no carga ningún script de /assets/');
    });

    after(async () => {
        server?.close();
        await require('../dist/config/db').promise().end();
    });

    test('se atienden los nombres del propio equipo, con y sin puerto', async () => {
        const nombres = ['localhost', '127.0.0.1', '[::1]', 'LocalHost'];
        for (const host of nombres.flatMap(nombre => [nombre, `${nombre}:${puerto}`])) {
            const res = await pedir(puerto, { host });
            assert.equal(res.status, 200, host);
        }
    });

    test('cualquier otro Host recibe 403 sin más detalles', async () => {
        const hosts = [
            'ejemplo.com',
            'ejemplo.com:3001',
            'localhost.ejemplo.com',
            '127.0.0.1.ejemplo.com',
            'ejemplo.localhost',
            'ejemplo.com@localhost',
            'localhost@ejemplo.com',
            'localhost, ejemplo.com',
            'localhost.',
            '0.0.0.0',
            '127.0.0.2',
            '192.168.1.10:3001',
            '::1',
            '[::]',
            '[::1].ejemplo.com',
            'localhost:abc',
            'localhost:3001:3001'
        ];
        for (const host of hosts) {
            const res = await pedir(puerto, { host });
            assert.equal(res.status, 403, `Host: "${host}"`);
            assert.deepEqual(JSON.parse(res.texto), { mensaje: 'Acceso no permitido' }, `Host: "${host}"`);
        }
    });

    test('X-Forwarded-Host no sustituye a la cabecera Host', async () => {
        const res = await pedir(puerto, { host: 'ejemplo.com', cabeceras: { 'X-Forwarded-Host': 'localhost' } });
        assert.equal(res.status, 403);
    });

    test('una petición sin cabecera Host o con ella vacía recibe 403', async () => {
        // Se escribe a mano: http.request sustituye un Host vacío por el suyo.
        // HTTP/1.0 permite omitirlo; con HTTP/1.1 Node rechaza la petición antes de llegar a Express
        const enviar = texto => new Promise((resolve, reject) => {
            let respuesta = '';
            const socket = net.connect(puerto, '127.0.0.1', () => socket.write(texto));
            socket.setEncoding('utf8');
            socket.on('data', trozo => { respuesta += trozo; });
            socket.on('end', () => resolve(respuesta));
            socket.on('error', reject);
        });
        for (const peticion of ['GET / HTTP/1.0\r\n\r\n', 'GET / HTTP/1.0\r\nHost:\r\n\r\n']) {
            assert.match(await enviar(peticion), /^HTTP\/1\.1 403 /, JSON.stringify(peticion));
        }
    });

    test('el filtro de Host protege las páginas, los scripts y la API', async () => {
        const peticiones = [
            { ruta: '/' },
            { ruta: '/index.html' },
            { ruta: script },
            { ruta: '/sesion' },
            { ruta: '/sesion', metodo: 'POST' },
            { ruta: '/sesion', metodo: 'DELETE' },
            { ruta: '/obtenerEmpleados' },
            { ruta: '/obtenerReporte/1' },
            { ruta: '/no-existe' },
            { ruta: '/guardarTareaYTurno', metodo: 'OPTIONS' },
            // El JSON mal formado comprueba que se rechaza antes de leer el cuerpo
            {
                ruta: '/guardarTareaYTurno',
                metodo: 'POST',
                cabeceras: { 'Content-Type': 'application/json' },
                cuerpo: '[{'
            }
        ];
        for (const peticion of peticiones) {
            const caso = `${peticion.metodo || 'GET'} ${peticion.ruta}`;
            const res = await pedir(puerto, { ...peticion, host: 'ejemplo.com' });
            assert.equal(res.status, 403, caso);
            assert.deepEqual(JSON.parse(res.texto), { mensaje: 'Acceso no permitido' }, caso);
        }
    });

    test('las respuestas correctas y de error llevan las cabeceras de seguridad', async () => {
        const casos = [
            [200, { ruta: '/' }],
            [200, { ruta: script }],
            [401, { ruta: '/obtenerReporte/abc' }], // Sin sesión no se llega a validar el ID
            [400, {
                ruta: '/guardarTareaYTurno',
                metodo: 'POST',
                cabeceras: { 'Content-Type': 'application/json' },
                cuerpo: '[{'
            }],
            [403, { ruta: '/', host: 'ejemplo.com' }]
        ];
        for (const [status, peticion] of casos) {
            const caso = `${status} ${peticion.ruta}`;
            const res = await pedir(puerto, peticion);
            assert.equal(res.status, status, caso);
            comprobarCabeceras(res, caso);
            assert.deepEqual(directivas(res.cabeceras['content-security-policy'])['frame-ancestors'], ["'none'"], caso);
        }
    });

    test('una ruta inexistente responde 404 con cabeceras de seguridad', async () => {
        const res = await pedir(puerto, { ruta: '/no-existe' });
        assert.equal(res.status, 404);
        comprobarCabeceras(res, '404');
        // El 404 de Express sustituye la política por una todavía más estricta
        assert.equal(res.cabeceras['content-security-policy'], "default-src 'none'");
    });

    test('la política de contenido solo admite scripts propios, nunca en línea ni externos', async () => {
        const res = await pedir(puerto);
        const politica = directivas(res.cabeceras['content-security-policy']);
        assert.deepEqual(politica['default-src'], ["'self'"]);
        assert.deepEqual(politica['script-src'], ["'self'"]);
        // Estas directivas tendrían prioridad sobre script-src
        assert.equal(politica['script-src-elem'], undefined);
        assert.equal(politica['script-src-attr'], undefined);
        // Ninguna directiva admite otro origen
        for (const [nombre, valores] of Object.entries(politica)) {
            for (const valor of valores) {
                assert.match(valor, /^('self'|'none'|'unsafe-inline'|data:)$/, `${nombre}: ${valor}`);
            }
        }
        assert.deepEqual(politica['object-src'], ["'none'"]);
        assert.deepEqual(politica['base-uri'], ["'self'"]);
        assert.deepEqual(politica['form-action'], ["'self'"]);
    });

    test('la página no usa scripts en línea ni recursos de otros orígenes', async () => {
        const { status, texto } = await pedir(puerto);
        assert.equal(status, 200);

        const scripts = [...texto.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
        assert.ok(scripts.length > 0);
        for (const [, atributos, contenido] of scripts) {
            assert.equal(contenido.trim(), '', 'script en línea');
            assert.match(atributos, /\bsrc="[^"]+"/, 'script sin src');
        }
        // Scripts, hojas de estilo y demás recursos: solo rutas del propio servidor
        for (const [, origen] of texto.matchAll(/\s(?:src|href)\s*=\s*["']?([^"'\s>]+)/gi)) {
            assert.match(origen, /^\/(?![/\\])/, `recurso externo o relativo: ${origen}`);
        }
        assert.doesNotMatch(texto, /<[^>]+\son[a-z]+\s*=/i, 'manejador en línea');
        assert.doesNotMatch(texto, /javascript:/i);
    });
});

describe('arranque del servidor', () => {
    // Arranca server.js en otro proceso, en un puerto libre.
    // Termina cuando el proceso sale o, si llega a escuchar, en cuanto lo anuncia.
    const arrancar = host => new Promise((resolve, reject) => {
        const proceso = spawn(process.execPath, [SERVIDOR], {
            env: { ...process.env, HOST: host, PORT: '0' }
        });
        let salida = '';
        let errores = '';
        let escucho = false;
        const limite = setTimeout(() => proceso.kill(), 10000);

        proceso.stdout.on('data', trozo => {
            salida += trozo;
            if (salida.includes('Aplicación disponible')) {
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

    test('con una dirección que no es local termina con código 1 y no escucha', async () => {
        for (const host of ['0.0.0.0', '::', '192.168.1.10', 'ejemplo.com', '127.0.0.1.ejemplo.com', '[::1]']) {
            const { codigo, escucho, errores } = await arrancar(host);
            assert.equal(escucho, false, host);
            assert.equal(codigo, 1, host);
            assert.ok(errores.includes(`HOST=${host} abriría la aplicación a la red`), `${host}: ${errores}`);
        }
    });

    // Las tres direcciones que admite el README
    for (const host of ['127.0.0.1', 'localhost', '::1']) {
        test(`con HOST=${host} arranca`, async () => {
            const { escucho, errores } = await arrancar(host);
            assert.equal(escucho, true, errores);
        });
    }
});
