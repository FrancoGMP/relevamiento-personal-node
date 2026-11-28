// SQL de la tabla actividades
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');
import type { AsignacionNueva, FilaReporte, Id } from '../types/dominio';

// Recibe la conexión para poder formar parte de una transacción
export async function insertar(
    conn: PoolConnection,
    { empleado_id, descripcion, fecha }: AsignacionNueva,
    turnoId: number
): Promise<void> {
    await conn.query(
        'INSERT INTO actividades (empleado_id, descripcion, fecha, turno_id) VALUES (?, ?, ?, ?)',
        [empleado_id, descripcion, fecha, turnoId]
    );
}

export async function listarPorEmpleado(empleadoId: Id): Promise<FilaReporte[]> {
    const [filas] = await pool.promise().query<(FilaReporte & RowDataPacket)[]>(`
        SELECT a.descripcion, a.fecha, t.fecha AS fecha_turno, t.horario_inicio, t.horario_fin
        FROM actividades a
        LEFT JOIN turnos t ON t.id = a.turno_id
        WHERE a.empleado_id = ?
        ORDER BY a.id
    `, [empleadoId]);
    return filas;
}
