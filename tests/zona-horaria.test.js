// Pruebas de DB_TIME_ZONE sobre el pool real. Necesitan MySQL/MariaDB encendido.
// La configuración se lee al importar: por eso van en archivo propio.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');

process.env.DB_TIME_ZONE = '-03:00';
process.env.DOMINIOS_PUBLICOS = '';

const { preparar, TEST_DB } = require('./ayuda');

// La zona de la sesión se comprueba además de la diferencia: si el servidor ya está en -03:00,
// la diferencia sola saldría bien aunque no se fijara nada
const CONSULTA = `
    SELECT @@session.time_zone AS zona,
           TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS diferencia,
           CURDATE() = DATE(UTC_TIMESTAMP() - INTERVAL 3 HOUR) AS fecha_correcta
`;
const TRES_HORAS_DETRAS = { zona: '-03:00', diferencia: -3 * 60 * 60, fecha_correcta: 1 };

let contexto;
let pool;
let enTransaccion;
const nuevas = new Set(); // Conexiones abiertas y todavía sin usar por la prueba

before(async () => {
    contexto = await preparar();
    pool = require('../dist/config/db');
    ({ enTransaccion } = require('../dist/services/transaccion'));
    pool.on('connection', conexion => nuevas.add(conexion.threadId));
});

after(async () => {
    await contexto?.cerrar();
});

const leer = async conn => {
    const [[fila]] = await conn.query(CONSULTA);
    return { zona: fila.zona, diferencia: Number(fila.diferencia), fecha_correcta: Number(fila.fecha_correcta) };
};

// Retira las conexiones ya abiertas: la siguiente que se pida será nueva
async function vaciarPool() {
    nuevas.clear();
    // Se retiran de una en una (retenerlas agotaría el pool) hasta que tenga que abrir una
    let esNueva = false;
    while (!esNueva) {
        const conn = await pool.promise().getConnection();
        esNueva = nuevas.has(conn.threadId);
        conn.destroy();
    }
    nuevas.clear();
}

test('la primera consulta de cada conexión nueva ya va 3 horas detrás de UTC', async () => {
    await vaciarPool();
    for (let i = 0; i < 3; i++) {
        const conn = await pool.promise().getConnection();
        try {
            assert.ok(nuevas.has(conn.threadId), 'la conexión no es nueva');
            assert.deepEqual(await leer(conn), TRES_HORAS_DETRAS);
        } finally {
            conn.destroy();
        }
    }
});

test('con varias conexiones abiertas a la vez, todas usan la zona', async () => {
    await vaciarPool();
    const resultados = await Promise.all(Array.from({ length: 15 }, () => leer(pool.promise())));
    for (const resultado of resultados) assert.deepEqual(resultado, TRES_HORAS_DETRAS);
});

test('dentro de una transacción, en una conexión nueva y en una reutilizada', async () => {
    await vaciarPool();
    for (const caso of ['nueva', 'reutilizada']) {
        assert.deepEqual(await enTransaccion(leer), TRES_HORAS_DETRAS, caso);
    }
});

test('la zona se mantiene después de deshacer una transacción', async () => {
    await assert.rejects(enTransaccion(async () => { throw new Error('fallo provocado'); }), /fallo provocado/);
    assert.deepEqual(await leer(pool.promise()), TRES_HORAS_DETRAS);
});

// Ejecuta una consulta con el pool en otro proceso y cuenta cómo termina
const consultarCon = zona => new Promise((resolve, reject) => {
    const codigo = `
        const pool = require('./dist/config/db');
        const fin = resultado => {
            process.stdout.write(JSON.stringify(resultado), () => process.exit(0));
        };
        setTimeout(() => fin({ estado: 'colgada' }), 5000);
        pool.promise().query('SELECT @@session.time_zone AS zona, @@global.time_zone AS del_servidor')
            .then(([[fila]]) => fin({ estado: 'resuelta', ...fila }))
            .catch(() => fin({ estado: 'rechazada' }));
    `;
    const proceso = spawn(process.execPath, ['-e', codigo], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, DB_NAME: TEST_DB, DB_TIME_ZONE: zona }
    });
    let salida = '';
    let errores = '';
    const limite = setTimeout(() => proceso.kill(), 10000);
    proceso.stdout.on('data', trozo => { salida += trozo; });
    proceso.stderr.on('data', trozo => { errores += trozo; });
    proceso.on('error', reject);
    proceso.on('close', codigoSalida => {
        clearTimeout(limite);
        resolve({ ...(salida ? JSON.parse(salida) : { estado: 'sin respuesta' }), codigoSalida, errores });
    });
});

test('sin DB_TIME_ZONE se conserva la zona del servidor de base de datos', async () => {
    const resultado = await consultarCon('');
    assert.equal(resultado.estado, 'resuelta', resultado.errores);
    assert.equal(resultado.zona, resultado.del_servidor);
});

test('con una DB_TIME_ZONE no válida la consulta falla: ni se ejecuta ni se queda colgada', async () => {
    const resultado = await consultarCon('zona/inexistente');
    assert.match(resultado.errores, /No se pudo fijar la zona horaria/);
    assert.equal(resultado.estado, 'rechazada', `la consulta quedó: ${resultado.estado}`);
});
