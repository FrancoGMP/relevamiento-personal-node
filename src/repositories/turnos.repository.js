// SQL de la tabla turnos
// Recibe la conexión para poder formar parte de una transacción
async function insertar(conn, empleadoId, turno) {
    const [resultado] = await conn.query(
        'INSERT INTO turnos (empleado_id, fecha, horario_inicio, horario_fin) VALUES (?, ?, ?, ?)',
        [empleadoId, turno.fecha, turno.horario_inicio, turno.horario_fin]
    );
    return resultado.insertId;
}

module.exports = { insertar };
