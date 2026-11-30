// Ejecuta varias operaciones como una sola: se guardan todas o ninguna
import type { PoolConnection } from 'mysql2/promise';
import pool = require('../config/db');

export async function enTransaccion<T>(trabajo: (conn: PoolConnection) => Promise<T>): Promise<T> {
    const conn = await pool.promise().getConnection();
    try {
        // Tras esperar un bloqueo hay que leer lo que confirmó la otra transacción. TiDB, con su
        // aislamiento predeterminado, seguiría viendo los datos de cuando empezó la transacción.
        await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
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
