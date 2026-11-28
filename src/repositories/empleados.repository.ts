// SQL de la tabla empleados
import type { RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');
import type { Empleado } from '../types/dominio';

export async function listar(): Promise<Empleado[]> {
    const [filas] = await pool.promise().query<(Empleado & RowDataPacket)[]>(
        'SELECT id, nombre, apellido, puesto FROM empleados'
    );
    return filas;
}
