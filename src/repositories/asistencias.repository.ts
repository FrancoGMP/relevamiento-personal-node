// SQL de la tabla asistencias. La hora la pone siempre la base, nunca el navegador
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');
import type { Asistencia, CorreccionAsistencia, Id } from '../types/dominio';

// Pasado este tiempo, una entrada sin salida queda pendiente de que la corrija el administrador
const HORAS_ABIERTA = 16;

const ABIERTA = `empleado_id = ? AND salida IS NULL AND entrada > NOW() - INTERVAL ${HORAS_ABIERTA} HOUR`;

// Las 30 más recientes, con la marca de cuál sigue abierta
export async function listarPorEmpleado(empleadoId: Id): Promise<Asistencia[]> {
    const [filas] = await pool.promise().query<(Asistencia & RowDataPacket)[]>(`
        SELECT id, entrada, salida,
               (salida IS NULL AND entrada > NOW() - INTERVAL ${HORAS_ABIERTA} HOUR) AS abierta
        FROM asistencias WHERE empleado_id = ? ORDER BY entrada DESC, id DESC LIMIT 30
    `, [empleadoId]);
    return filas.map(fila => ({ ...fila, abierta: Boolean(fila.abierta) }));
}

export async function hayAbierta(conn: PoolConnection, empleadoId: number): Promise<boolean> {
    const [filas] = await conn.query<RowDataPacket[]>(`SELECT 1 FROM asistencias WHERE ${ABIERTA}`, [empleadoId]);
    return filas.length > 0;
}

export async function registrarEntrada(conn: PoolConnection, empleadoId: number): Promise<void> {
    await conn.query('INSERT INTO asistencias (empleado_id, entrada) VALUES (?, NOW())', [empleadoId]);
}

export async function registrarSalida(empleadoId: number): Promise<boolean> {
    const [resultado] = await pool.promise().query<ResultSetHeader>(
        `UPDATE asistencias SET salida = NOW() WHERE ${ABIERTA}`,
        [empleadoId]
    );
    return resultado.affectedRows > 0;
}

export async function buscarEmpleado(id: Id): Promise<number | undefined> {
    const [filas] = await pool.promise().query<({ empleado_id: number } & RowDataPacket)[]>(
        'SELECT empleado_id FROM asistencias WHERE id = ?',
        [id]
    );
    return filas[0]?.empleado_id;
}

// Otro registro del empleado que coincida en el tiempo con el corregido
export async function seSolapa(
    conn: PoolConnection,
    empleadoId: number,
    id: Id,
    { entrada, salida }: CorreccionAsistencia
): Promise<boolean> {
    // Una jornada reabierta y reciente llega hasta ahora, no es un solo instante
    const [filas] = await conn.query<RowDataPacket[]>(
        `SELECT 1 FROM asistencias
         WHERE empleado_id = ? AND id <> ?
           AND entrada < COALESCE(?, IF(? > NOW() - INTERVAL ${HORAS_ABIERTA} HOUR, NOW(), ?))
           AND ? < COALESCE(salida, IF(entrada > NOW() - INTERVAL ${HORAS_ABIERTA} HOUR, NOW(), entrada))`,
        [empleadoId, id, salida, entrada, entrada, entrada]
    );
    return filas.length > 0;
}

export async function hayOtraAbierta(conn: PoolConnection, empleadoId: number, id: Id): Promise<boolean> {
    const [filas] = await conn.query<RowDataPacket[]>(`SELECT 1 FROM asistencias WHERE ${ABIERTA} AND id <> ?`, [empleadoId, id]);
    return filas.length > 0;
}

export async function esFuturo(conn: PoolConnection, momento: string): Promise<boolean> {
    const [filas] = await conn.query<RowDataPacket[]>('SELECT 1 FROM DUAL WHERE ? > NOW()', [momento]);
    return filas.length > 0;
}

export async function bloquear(conn: PoolConnection, id: Id): Promise<{ entrada: string; salida: string | null } | undefined> {
    const [filas] = await conn.query<({ entrada: string; salida: string | null } & RowDataPacket)[]>(
        'SELECT entrada, salida FROM asistencias WHERE id = ? FOR UPDATE',
        [id]
    );
    return filas[0];
}

export async function corregir(conn: PoolConnection, id: Id, { entrada, salida }: CorreccionAsistencia): Promise<void> {
    await conn.query('UPDATE asistencias SET entrada = ?, salida = ? WHERE id = ?', [entrada, salida, id]);
}
