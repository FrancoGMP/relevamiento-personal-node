// Comprueba las correcciones de actividades y asistencias
import { esFecha, esHora } from './asignaciones.validator';
import type { CambioActividad, CorreccionAsistencia } from '../types/dominio';

const MAX_BYTES_DESCRIPCION = 65535; // Capacidad de una columna TEXT
const MAX_JORNADA = 24 * 60 * 60 * 1000;

export function leerCambioActividad(cuerpo: unknown): { datos: CambioActividad } | { problema: string } {
    const { descripcion, turno } = (cuerpo || {}) as Record<string, unknown>;
    if (typeof descripcion !== 'string' || !descripcion.trim()) return { problema: 'Falta la descripción' };
    if (Buffer.byteLength(descripcion) > MAX_BYTES_DESCRIPCION) return { problema: 'La descripción es demasiado larga' };

    const { fecha, horario_inicio, horario_fin } = (turno || {}) as Record<string, unknown>;
    if (!esFecha(fecha)) return { problema: 'La fecha del turno no es válida' };
    if (!esHora(horario_inicio)) return { problema: 'La hora de inicio no es válida' };
    if (!esHora(horario_fin)) return { problema: 'La hora de fin no es válida' };

    return {
        datos: {
            descripcion,
            turno: {
                fecha: fecha as string,
                horario_inicio: horario_inicio as string,
                horario_fin: horario_fin as string
            }
        }
    };
}

// 'AAAA-MM-DD HH:MM' (o con T, como lo envía el navegador). Devuelve null si no es válido
function leerMomento(valor: unknown): string | null {
    if (typeof valor !== 'string') return null;
    const [fecha, hora, ...resto] = valor.split(/[T ]/);
    if (resto.length || !esFecha(fecha) || !esHora(hora)) return null;
    return `${fecha} ${hora!.length === 5 ? `${hora}:00` : hora}`;
}

// Se comparan como UTC solo para medir la duración, sin cambios de horario
const instante = (momento: string) => Date.parse(`${momento.replace(' ', 'T')}Z`);

// Lo que veía quien corrige. Solo se compara con lo guardado, así que no se le exigen reglas
export function sonValoresAnteriores(valor: unknown): valor is CorreccionAsistencia {
    const { entrada, salida } = (valor || {}) as Record<string, unknown>;
    return typeof entrada === 'string' && (salida === null || typeof salida === 'string');
}

export function leerCorreccion(cuerpo: unknown): { datos: CorreccionAsistencia } | { problema: string } {
    const entrada = (cuerpo || {}) as Record<string, unknown>;
    const inicio = leerMomento(entrada.entrada);
    if (!inicio) return { problema: 'La entrada no es válida' };
    if (entrada.salida === null) return { datos: { entrada: inicio, salida: null } };

    const fin = leerMomento(entrada.salida);
    if (!fin) return { problema: 'La salida no es válida' };
    const duracion = instante(fin) - instante(inicio);
    if (duracion <= 0) return { problema: 'La salida debe ser posterior a la entrada' };
    if (duracion > MAX_JORNADA) return { problema: 'La jornada no puede superar las 24 horas' };
    return { datos: { entrada: inicio, salida: fin } };
}
