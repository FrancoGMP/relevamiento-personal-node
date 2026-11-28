// SQL de la tabla actividades
const pool = require('../config/db');

// Recibe la conexión para poder formar parte de una transacción
async function insertar(conn, { empleado_id, descripcion, fecha }, turnoId) {
    await conn.query(
        'INSERT INTO actividades (empleado_id, descripcion, fecha, turno_id) VALUES (?, ?, ?, ?)',
        [empleado_id, descripcion, fecha, turnoId]
    );
}

async function listarPorEmpleado(empleadoId) {
    const [filas] = await pool.promise().query(`
        SELECT a.descripcion, a.fecha, t.fecha AS fecha_turno, t.horario_inicio, t.horario_fin
        FROM actividades a
        LEFT JOIN turnos t ON t.id = a.turno_id
        WHERE a.empleado_id = ?
        ORDER BY a.id
    `, [empleadoId]);
    return filas;
}

module.exports = { insertar, listarPorEmpleado };
