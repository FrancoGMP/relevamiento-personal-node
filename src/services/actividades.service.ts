// Corrección y borrado de actividades, y marca de tarea hecha
import { enTransaccion } from './transaccion';
import * as actividadesRepository from '../repositories/actividades.repository';
import * as turnosRepository from '../repositories/turnos.repository';
import * as empleadosRepository from '../repositories/empleados.repository';
import type { PoolConnection } from 'mysql2/promise';
import { ErrorDeNegocio } from '../utils/errores';
import type { CambioActividad, Id } from '../types/dominio';

const NO_EXISTE = () => new ErrorDeNegocio('La actividad no existe', 404);

// Mismo orden de bloqueo que el resto: primero el empleado y después su actividad
async function conActividad<T>(
    id: Id,
    trabajo: (conn: PoolConnection, actividad: actividadesRepository.ActividadBloqueada) => Promise<T>
): Promise<T> {
    const empleadoId = await actividadesRepository.buscarEmpleado(id);
    if (empleadoId === undefined) throw NO_EXISTE();
    return enTransaccion(async conn => {
        await empleadosRepository.bloquear(conn, empleadoId);
        const actividad = await actividadesRepository.bloquear(conn, id);
        if (!actividad) throw NO_EXISTE();
        return trabajo(conn, actividad);
    });
}

export function editar(id: Id, { descripcion, turno }: CambioActividad): Promise<void> {
    return conActividad(id, async (conn, actividad) => {
        // Sin turno (datos antiguos) o con uno compartido: se crea uno propio para no cambiar otras
        let turnoId = actividad.turno_id;
        if (turnoId === null || await actividadesRepository.contarConTurno(conn, turnoId) > 1) {
            turnoId = await turnosRepository.insertar(conn, actividad.empleado_id, turno);
        } else {
            await turnosRepository.actualizar(conn, turnoId, turno);
        }
        await actividadesRepository.actualizar(conn, id, descripcion, turnoId);
    });
}

export function borrar(id: Id): Promise<void> {
    return conActividad(id, async (conn, actividad) => {
        await actividadesRepository.borrar(conn, id);
        if (actividad.turno_id !== null) await turnosRepository.borrarSiNoSeUsa(conn, actividad.turno_id);
    });
}

export function reabrir(id: Id): Promise<void> {
    return conActividad(id, conn => actividadesRepository.reabrir(conn, id));
}

export async function marcar(id: Id, empleadoId: number, hecha: boolean): Promise<void> {
    const cambiada = hecha
        ? await actividadesRepository.marcarHecha(id, empleadoId)
        : await actividadesRepository.marcarPendiente(id, empleadoId);
    if (cambiada) return;
    // Una actividad ajena se responde igual que una que no existe
    if (!await actividadesRepository.existeDeEmpleado(id, empleadoId)) throw NO_EXISTE();
    throw new ErrorDeNegocio('Solo puedes deshacerlo el mismo día. Pide al administrador que lo corrija.');
}
