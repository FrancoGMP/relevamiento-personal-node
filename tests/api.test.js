// Pruebas de la API. Necesitan MySQL/MariaDB encendido.
// Usan una base propia que se crea y se borra en cada ejecución; la base real no se toca.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

const TEST_DB = 'relevamiento_app_test';
process.env.DB_NAME = TEST_DB; // tiene prioridad sobre .env
const { db } = require('../src/config/env');

let admin;
let connection;
let server;
let baseUrl;

before(async () => {
    // Seguro: las pruebas escriben y borran, así que nunca deben apuntar a la base real
    assert.equal(db.database, TEST_DB);

    const { database, ...servidor } = db; // la base todavía no existe
    admin = await mysql.createConnection({ ...servidor, multipleStatements: true });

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
    const app = require('../src/app');
    connection = require('../src/config/db');
    await new Promise(resolve => { server = app.listen(0, resolve); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
    await admin.query('DELETE FROM actividades; DELETE FROM turnos;');
});

after(async () => {
    server?.close();
    connection?.end();
    await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
    await admin.end();
});

const asignacion = (empleado_id, descripcion, fechaTurno, inicio, fin) => ({
    empleado_id,
    descripcion,
    fecha: '2026-03-01',
    turno: { fecha: fechaTurno, horario_inicio: inicio, horario_fin: fin }
});

const guardar = cuerpo => fetch(`${baseUrl}/guardarTareaYTurno`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo)
});

const contar = async () => {
    const [[fila]] = await admin.query(
        'SELECT (SELECT COUNT(*) FROM actividades) AS actividades, (SELECT COUNT(*) FROM turnos) AS turnos'
    );
    return fila;
};

test('cada actividad queda vinculada con su propio turno', async () => {
    const res = await guardar([
        asignacion(1, 'A', '2026-03-02', '09:00', '10:00'),
        asignacion(2, 'B', '2026-03-03', '11:00', '12:00')
    ]);
    assert.equal(res.status, 200);

    const [filas] = await admin.query(`
        SELECT a.descripcion, a.empleado_id, t.empleado_id AS empleado_turno, t.horario_inicio
        FROM actividades a JOIN turnos t ON t.id = a.turno_id
        ORDER BY a.descripcion
    `);
    assert.deepEqual(filas.map(f => [f.descripcion, f.empleado_id, f.empleado_turno, f.horario_inicio]), [
        ['A', 1, 1, '09:00:00'],
        ['B', 2, 2, '11:00:00']
    ]);
});

test('si una asignación falla no se guarda nada', async () => {
    const res = await guardar([
        asignacion(1, 'válida', '2026-03-02', '09:00', '10:00'),
        asignacion(999, 'empleado inexistente', '2026-03-02', '09:00', '10:00')
    ]);
    assert.equal(res.status, 500);
    assert.deepEqual(await contar(), { actividades: 0, turnos: 0 });
});

test('si falla la actividad, su turno tampoco queda guardado', async () => {
    const res = await guardar([asignacion(1, null, '2026-03-02', '09:00', '10:00')]);
    assert.equal(res.status, 500);
    assert.deepEqual(await contar(), { actividades: 0, turnos: 0 });
});

test('el reporte devuelve una fila por actividad, con los datos de su turno', async () => {
    await guardar([asignacion(1, 'A', '2026-03-02', '09:00', '10:00')]);
    await guardar([asignacion(1, 'B', '2026-03-03', '11:00', '12:00')]);
    await guardar([asignacion(1, 'C', '2026-03-04', '13:00', '14:00')]);

    const res = await fetch(`${baseUrl}/obtenerReporte/1`);
    assert.equal(res.status, 200);
    const filas = await res.json();

    assert.deepEqual(
        filas.map(f => [f.descripcion, f.fecha, f.fecha_turno, f.horario_inicio, f.horario_fin]),
        [
            ['A', '2026-03-01', '2026-03-02', '09:00:00', '10:00:00'],
            ['B', '2026-03-01', '2026-03-03', '11:00:00', '12:00:00'],
            ['C', '2026-03-01', '2026-03-04', '13:00:00', '14:00:00']
        ]
    );
});

test('una actividad antigua sin turno_id aparece sin horario', async () => {
    await admin.query("INSERT INTO actividades (empleado_id, descripcion, fecha) VALUES (1, 'antigua', '2024-11-06')");
    const filas = await (await fetch(`${baseUrl}/obtenerReporte/1`)).json();
    assert.equal(filas.length, 1);
    assert.equal(filas[0].fecha_turno, null);
});

test('un empleado sin actividades recibe una lista vacía', async () => {
    const res = await fetch(`${baseUrl}/obtenerReporte/2`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), []);
});

test('Express sirve las páginas y sus scripts', async () => {
    for (const ruta of ['/', '/empleados.html', '/js/api.js', '/js/asignar.js', '/js/empleados.js']) {
        const res = await fetch(baseUrl + ruta);
        assert.equal(res.status, 200, ruta);
    }
});

test('el código del servidor no queda publicado', async () => {
    for (const ruta of ['/src/app.js', '/src/config/db.js', '/package.json']) {
        const res = await fetch(baseUrl + ruta);
        assert.equal(res.status, 404, ruta);
    }
});

test('obtenerEmpleados devuelve solo los campos que usa el frontend', async () => {
    const res = await fetch(`${baseUrl}/obtenerEmpleados`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), [
        { id: 1, nombre: 'Uno', apellido: 'Prueba', puesto: 'Tester' },
        { id: 2, nombre: 'Dos', apellido: 'Prueba', puesto: 'Tester' }
    ]);
});

test('guardar sin actividades responde 400', async () => {
    for (const cuerpo of [[], {}]) {
        const res = await guardar(cuerpo);
        assert.equal(res.status, 400);
        assert.deepEqual(await res.json(), { mensaje: 'No se enviaron actividades válidas' });
    }
});

test('una asignación sin turno responde un error en JSON', async () => {
    const res = await guardar([{ empleado_id: 1, descripcion: 'A', fecha: '2026-03-01' }]);
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { mensaje: 'Error al guardar las actividades y los turnos' });
});
