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

export async function actualizar(conn: PoolConnection, id: number, turno: TurnoNuevo): Promise<void> {
    await conn.query(
        'UPDATE turnos SET fecha = ?, horario_inicio = ?, horario_fin = ? WHERE id = ?',
        [turno.fecha, turno.horario_inicio, turno.horario_fin, id]
    );
}

// Un turno puede estar compartido por datos antiguos: solo se borra si nadie más lo usa
export async function borrarSiNoSeUsa(conn: PoolConnection, id: number): Promise<void> {
    await conn.query(
        'DELETE FROM turnos WHERE id = ? AND NOT EXISTS (SELECT 1 FROM actividades WHERE turno_id = ?)',
        [id, id]
    );
}
