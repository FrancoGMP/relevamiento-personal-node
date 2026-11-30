// El script que restaura la demostración. BORRA TODO: solo contra la base local de pruebas.
// Las pruebas van en orden: primero las negativas y después la restauración.
require('./entorno-local');
process.env.MODO_DEMO = 'true'; // para la app de este proceso; el script recibe su propio valor

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { preparar, TEST_DB } = require('./ayuda');

const RAIZ = path.join(__dirname, '..');
const TABLAS = ['activaciones', 'actividades', 'asistencias', 'empleados', 'reportes', 'sesiones', 'turnos', 'usuarios'];
const EXITO = /Datos de la demostración restaurados\./;

let contexto;
let admin;
let pedir;

before(async () => {
    contexto = await preparar();
    ({ admin, pedir } = contexto);

    // Algo en cada tabla, para comprobar qué se borra
    await contexto.iniciarSesion('jefa');
    await admin.query(
        "INSERT INTO turnos (id, empleado_id, fecha, horario_inicio, horario_fin) VALUES (900, 1, '2026-03-02', '09:00', '13:00')"
    );
    await admin.query(
        "INSERT INTO actividades (empleado_id, descripcion, fecha, turno_id) VALUES (1, 'Previa', '2026-03-02', 900)"
    );
    await admin.query(
        "INSERT INTO asistencias (empleado_id, entrada, salida) VALUES (1, '2026-03-02 09:00', '2026-03-02 13:00')"
    );
    await admin.query("INSERT INTO reportes (empleado_id, periodo, horas_trabajadas) VALUES (1, '2026-03', 4)");
    await admin.query('INSERT INTO activaciones (empleado_id, codigo_hash, expira) VALUES (2, ?, 1)', ['0'.repeat(64)]);
}, { timeout: 330000 }); // puede esperar su turno por la base (hasta 300 s)

after(async () => {
    await contexto?.cerrar();
});

const filas = async (sql, valores) => (await admin.query(sql, valores))[0];

const foto = async () => {
    const datos = {};
    for (const tabla of TABLAS) datos[tabla] = await filas(`SELECT * FROM ${tabla} ORDER BY 1`);
    return datos;
};

const ejecutar = (argumentos, modo) => spawnSync(process.execPath, argumentos, {
    cwd: RAIZ,
    // MODO_DEMO siempre presente: así un .env no puede aportarlo
    env: { ...process.env, MODO_DEMO: modo, DB_NAME: TEST_DB },
    encoding: 'utf8',
    timeout: 30000
});

// Antes de borrar nada, comprueba qué base verá el proceso hijo
const restaurar = (modo = 'true') => {
    const vista = ejecutar(['-e', `const { db } = require('./dist/config/env');
        process.stdout.write(JSON.stringify([db.host, db.port, db.database, db.ssl === undefined]))`], modo);
    assert.equal(vista.status, 0, vista.stderr);
    assert.deepEqual(JSON.parse(vista.stdout), ['localhost', 3306, TEST_DB, true]);
    return ejecutar(['dist/scripts/restaurarDemo.js'], modo);
};

test('las tablas que se prueban son todas las del esquema', async () => {
    const tablas = await filas(
        'SELECT table_name AS nombre FROM information_schema.tables WHERE table_schema = ?', [TEST_DB]
    );
    assert.deepEqual(tablas.map(fila => fila.nombre).sort(), TABLAS);
});

test('sin MODO_DEMO=true el script falla y no borra ni cambia nada', async () => {
    const antes = await foto();
    for (const tabla of TABLAS) assert.ok(antes[tabla].length > 0, `sin datos previos en ${tabla}`);

    for (const modo of ['', 'false', 'TRUE', '1']) {
        const { status, stdout, stderr } = restaurar(modo);
        assert.equal(status, 1, JSON.stringify(modo));
        assert.match(stderr, /define MODO_DEMO=true/);
        assert.doesNotMatch(stdout, EXITO);
        assert.deepEqual(await foto(), antes, JSON.stringify(modo));
    }
});

// El segundo seguro: con MODO_DEMO=true, el script tampoco toca una base con datos ajenos
async function comprobarQueSeNiega(caso) {
    const antes = await foto();
    const { status, stdout, stderr } = restaurar();
    assert.equal(status, 1, caso);
    assert.match(stderr, /No se restaura nada: la base tiene datos que no son de la demostración/, caso);
    assert.doesNotMatch(stdout, EXITO, caso);
    assert.deepEqual(await foto(), antes, caso);
}

const renombrar = (de, a) => admin.query('UPDATE usuarios SET usuario = ? WHERE usuario = ?', [a, de]);

