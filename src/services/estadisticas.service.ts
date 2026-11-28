// Reúne en una fila por empleado las cifras del resumen
import * as repositorio from '../repositories/estadisticas.repository';
import { ErrorDeNegocio } from '../utils/errores';
import type { FiltroEstadisticas, ResumenEmpleado } from '../types/dominio';

const porEmpleado = <T extends { empleado_id: number }>(filas: T[]) =>
    new Map(filas.map(fila => [fila.empleado_id, fila]));

const minutos = (segundos: number | string | undefined) => Math.round(Number(segundos ?? 0) / 60);

export async function resumir(filtro: FiltroEstadisticas): Promise<ResumenEmpleado[]> {
    const [empleados, asignadas, jornadas, tareas, dias, fuera] = await Promise.all([
        repositorio.empleados(filtro.empleadoId),
        repositorio.horasAsignadas(filtro),
        repositorio.jornadas(filtro),
        repositorio.tareas(filtro),
        repositorio.diasConTurno(filtro),
        repositorio.tareasFuera(filtro)
    ]);
    if (filtro.empleadoId !== null && !empleados.length) {
        throw new ErrorDeNegocio('El empleado no existe', 404);
    }

    const turnos = porEmpleado(asignadas);
    const registros = porEmpleado(jornadas);
    const actividades = porEmpleado(tareas);
    const asistencia = porEmpleado(dias);
    const excluidas = porEmpleado(fuera);

    return empleados
        // Las bajas solo aparecen si tienen algo en el periodo o se piden expresamente
        .filter(({ id, activo }) => activo || filtro.empleadoId !== null
            || turnos.has(id) || registros.has(id) || actividades.has(id))
        .map(({ id, nombre, apellido, activo }) => ({
            id,
            nombre,
            apellido,
            activo: Boolean(activo),
            minutos_registrados: minutos(registros.get(id)?.segundos),
            minutos_asignados: minutos(turnos.get(id)?.segundos),
            tareas_hechas: Number(actividades.get(id)?.hechas ?? 0),
            tareas_vencidas: Number(actividades.get(id)?.vencidas ?? 0),
            tareas_en_plazo: Number(actividades.get(id)?.en_plazo ?? 0),
            tareas_sin_turno: Number(actividades.get(id)?.sin_turno ?? 0),
            tareas_anteriores: Number(excluidas.get(id)?.anteriores ?? 0),
            tareas_posteriores: Number(excluidas.get(id)?.posteriores ?? 0),
            dias_con_registro: Number(asistencia.get(id)?.con_registro ?? 0),
            dias_sin_registro: Number(asistencia.get(id)?.sin_registro ?? 0),
            jornadas_por_corregir: Number(registros.get(id)?.por_corregir ?? 0)
        }));
}
