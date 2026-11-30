// Preparación común de las pruebas que usan la base. No es un archivo de pruebas.
// Cada archivo corre en su propio proceso y en paralelo: un bloqueo de MySQL hace que
// se turnen, porque todos borran y recrean la misma base de pruebas.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

const TEST_DB = 'relevamiento_app_test';
process.env.DB_NAME = TEST_DB; // tiene prioridad sobre .env
const { db } = require('../dist/config/env');

const CONTRASENA = 'contraseña-de-prueba-123';

// Crea la base, dos empleados y las cuentas de prueba, y arranca la app en un puerto libre
async function preparar() {
    // Seguro: las pruebas escriben y borran, así que nunca deben apuntar a la base real
    assert.equal(db.database, TEST_DB);
    // Un .env puede apuntar a un servidor remoto: allí solo se borra y recrea si se pide expresamente
    assert.ok(['localhost', '127.0.0.1', '::1'].includes(db.host) || process.env.PRUEBAS_REMOTAS === 'si',
        'DB_HOST no es local: para probar contra ese servidor define PRUEBAS_REMOTAS=si');

    const { database, ...servidor } = db; // la base todavía no existe
    const admin = await mysql.createConnection({ ...servidor, multipleStatements: true });
    const [[{ bloqueada }]] = await admin.query('SELECT GET_LOCK(?, 300) AS bloqueada', [TEST_DB]);
    assert.equal(Number(bloqueada), 1, 'no se pudo reservar la base de pruebas');

    const schema = fs.readFileSync(path.join(__dirname, '..', 'relevamiento_app.sql'), 'utf8')
        .replace(/^(CREATE DATABASE|USE) .*$/gm, '');

    await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB}; CREATE DATABASE ${TEST_DB}; USE ${TEST_DB};`);
    await admin.query(schema);
    await admin.query(`
        INSERT INTO empleados (id, nombre, apellido, dni, puesto, fecha_ingreso, estado, horario_entrada, horario_salida)
        VALUES (1, 'Uno', 'Prueba', '1', 'Tester', '2024-01-01', 'trabajando', '09:00', '17:00'),
               (2, 'Dos', 'Prueba', '2', 'Tester', '2024-01-01', 'trabajando', '09:00', '17:00')
    `);

    // Se cargan después de crear la base y de definir DB_NAME
    const app = require('../dist/app');
    const connection = require('../dist/config/db');
    const { crearAdministrador } = require('../dist/services/usuarios.service');
    const { crearHash } = require('../dist/utils/contrasenas');

    await crearAdministrador('jefa', CONTRASENA);
    await admin.query(
        "INSERT INTO usuarios (usuario, password_hash, rol, empleado_id) VALUES ('empleado.uno', ?, 'empleado', 1)",
        [await crearHash(CONTRASENA)]
    );

    let server;
    await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Petición con la sesión indicada: envía su cookie y su token, salvo que se sustituyan
    const pedir = (ruta, { sesion, metodo = 'GET', cuerpo, cabeceras = {} } = {}) => {
        const todas = {
            ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(sesion ? { Cookie: sesion.cookie, 'X-CSRF-Token': sesion.csrf } : {}),
            ...cabeceras
        };
        for (const nombre of Object.keys(todas)) {
            if (todas[nombre] === undefined) delete todas[nombre];
        }
        return fetch(baseUrl + ruta, {
            method: metodo,
            headers: todas,
            body: cuerpo === undefined || typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)
        });
    };

    const entrar = (usuario, contrasena = CONTRASENA, opciones = {}) =>
        pedir('/sesion', { ...opciones, metodo: 'POST', cuerpo: { usuario, contrasena } });

    // Entra y devuelve lo necesario para las peticiones siguientes
    const iniciarSesion = async (usuario, opciones) => {
        const res = await entrar(usuario, CONTRASENA, opciones);
        assert.equal(res.status, 200, `no se pudo entrar como ${usuario}`);
        const [setCookie] = res.headers.getSetCookie();
        const datos = await res.json();
        return { cookie: setCookie.split(';')[0], setCookie, csrf: datos.csrf, datos };
    };

    const contar = async () => {
        const [[fila]] = await admin.query(
            'SELECT (SELECT COUNT(*) FROM actividades) AS actividades, (SELECT COUNT(*) FROM turnos) AS turnos'
        );
        return fila;
    };

    const cerrar = async () => {
        server.close();
        connection.end();
        await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
        await admin.end(); // libera el bloqueo
    };

    return { admin, servidor: db, baseUrl, pedir, entrar, iniciarSesion, contar, cerrar };
}

const asignacion = (empleado_id, descripcion, fechaTurno, inicio, fin) => ({
    empleado_id,
    descripcion,
    fecha: '2026-03-01',
    turno: { fecha: fechaTurno, horario_inicio: inicio, horario_fin: fin }
});

module.exports = { preparar, asignacion, CONTRASENA, TEST_DB };