test('con cuentas que no son de la demostración se niega y no borra nada', async () => {
    await comprobarQueSeNiega('solo cuentas ajenas');

    // Basta una cuenta ajena entre las de la demostración, sea del rol que sea
    await renombrar('jefa', 'demo.admin');
    await comprobarQueSeNiega('queda una cuenta de empleado ajena');
    await renombrar('demo.admin', 'jefa');
    await renombrar('empleado.uno', 'demo.empleado');
    await comprobarQueSeNiega('queda una cuenta de administrador ajena');

    // Un nombre parecido no vale
    await renombrar('jefa', 'demo.admin2');
    await comprobarQueSeNiega('nombre parecido');
    await renombrar('demo.admin2', 'jefa');
    await renombrar('demo.empleado', 'empleado.uno');
});

test('con empleados y ninguna cuenta se niega y no borra nada', async () => {
    const cuentas = await filas('SELECT * FROM usuarios');
    await admin.query('DELETE FROM usuarios');
    try {
        await comprobarQueSeNiega('empleados sin cuentas');
    } finally {
        for (const cuenta of cuentas) await admin.query('INSERT INTO usuarios SET ?', [cuenta]);
    }
});

// A partir de aquí la base solo tiene cuentas de la demostración, con datos en todas las tablas
test('si la carga falla a la mitad, el script termina con error y se conservan los datos', async () => {
    await renombrar('jefa', 'demo.admin');
    await renombrar('empleado.uno', 'demo.empleado');
    const antes = await foto();
    for (const tabla of TABLAS) assert.ok(antes[tabla].length > 0, `sin datos previos en ${tabla}`);

    await admin.query(
        "CREATE TRIGGER falla_demo BEFORE INSERT ON asistencias FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo'"
    );
    try {
        const { status, stdout, stderr } = restaurar();
        assert.equal(status, 1);
        assert.doesNotMatch(stdout, EXITO);
        // Falló la carga, no el seguro previo: el borrado se llegó a hacer y se deshizo
        assert.doesNotMatch(stderr, /No se restaura nada/);
        assert.match(stderr, /fallo|45000|ER_SIGNAL_EXCEPTION/);
    } finally {
        await admin.query('DROP TRIGGER IF EXISTS falla_demo');
    }
    assert.deepEqual(await foto(), antes);
});

// Las reglas que deben cumplir los datos recién cargados
async function comprobarDatos() {
    const datos = await foto();
    assert.equal(datos.empleados.length, 4);
    assert.equal(datos.usuarios.length, 2);
    assert.equal(datos.turnos.length, 52);
    assert.equal(datos.actividades.length, 52);
    assert.equal(datos.asistencias.length, 28);
    for (const tabla of ['activaciones', 'reportes', 'sesiones']) assert.equal(datos[tabla].length, 0, tabla);
    assert.ok(datos.empleados.every(e => e.activo && e.dni.startsWith('DEMO')));

    // Cada consulta cuenta filas que incumplen una regla
    const incoherencias = {
        'actividad sin su turno, o de otro empleado o fecha': `
            SELECT COUNT(*) AS n FROM actividades a LEFT JOIN turnos t ON t.id = a.turno_id
            WHERE t.id IS NULL OR t.empleado_id <> a.empleado_id OR t.fecha <> a.fecha`,
        'turno compartido': `
            SELECT COUNT(*) - COUNT(DISTINCT turno_id) AS n FROM actividades`,
        'tarea de hoy o futura marcada como hecha': `
            SELECT COUNT(*) AS n FROM actividades WHERE fecha >= CURDATE() AND completada_en IS NOT NULL`,
        'tarea hecha en otro día': `
            SELECT COUNT(*) AS n FROM actividades WHERE DATE(completada_en) <> fecha`,
        'asistencia de hoy, futura, sin salida o al revés': `
            SELECT COUNT(*) AS n FROM asistencias
            WHERE entrada >= CURDATE() OR salida IS NULL OR salida <= entrada`,
        'dos asistencias el mismo día': `
            SELECT COUNT(*) - COUNT(DISTINCT empleado_id, DATE(entrada)) AS n FROM asistencias`,
        'fechas fuera de la ventana': `
            SELECT COUNT(*) AS n FROM turnos
            WHERE fecha NOT BETWEEN CURDATE() - INTERVAL 7 DAY AND CURDATE() + INTERVAL 5 DAY`
    };
    for (const [regla, sql] of Object.entries(incoherencias)) {
        assert.equal(Number((await filas(sql))[0].n), 0, regla);
    }
    return datos;
}

// Entra con las cuentas que anuncia la propia aplicación
async function entrarEnLaDemo() {
    const cuentas = await (await pedir('/demo')).json();
    const sesiones = {};
    for (const { rol, usuario, contrasena } of cuentas) {
        const res = await contexto.entrar(usuario, contrasena);
        assert.equal(res.status, 200, usuario);
        const datos = await res.json();
        assert.equal(datos.rol, rol);
        sesiones[rol] = { cookie: res.headers.getSetCookie()[0].split(';')[0], csrf: datos.csrf, datos };
    }
    return sesiones;
}

const leer = async (ruta, sesion) => {
    const res = await pedir(ruta, { sesion });
    assert.equal(res.status, 200, ruta);
    return res.json();
};

