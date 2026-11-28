// Límite de intentos por equipo. Necesita MySQL/MariaDB encendido.
// El contador vive en memoria: este archivo tiene su propio proceso.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { preparar } = require('./ayuda');

let contexto;

before(async () => {
    contexto = await preparar();
});

after(async () => {
    await contexto?.cerrar();
});

test('tras 20 fallos desde un equipo se responde 429 a cualquier usuario', async () => {
    for (let i = 1; i <= 20; i++) {
        const res = await contexto.entrar(`nadie${i}`, 'contraseña-equivocada');
        assert.equal(res.status, 401, `fallo ${i}`);
    }
    // Una cuenta sin ningún fallo y con la contraseña correcta
    const res = await contexto.entrar('jefa');
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { mensaje: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' });
    assert.deepEqual(res.headers.getSetCookie(), []);
});
