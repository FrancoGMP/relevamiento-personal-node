// Ejecuta varias operaciones como una sola: se guardan todas o ninguna
import type { PoolConnection } from 'mysql2/promise';
import pool = require('../config/db');

export async function enTransaccion<T>(trabajo: (conn: PoolConnection) => Promise<T>): Promise<T> {
    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();
        const resultado = await trabajo(conn);
        await conn.commit();
        return resultado;
    } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
    } finally {
        conn.release();
    }
}
