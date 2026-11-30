// SQL de la tabla empleados
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');
import type { DatosEmpleado, Empleado, FichaEmpleado, Id } from '../types/dominio';

export interface EstadoEmpleado {
    id: number;
    activo: number;
}

// Solo los que siguen en la empresa, y sin datos personales
export async function listar(): Promise<Empleado[]> {
    const [filas] = await pool.promise().query<(Empleado & RowDataPacket)[]>(
        'SELECT id, nombre, apellido, puesto FROM empleados WHERE activo = TRUE'
    );
    return filas;
}

export async function listarFichas(): Promise<FichaEmpleado[]> {
    const [filas] = await pool.promise().query<(FichaEmpleado & RowDataPacket)[]>(`
        SELECT e.id, e.nombre, e.apellido, e.dni, e.puesto, e.fecha_ingreso,
               e.horario_entrada, e.horario_salida, e.activo, u.usuario
        FROM empleados e
        LEFT JOIN usuarios u ON u.empleado_id = e.id AND u.rol = 'empleado' AND u.activo = TRUE
        ORDER BY e.apellido, e.nombre, e.id
    `);
    return filas.map(fila => ({ ...fila, activo: Boolean(fila.activo) }));
}

const valores = (d: DatosEmpleado) =>
    [d.nombre, d.apellido, d.dni, d.puesto, d.fecha_ingreso, d.horario_entrada, d.horario_salida];

export async function insertar(conn: PoolConnection, datos: DatosEmpleado): Promise<number> {
    const [resultado] = await conn.query<ResultSetHeader>(
        `INSERT INTO empleados (nombre, apellido, dni, puesto, fecha_ingreso, horario_entrada, horario_salida, estado)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'trabajando')`,
        valores(datos)
    );
    return resultado.insertId;
}

// Devuelve false si el empleado no existe
export async function actualizar(id: Id, datos: DatosEmpleado): Promise<boolean> {
    const [resultado] = await pool.promise().query<ResultSetHeader>(
        `UPDATE empleados SET nombre = ?, apellido = ?, dni = ?, puesto = ?, fecha_ingreso = ?,
             horario_entrada = ?, horario_salida = ? WHERE id = ?`,
        [...valores(datos), id]
    );
    return resultado.affectedRows > 0;
}

// Bloquea la fila hasta el final de la transacción
export async function bloquear(conn: PoolConnection, id: Id): Promise<EstadoEmpleado | undefined> {
    const [filas] = await conn.query<(EstadoEmpleado & RowDataPacket)[]>(
        'SELECT id, activo FROM empleados WHERE id = ? FOR UPDATE',
        [id]
    );
    return filas[0];
}

// Bloquea las filas: nadie puede darlos de baja mientras se les asigna.
// TiDB no admite el bloqueo compartido (LOCK IN SHARE MODE).
export async function bloquearParaAsignar(conn: PoolConnection, ids: number[]): Promise<EstadoEmpleado[]> {
    const [filas] = await conn.query<(EstadoEmpleado & RowDataPacket)[]>(
        'SELECT id, activo FROM empleados WHERE id IN (?) ORDER BY id FOR UPDATE',
        [ids]
    );
    return filas;
}

export async function cambiarActivo(conn: PoolConnection, id: Id, activo: boolean): Promise<void> {
    await conn.query(
        'UPDATE empleados SET activo = ?, estado = ? WHERE id = ?',
        [activo, activo ? 'trabajando' : 'no', id]
    );
}
