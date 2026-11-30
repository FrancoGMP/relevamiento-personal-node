// SQL de la demostración: topes, vaciado y carga de datos
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');

// En este orden por las claves foráneas
const TABLAS = ['actividades', 'turnos', 'asistencias', 'reportes', 'activaciones', 'sesiones', 'usuarios', 'empleados'];

// Bloqueo con nombre, sin esperar. Devuelve cómo soltarlo, o null si ya lo tiene otra petición
export async function reservar(tabla: 'actividades' | 'empleados'): Promise<(() => Promise<void>) | null> {
    const conn = await pool.promise().getConnection();
    const nombre = `demo_tope_${tabla}`;
    try {
        const [filas] = await conn.query<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS reservado', [nombre]);
        if (Number(filas[0]!.reservado) !== 1) {
            conn.release();
            return null;
        }
    } catch (err) {
        conn.destroy();
        throw err;
    }
    return async () => {
        try {
            await conn.query('SELECT RELEASE_LOCK(?)', [nombre]);
            conn.release();
        } catch (err) {
            conn.destroy(); // Al cerrar la conexión, la base suelta el bloqueo
            throw err;
        }
    };
}

export async function contar(tabla: 'actividades' | 'empleados'): Promise<number> {
    const [filas] = await pool.promise().query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM ${tabla}`);
    return Number(filas[0]!.total);
}

export async function nombresDeCuentas(conn: PoolConnection): Promise<string[]> {
    const [filas] = await conn.query<RowDataPacket[]>('SELECT usuario FROM usuarios');
    return filas.map(fila => String(fila.usuario));
}

export async function hayEmpleados(conn: PoolConnection): Promise<boolean> {
    const [filas] = await conn.query<RowDataPacket[]>('SELECT 1 FROM empleados LIMIT 1');
    return filas.length > 0;
}

export async function vaciar(conn: PoolConnection): Promise<void> {
    for (const tabla of TABLAS) {
        await conn.query(`DELETE FROM ${tabla}`);
    }
}

export async function insertarEmpleado(conn: PoolConnection, nombre: string, apellido: string, dni: string,
    puesto: string): Promise<number> {
    const [resultado] = await conn.query<ResultSetHeader>(
        `INSERT INTO empleados (nombre, apellido, dni, puesto, fecha_ingreso, estado, horario_entrada, horario_salida)
         VALUES (?, ?, ?, ?, CURDATE() - INTERVAL 400 DAY, 'trabajando', '09:00', '17:00')`,
        [nombre, apellido, dni, puesto]
    );
    return resultado.insertId;
}

export async function insertarCuenta(conn: PoolConnection, usuario: string, hash: string, rol: string,
    empleadoId: number | null): Promise<void> {
    await conn.query(
        'INSERT INTO usuarios (usuario, password_hash, rol, empleado_id) VALUES (?, ?, ?, ?)',
        [usuario, hash, rol, empleadoId]
    );
}

// dia: días respecto de hoy (negativo, pasado)
export async function insertarTarea(conn: PoolConnection, empleadoId: number, descripcion: string, dia: number,
    hecha: boolean): Promise<void> {
    const [turno] = await conn.query<ResultSetHeader>(
        `INSERT INTO turnos (empleado_id, fecha, horario_inicio, horario_fin)
         VALUES (?, CURDATE() + INTERVAL ? DAY, '09:00', '17:00')`,
        [empleadoId, dia]
    );
    await conn.query(
        `INSERT INTO actividades (empleado_id, descripcion, fecha, turno_id, completada_en)
         VALUES (?, ?, CURDATE() + INTERVAL ? DAY, ?, IF(?, TIMESTAMP(CURDATE() + INTERVAL ? DAY, '16:30'), NULL))`,
        [empleadoId, descripcion, dia, turno.insertId, hecha, dia]
    );
}

export async function insertarAsistencia(conn: PoolConnection, empleadoId: number, dia: number, entrada: string,
    salida: string): Promise<void> {
    await conn.query(
        `INSERT INTO asistencias (empleado_id, entrada, salida)
         VALUES (?, TIMESTAMP(CURDATE() + INTERVAL ? DAY, ?), TIMESTAMP(CURDATE() + INTERVAL ? DAY, ?))`,
        [empleadoId, dia, entrada, dia, salida]
    );
}
