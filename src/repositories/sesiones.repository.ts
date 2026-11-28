// SQL de la tabla sesiones
import type { RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');

export async function obtener(id: string): Promise<string | undefined> {
    const [filas] = await pool.promise().query<({ datos: string } & RowDataPacket)[]>(
        'SELECT datos FROM sesiones WHERE id = ? AND expira > ?',
        [id, Date.now()]
    );
    return filas[0]?.datos;
}

export async function guardar(id: string, datos: string, expira: number): Promise<void> {
    await pool.promise().query(
        `INSERT INTO sesiones (id, datos, expira) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE datos = VALUES(datos), expira = VALUES(expira)`,
        [id, datos, expira]
    );
}

// Solo UPDATE: una petición que termina tarde no puede revivir una sesión ya cerrada
export async function renovar(id: string, expira: number): Promise<void> {
    await pool.promise().query('UPDATE sesiones SET expira = ? WHERE id = ?', [expira, id]);
}

export async function borrar(id: string): Promise<void> {
    await pool.promise().query('DELETE FROM sesiones WHERE id = ?', [id]);
}

export async function borrarCaducadas(): Promise<void> {
    await pool.promise().query('DELETE FROM sesiones WHERE expira <= ?', [Date.now()]);
}
