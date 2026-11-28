// Regla de negocio: cada actividad se guarda con su turno; se guarda todo o nada
import { enTransaccion } from './transaccion';
import * as turnosRepository from '../repositories/turnos.repository';
import * as actividadesRepository from '../repositories/actividades.repository';
import * as empleadosRepository from '../repositories/empleados.repository';
import { ErrorDeNegocio } from '../utils/errores';
import type { AsignacionNueva } from '../types/dominio';

export async function guardar(tareas: AsignacionNueva[]): Promise<void> {
    await enTransaccion(async conn => {
        const ids = [...new Set(tareas.map(tarea => Number(tarea.empleado_id)))];
        const empleados = await empleadosRepository.bloquearParaAsignar(conn, ids);
        if (empleados.length < ids.length) throw new ErrorDeNegocio('Alguno de los empleados no existe');
        if (empleados.some(empleado => !empleado.activo)) {
            throw new ErrorDeNegocio('Alguno de los empleados está de baja');
        }

        for (const tarea of tareas) {
            const turnoId = await turnosRepository.insertar(conn, tarea.empleado_id, tarea.turno);
            await actividadesRepository.insertar(conn, tarea, turnoId);
        }
    });
}
