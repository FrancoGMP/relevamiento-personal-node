// Pruebas de la API. Necesitan MySQL/MariaDB encendido.
// Usan una base propia que se crea y se borra en cada ejecución; la base real no se toca.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

const TEST_DB = 'relevamiento_app_test';
process.env.DB_NAME = TEST_DB; // tiene prioridad sobre .env
const { db } = require('../dist/config/env');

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
    const app = require('../dist/app');
    connection = require('../dist/config/db');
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
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { mensaje: 'Alguno de los empleados no existe' });
    assert.deepEqual(await contar(), { actividades: 0, turnos: 0 });
});

test('si la base falla al guardar la actividad, su turno tampoco queda guardado', async () => {
    // El trigger simula un error de la base después de haber insertado el turno
    await admin.query(`
        CREATE TRIGGER fallo_simulado BEFORE INSERT ON actividades FOR EACH ROW
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo simulado'
    `);
    try {
        const res = await guardar([asignacion(1, 'A', '2026-03-02', '09:00', '10:00')]);
        assert.equal(res.status, 500);
        assert.deepEqual(await res.json(), { mensaje: 'Error al guardar las actividades y los turnos' });
        assert.deepEqual(await contar(), { actividades: 0, turnos: 0 });
    } finally {
        await admin.query('DROP TRIGGER fallo_simulado');
    }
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

test('Express sirve la página y sus scripts compilados', async () => {
    const pagina = await fetch(`${baseUrl}/`);
    assert.equal(pagina.status, 200);
    assert.match(pagina.headers.get('content-type'), /^text\/html/);

    // El nombre del script cambia en cada compilación: se toma de la propia página
    const scripts = [...(await pagina.text()).matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map(m => m[1]);
    assert.ok(scripts.length > 0, 'la página no carga ningún script');
    for (const ruta of scripts) {
        assert.match(ruta, /^\/assets\/[^/]+\.js$/);
        const res = await fetch(baseUrl + ruta);
        assert.equal(res.status, 200, ruta);
        // Con nosniff el navegador solo ejecuta módulos servidos como JavaScript
        assert.match(res.headers.get('content-type'), /javascript/, ruta);
    }
});

test('el código fuente y el del servidor no quedan publicados', async () => {
    const rutas = [
        '/src/app.ts', '/src/config/db.ts', '/dist/app.js', '/package.json',
        '/app.js', '/server.js', '/config/db.js', '/..%2fapp.js', '/..%2fconfig%2fdb.js',
        '/web/src/main.tsx', '/web/src/App.tsx', '/web/src/api.ts', '/web/index.html',
        '/src/main.tsx', '/main.tsx', '/App.tsx', '/api.ts', '/src/types/dominio.ts',
        '/vite.config.mts', '/tsconfig.json', '/web/tsconfig.json', '/.env'
    ];
    for (const ruta of rutas) {
        const res = await fetch(baseUrl + ruta);
        assert.equal(res.status, 404, ruta);
    }
});

test('la carpeta publicada no contiene fuentes ni mapas de código', () => {
    const publicados = fs.readdirSync(path.join(__dirname, '..', 'dist', 'public'), { recursive: true });
    assert.ok(publicados.includes('index.html'));
    assert.deepEqual(publicados.filter(archivo => /\.(ts|tsx|mts|cts|map)$/i.test(archivo)), []);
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

test('se rechazan los datos inválidos sin guardar nada', async () => {
    const valida = asignacion(1, 'A', '2026-03-02', '09:00', '10:00');
    const conTurno = cambios => ({ ...valida, turno: { ...valida.turno, ...cambios } });
    const casos = {
        'elemento nulo': null,
        'sin empleado': { ...valida, empleado_id: undefined },
        'empleado no numérico': { ...valida, empleado_id: '1abc' },
        'empleado cero': { ...valida, empleado_id: 0 },
        'descripción nula': { ...valida, descripcion: null },
        'descripción en blanco': { ...valida, descripcion: '   ' },
        'descripción demasiado larga': { ...valida, descripcion: 'ñ'.repeat(40000) },
        'fecha inexistente': { ...valida, fecha: '2026-02-30' },
        'fecha con otro formato': { ...valida, fecha: '01/03/2026' },
        'sin turno': { ...valida, turno: undefined },
        'fecha de turno vacía': conTurno({ fecha: '' }),
        'hora de inicio imposible': conTurno({ horario_inicio: '25:00' }),
        'hora de fin con texto': conTurno({ horario_fin: 'tarde' })
    };

    for (const [nombre, caso] of Object.entries(casos)) {
        // Una asignación válida delante comprueba que se rechaza el envío completo
        const res = await guardar([valida, caso]);
        assert.equal(res.status, 400, nombre);
        assert.match((await res.json()).mensaje, /^Asignación 2: /, nombre);
    }
    assert.deepEqual(await contar(), { actividades: 0, turnos: 0 });
});

test('se aceptan el ID como texto y los turnos que cruzan la medianoche', async () => {
    // El navegador envía el ID como texto
    const res = await guardar([asignacion('1', 'noche', '2026-03-02', '22:00', '06:00')]);
    assert.equal(res.status, 200);
});

test('un JSON mal formado responde 400 sin detalles internos', async () => {
    const res = await fetch(`${baseUrl}/guardarTareaYTurno`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '[{'
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { mensaje: 'La petición no es válida' });
});

test('el reporte rechaza un ID que no es un número', async () => {
    for (const id of ['abc', '1abc', '0', '-1']) {
        const res = await fetch(`${baseUrl}/obtenerReporte/${id}`);
        assert.equal(res.status, 400, id);
    }
});

test('por defecto el servidor solo escucha en este equipo', () => {
    const { host } = require('../dist/config/env');
    assert.equal(host, process.env.HOST || '127.0.0.1');
});
