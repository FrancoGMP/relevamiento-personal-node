// Sin DOMINIOS_PUBLICOS todo sigue como en la instalación local. Necesitan MySQL/MariaDB encendido.
// El filtro de Host y el arranque local ya se prueban en seguridad.test.js.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Vacías y no ausentes: así un .env no puede cambiarlas
process.env.DOMINIOS_PUBLICOS = '';
process.env.SESSION_SECRET = '';

const { preparar, CONTRASENA } = require('./ayuda');

let contexto;

before(async () => {
    contexto = await preparar();
});

after(async () => {
    await contexto?.cerrar();
});

test('no envía Strict-Transport-Security', async () => {
    for (const ruta of ['/', '/sesion', '/no-existe']) {
        const res = await contexto.pedir(ruta);
        assert.equal(res.headers.get('strict-transport-security'), null, ruta);
    }
});

test('por HTTP la cookie no es Secure y X-Forwarded-Proto no se tiene en cuenta', async () => {
    for (const cabeceras of [{}, { 'X-Forwarded-Proto': 'https' }]) {
        const sesion = await contexto.iniciarSesion('jefa', { cabeceras });
        assert.doesNotMatch(sesion.setCookie, /; Secure(;|$)/i, JSON.stringify(cabeceras));
        assert.match(sesion.setCookie, /; HttpOnly(;|$)/);
        assert.equal((await contexto.pedir('/sesion', { sesion })).status, 200);
    }
});

test('X-Forwarded-For no permite saltarse el límite de intentos', async () => {
    const fallar = ip => contexto.entrar('nadie', 'contraseña-errónea-123', { cabeceras: { 'X-Forwarded-For': ip } });
    for (let i = 0; i < 5; i++) assert.equal((await fallar(`203.0.113.${i}`)).status, 401, `intento ${i + 1}`);
    assert.equal((await fallar('203.0.113.99')).status, 429);
    assert.equal((await contexto.entrar('nadie', CONTRASENA)).status, 429);
});

test('con la variable ausente, vacía o solo con comas no se exige SESSION_SECRET', () => {
    for (const valor of [undefined, '', ' , ,']) {
        const env = { ...process.env, SESSION_SECRET: '' };
        if (valor === undefined) delete env.DOMINIOS_PUBLICOS;
        else env.DOMINIOS_PUBLICOS = valor;
        const { status, stdout, stderr } = spawnSync(
            process.execPath,
            ['-e', "process.stdout.write(String(require('./dist/config/env').modoPublico))"],
            { cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 10000 }
        );
        assert.equal(status, 0, stderr);
        assert.equal(stdout, 'false', JSON.stringify(valor));
    }
});
