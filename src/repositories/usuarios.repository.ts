// SQL de la tabla usuarios
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');
import type { Rol } from '../types/dominio';

export interface FilaUsuario {
    id: number;
    empleado_id: number | null;
    usuario: string;
    password_hash: string;
    rol: Rol;
    activo: number;
}

const COLUMNAS = 'id, empleado_id, usuario, password_hash, rol, activo';

async function buscar(condicion: 'usuario = ?' | 'id = ?', valor: string | number): Promise<FilaUsuario | undefined> {
    const [filas] = await pool.promise().query<(FilaUsuario & RowDataPacket)[]>(
        `SELECT ${COLUMNAS} FROM usuarios WHERE ${condicion}`,
        [valor]
    );
    return filas[0];
}

export const buscarPorNombre = (usuario: string) => buscar('usuario = ?', usuario);
export const buscarPorId = (id: number) => buscar('id = ?', id);

export async function insertarAdministrador(usuario: string, hash: string): Promise<void> {
    await pool.promise().query(
        "INSERT INTO usuarios (usuario, password_hash, rol) VALUES (?, ?, 'administrador')",
        [usuario, hash]
    );
}

export async function bloquearPorEmpleado(conn: PoolConnection, empleadoId: number): Promise<FilaUsuario | undefined> {
    const [filas] = await conn.query<(FilaUsuario & RowDataPacket)[]>(
        `SELECT ${COLUMNAS} FROM usuarios WHERE empleado_id = ? FOR UPDATE`,
        [empleadoId]
    );
    return filas[0];
}

export async function insertarEmpleado(conn: PoolConnection, empleadoId: number, usuario: string, hash: string): Promise<void> {
    await conn.query(
        "INSERT INTO usuarios (empleado_id, usuario, password_hash, rol) VALUES (?, ?, ?, 'empleado')",
        [empleadoId, usuario, hash]
    );
}

export async function restablecer(conn: PoolConnection, id: number, usuario: string, hash: string): Promise<void> {
    await conn.query(
        'UPDATE usuarios SET usuario = ?, password_hash = ?, activo = TRUE WHERE id = ?',
        [usuario, hash, id]
    );
}

export async function desactivarDeEmpleado(conn: PoolConnection, empleadoId: number | string): Promise<void> {
    await conn.query("UPDATE usuarios SET activo = FALSE WHERE empleado_id = ? AND rol = 'empleado'", [empleadoId]);
}
