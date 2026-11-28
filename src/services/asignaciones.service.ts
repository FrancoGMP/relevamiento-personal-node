// Regla de negocio: cada actividad se guarda con su turno; se guarda todo o nada
import pool = require('../config/db');
import * as turnosRepository from '../repositories/turnos.repository';
import * as actividadesRepository from '../repositories/actividades.repository';
import type { AsignacionNueva } from '../types/dominio';

export async function guardar(tareas: AsignacionNueva[]): Promise<void> {
    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();

        for (const tarea of tareas) {
            const turnoId = await turnosRepository.insertar(conn, tarea.empleado_id, tarea.turno);
            await actividadesRepository.insertar(conn, tarea, turnoId);
        }

        await conn.commit();
    } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
    } finally {
        conn.release();
    }
}
