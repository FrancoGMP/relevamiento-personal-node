// Límite de intentos por usuario. Necesita MySQL/MariaDB encendido.
// El contador vive en memoria: este archivo tiene su propio proceso y las pruebas van en orden.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, CONTRASENA } = require('./ayuda');

const MALA = 'contraseña-equivocada';
const DEMASIADOS = { mensaje: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' };

let contexto;
let entrar;

before(async () => {
    contexto = await preparar();
    ({ entrar } = contexto);
});

after(async () => {
    await contexto?.cerrar();
});

test('las entradas correctas no cuentan para el límite', async () => {
    for (let i = 1; i <= 7; i++) {
        assert.equal((await entrar('jefa')).status, 200, `entrada ${i}`);
    }
});

test('tras 5 fallos con un usuario se responde 429, incluso con la contraseña correcta', async () => {
    for (let i = 1; i <= 5; i++) {
        assert.equal((await entrar('jefa', MALA)).status, 401, `fallo ${i}`);
    }
    for (const [usuario, contrasena] of [['jefa', MALA], ['jefa', CONTRASENA], ['JEFA', CONTRASENA]]) {
        const res = await entrar(usuario, contrasena);
        assert.equal(res.status, 429, usuario);
        assert.deepEqual(await res.json(), DEMASIADOS);
        assert.deepEqual(res.headers.getSetCookie(), []);
    }
});

test('el bloqueo de un usuario no deja fuera a los demás', async () => {
    assert.equal((await entrar('empleado.uno')).status, 200);
});

// La base ignora los espacios finales y las tildes al comparar: son la misma cuenta
test('escribir de otra forma el usuario bloqueado no esquiva el límite', async () => {
    const estados = {};
    for (const variante of ['jefa ', 'jefa  ', 'jéfa']) {
        estados[variante] = (await entrar(variante, CONTRASENA)).status;
    }
    // 429 por el límite o, como mínimo, 401: nunca debe abrirse la cuenta bloqueada
    assert.deepEqual(Object.entries(estados).filter(([, estado]) => estado === 200), []);
});
