// Regla de negocio: cada actividad se guarda con su turno; se guarda todo o nada
const pool = require('../config/db');
const turnosRepository = require('../repositories/turnos.repository');
const actividadesRepository = require('../repositories/actividades.repository');

async function guardar(tareas) {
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

module.exports = { guardar };