async function comprobarPantallas() {
    const { administrador, empleado } = await entrarEnLaDemo();
    const [{ desde, hasta }] = await filas(
        'SELECT CURDATE() - INTERVAL 7 DAY AS desde, CURDATE() + INTERVAL 5 DAY AS hasta'
    );
    // La conexión de las pruebas devuelve las fechas como Date, a medianoche local
    const periodo = `desde=${desde.toLocaleDateString('en-CA')}&hasta=${hasta.toLocaleDateString('en-CA')}`;

    const resumen = await leer(`/estadisticas?${periodo}`, administrador);
    assert.equal(resumen.length, 4);
    for (const fila of resumen) {
        assert.equal(fila.minutos_registrados, 7 * 490, fila.nombre);
        assert.equal(fila.minutos_asignados, 13 * 480, fila.nombre);
        assert.ok(fila.tareas_hechas > 0, `${fila.nombre}: sin tareas hechas`);
        assert.ok(fila.tareas_vencidas > 0, `${fila.nombre}: sin tareas vencidas`);
        assert.ok(fila.tareas_en_plazo >= 5, `${fila.nombre}: sin tareas en plazo`);
        assert.equal(fila.tareas_hechas + fila.tareas_vencidas + fila.tareas_en_plazo, 13, fila.nombre);
        assert.equal(fila.tareas_sin_turno, 0);
        assert.equal(fila.dias_con_registro, 7, fila.nombre);
        assert.equal(fila.jornadas_por_corregir, 0);
    }

    assert.equal((await leer('/obtenerEmpleados', administrador)).length, 4);
    for (const { id } of resumen) {
        assert.equal((await leer(`/obtenerReporte/${id}`, administrador)).length, 13);
    }

    // La cuenta de empleado es la primera persona de la lista
    const [ana] = await filas("SELECT id FROM empleados WHERE nombre = 'Ana' AND apellido = 'Ejemplo'");
    assert.equal(empleado.datos.empleado_id, ana.id);
    assert.equal((await leer(`/obtenerReporte/${ana.id}`, empleado)).length, 13);
    assert.equal((await leer('/mis/actividades', empleado)).length, 13);
    assert.equal((await leer('/mis/asistencias', empleado)).length, 7);
    assert.equal((await leer(`/mis/estadisticas?${periodo}`, empleado)).minutos_registrados, 7 * 490);

    return { administrador, empleado };
}

test('con MODO_DEMO=true sustituye los datos por otros coherentes y las cuentas permiten usarlos', async () => {
    const anteriores = (await foto()).usuarios.map(u => u.password_hash);
    const { status, stdout, stderr } = restaurar();
    assert.equal(status, 0, stderr);
    assert.match(stdout, EXITO);

    const datos = await comprobarDatos();
    assert.ok(!datos.usuarios.some(u => anteriores.includes(u.password_hash)));
    assert.ok(!datos.actividades.some(a => a.descripcion === 'Previa'));
    for (const { password_hash } of datos.usuarios) assert.ok(!password_hash.includes('demo-portfolio'));

    await comprobarPantallas();
});

test('se puede ejecutar dos veces seguidas: no duplica, cierra sesiones y deshace lo que hizo el visitante', async () => {
    assert.equal(restaurar().status, 0);
    const { administrador, empleado } = await comprobarPantallas();

    // El visitante deja datos y una jornada abierta
    const entrada = await pedir('/mis/asistencias/entrada', { sesion: empleado, metodo: 'POST' });
    assert.equal(entrada.status, 201);

    const { status, stdout, stderr } = restaurar();
    assert.equal(status, 0, stderr);
    assert.match(stdout, EXITO);
    await comprobarDatos();
    for (const sesion of [administrador, empleado]) {
        assert.equal((await pedir('/sesion', { sesion })).status, 401);
    }

    const nuevas = await comprobarPantallas();
    const otraEntrada = await pedir('/mis/asistencias/entrada', { sesion: nuevas.empleado, metodo: 'POST' });
    assert.equal(otraEntrada.status, 201);
});

test('una base vacía sí se restaura', async () => {
    // En orden por las claves foráneas
    for (const tabla of ['actividades', 'turnos', 'asistencias', 'reportes', 'activaciones', 'sesiones',
        'usuarios', 'empleados']) {
        await admin.query(`DELETE FROM ${tabla}`);
    }
    const { status, stdout, stderr } = restaurar();
    assert.equal(status, 0, stderr);
    assert.match(stdout, EXITO);
    await comprobarDatos();
    await comprobarPantallas();
});

test('lo que un visitante añade a la demostración no impide restaurarla', async () => {
    const { administrador } = await comprobarPantallas();
    const alta = await pedir('/empleados', {
        sesion: administrador,
        metodo: 'POST',
        cuerpo: {
            nombre: 'Visita', apellido: 'Demo', dni: 'VISITA1', puesto: 'Tester',
            fecha_ingreso: '2026-01-05', horario_entrada: '09:00', horario_salida: '17:00'
        }
    });
    assert.equal(alta.status, 201);

    const { status, stderr } = restaurar();
    assert.equal(status, 0, stderr);
    await comprobarDatos();
});
