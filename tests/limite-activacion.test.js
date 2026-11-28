// Límite de activaciones fallidas. Necesita MySQL/MariaDB encendido.
// El contador vive en memoria: este archivo tiene su propio proceso.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, CONTRASENA } = require('./ayuda');

let contexto;

before(async () => {
    contexto = await preparar();
});

after(async () => {
    await contexto?.cerrar();
});

test('tras 10 activaciones fallidas desde un equipo se responde 429, incluso con un código válido', async () => {
    const { admin, pedir, entrar, iniciarSesion } = contexto;
    const sesion = await iniciarSesion('jefa');
    const codigoDe = async id =>
        (await (await pedir(`/empleados/${id}/codigo`, { sesion, metodo: 'POST' })).json()).codigo;
    const activar = (codigo, usuario) =>
        pedir('/activacion', { metodo: 'POST', cuerpo: { codigo, usuario, contrasena: CONTRASENA } });

    const primero = await codigoDe(2);
    for (let i = 1; i <= 9; i++) {
        assert.equal((await activar('AAAA-BBBB-CCCC', 'nadie')).status, 400, `fallo ${i}`);
    }
    // Una activación correcta no cuenta
    assert.equal((await activar(primero, 'dos')).status, 200);
    const segundo = await codigoDe(2);
    assert.equal((await activar('AAAA-BBBB-CCCC', 'nadie')).status, 400, 'fallo 10');

    const res = await activar(segundo, 'dos.nuevo');
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { mensaje: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' });
    const [[{ usuario }]] = await admin.query('SELECT usuario FROM usuarios WHERE empleado_id = 2');
    assert.equal(usuario, 'dos');
    const [[{ n }]] = await admin.query('SELECT COUNT(*) AS n FROM activaciones');
    assert.equal(n, 1, 'el código no se consume');

    // Es un límite propio: no impide iniciar sesión
    assert.equal((await entrar('dos')).status, 200);
});
