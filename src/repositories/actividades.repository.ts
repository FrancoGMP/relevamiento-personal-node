// SQL de la tabla actividades
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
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
        SELECT a.id, a.descripcion, a.fecha, t.fecha AS fecha_turno, t.horario_inicio, t.horario_fin,
               a.completada_en, COALESCE(DATE(a.completada_en) = CURDATE(), 0) AS puede_deshacer
        FROM actividades a
        LEFT JOIN turnos t ON t.id = a.turno_id
        WHERE a.empleado_id = ?
        ORDER BY a.id
    `, [empleadoId]);
    return filas.map(fila => ({ ...fila, puede_deshacer: Boolean(fila.puede_deshacer) }));
}

export interface ActividadBloqueada {
    id: number;
    empleado_id: number;
    turno_id: number | null;
}

export async function buscarEmpleado(id: Id): Promise<number | undefined> {
    const [filas] = await pool.promise().query<({ empleado_id: number } & RowDataPacket)[]>(
        'SELECT empleado_id FROM actividades WHERE id = ?',
        [id]
    );
    return filas[0]?.empleado_id;
}

export async function contarConTurno(conn: PoolConnection, turnoId: number): Promise<number> {
    const [filas] = await conn.query<RowDataPacket[]>('SELECT id FROM actividades WHERE turno_id = ? FOR UPDATE', [turnoId]);
    return filas.length;
}

export async function bloquear(conn: PoolConnection, id: Id): Promise<ActividadBloqueada | undefined> {
    const [filas] = await conn.query<(ActividadBloqueada & RowDataPacket)[]>(
        'SELECT id, empleado_id, turno_id FROM actividades WHERE id = ? FOR UPDATE',
        [id]
    );
    return filas[0];
}

export async function actualizar(conn: PoolConnection, id: Id, descripcion: string, turnoId: number): Promise<void> {
    await conn.query('UPDATE actividades SET descripcion = ?, turno_id = ? WHERE id = ?', [descripcion, turnoId, id]);
}

export async function borrar(conn: PoolConnection, id: Id): Promise<void> {
    await conn.query('DELETE FROM actividades WHERE id = ?', [id]);
}

export async function existeDeEmpleado(id: Id, empleadoId: number): Promise<boolean> {
    const [filas] = await pool.promise().query<RowDataPacket[]>(
        'SELECT 1 FROM actividades WHERE id = ? AND empleado_id = ?',
        [id, empleadoId]
    );
    return filas.length > 0;
}

export async function reabrir(conn: PoolConnection, id: Id): Promise<void> {
    await conn.query('UPDATE actividades SET completada_en = NULL WHERE id = ?', [id]);
}

// El empleado va en la condición: nadie puede marcar tareas ajenas. Repetir no cambia la hora
export async function marcarHecha(id: Id, empleadoId: number): Promise<boolean> {
    const [resultado] = await pool.promise().query<ResultSetHeader>(
        'UPDATE actividades SET completada_en = COALESCE(completada_en, NOW()) WHERE id = ? AND empleado_id = ?',
        [id, empleadoId]
    );
    return resultado.affectedRows > 0;
}

// Solo se puede deshacer el mismo día
export async function marcarPendiente(id: Id, empleadoId: number): Promise<boolean> {
    const [resultado] = await pool.promise().query<ResultSetHeader>(
        `UPDATE actividades SET completada_en = NULL
         WHERE id = ? AND empleado_id = ? AND (completada_en IS NULL OR DATE(completada_en) = CURDATE())`,
        [id, empleadoId]
    );
    return resultado.affectedRows > 0;
}
