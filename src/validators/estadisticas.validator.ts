// Comprueba el periodo y el empleado que se piden en el resumen
import { esFecha, esId } from './asignaciones.validator';
import type { FiltroEstadisticas } from '../types/dominio';

const MAX_DIAS = 366;

export function leerFiltro(consulta: Record<string, unknown>): { datos: FiltroEstadisticas } | { problema: string } {
    const { desde, hasta, empleado_id } = consulta;
    if (!esFecha(desde)) return { problema: 'La fecha inicial no es válida' };
    if (!esFecha(hasta)) return { problema: 'La fecha final no es válida' };

    const dias = (Date.parse(hasta as string) - Date.parse(desde as string)) / 86_400_000 + 1;
    if (dias < 1) return { problema: 'La fecha final no puede ser anterior a la inicial' };
    if (dias > MAX_DIAS) return { problema: 'El periodo no puede superar un año' };

    if (empleado_id !== undefined && !esId(empleado_id)) return { problema: 'El empleado no es válido' };

    return {
        datos: {
            desde: desde as string,
            hasta: hasta as string,
            empleadoId: empleado_id === undefined ? null : Number(empleado_id)
        }
    };
}
