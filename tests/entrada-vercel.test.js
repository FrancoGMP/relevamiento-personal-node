// Pruebas de app.js (raíz), la entrada que usa Vercel. No necesitan la base de datos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');

// Proceso aparte: así se ve qué hace la entrada con solo cargarla
const ejecutar = codigo => spawnSync(process.execPath, ['-e', codigo], {
    cwd: RAIZ,
    env: { ...process.env, DB_NAME: 'relevamiento_app_test', DOMINIOS_PUBLICOS: '' },
    encoding: 'utf8',
    timeout: 10000
});

test('las pruebas apuntan a una base de este equipo, no a una remota', () => {
    process.env.DB_NAME = 'relevamiento_app_test';
    const { db } = require('../dist/config/env');
    // Sin mostrar el valor: podría ser un dato privado
    assert.ok(['localhost', '127.0.0.1', '::1'].includes(db.host), 'DB_HOST no es de este equipo');
});

test('app.js exporta la aplicación compilada sin escuchar y sin dejar el proceso abierto', () => {
    const { status, signal, stdout, stderr } = ejecutar(`
        const net = require('node:net');
        let escuchas = 0;
        const original = net.Server.prototype.listen;
        net.Server.prototype.listen = function (...args) { escuchas++; return original.apply(this, args); };
        const app = require('./app.js');
        process.on('exit', () => process.stdout.write(JSON.stringify({
            escuchas,
            tipo: typeof app,
            maneja: typeof app.handle,
            esLaCompilada: app === require('./dist/app')
        })));
    `);
    assert.equal(signal, null, 'el proceso no terminó solo');
    assert.equal(status, 0, stderr);
    assert.deepEqual(JSON.parse(stdout), { escuchas: 0, tipo: 'function', maneja: 'function', esLaCompilada: true });
});

test('lo que exporta app.js atiende peticiones cuando otro lo pone a escuchar', () => {
    const { status, stdout, stderr } = ejecutar(`
        const app = require('./app.js');
        const server = app.listen(0, '127.0.0.1', async () => {
            const res = await fetch('http://127.0.0.1:' + server.address().port + '/');
            process.stdout.write(String(res.status));
            await res.text();
            server.close();
        });
    `);
    assert.equal(status, 0, stderr);
    assert.equal(stdout, '200');
});
