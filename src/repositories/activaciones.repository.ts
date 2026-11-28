// SQL de la tabla activaciones
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');
import type { Id } from '../types/dominio';

interface Activacion {
    empleado_id: number;
    codigo_hash: string;
    expira: number;
}

export async function buscarEmpleado(huella: string): Promise<number | undefined> {
    const [filas] = await pool.promise().query<(Activacion & RowDataPacket)[]>(
        'SELECT empleado_id FROM activaciones WHERE codigo_hash = ?',
        [huella]
    );
    return filas[0]?.empleado_id;
}

export async function bloquear(conn: PoolConnection, empleadoId: Id): Promise<Activacion | undefined> {
    const [filas] = await conn.query<(Activacion & RowDataPacket)[]>(
        'SELECT empleado_id, codigo_hash, expira FROM activaciones WHERE empleado_id = ? FOR UPDATE',
        [empleadoId]
    );
    return filas[0];
}

export async function borrar(conn: PoolConnection, empleadoId: Id): Promise<void> {
    await conn.query('DELETE FROM activaciones WHERE empleado_id = ?', [empleadoId]);
}

// Un empleado solo tiene un código vigente: el nuevo anula el anterior
export async function reemplazar(conn: PoolConnection, empleadoId: Id, huella: string, expira: number): Promise<void> {
    // En una sola sentencia: borrar una fila inexistente bloquea huecos del índice y causa interbloqueos
    await conn.query(
        `INSERT INTO activaciones (empleado_id, codigo_hash, expira) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE codigo_hash = VALUES(codigo_hash), expira = VALUES(expira)`,
        [empleadoId, huella, expira]
    );
}
