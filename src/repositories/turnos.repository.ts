// SQL de la tabla turnos
import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import type { Id, TurnoNuevo } from '../types/dominio';

// Recibe la conexión para poder formar parte de una transacción
export async function insertar(conn: PoolConnection, empleadoId: Id, turno: TurnoNuevo): Promise<number> {
    const [resultado] = await conn.query<ResultSetHeader>(
        'INSERT INTO turnos (empleado_id, fecha, horario_inicio, horario_fin) VALUES (?, ?, ?, ?)',
        [empleadoId, turno.fecha, turno.horario_inicio, turno.horario_fin]
    );
    return resultado.insertId;
}
