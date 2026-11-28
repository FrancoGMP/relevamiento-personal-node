// Comprueba el formato de los datos que llegan, antes de tocar la base
import type { Id } from '../types/dominio';

const MAX_BYTES_DESCRIPCION = 65535; // Capacidad de una columna TEXT

// Acepta números o texto numérico, porque el navegador envía el ID como texto
export function esId(valor: unknown): valor is Id {
    const esNumerico = typeof valor === 'number' || (typeof valor === 'string' && /^\d+$/.test(valor));
    return esNumerico && Number.isSafeInteger(Number(valor)) && Number(valor) > 0;
}

// 'AAAA-MM-DD' de un día que exista en el calendario
export function esFecha(valor: unknown): boolean {
    if (typeof valor !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(valor)) return false;
    const fecha = new Date(`${valor}T00:00:00Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

// 'HH:MM' o 'HH:MM:SS'
export function esHora(valor: unknown): boolean {
    return typeof valor === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(valor);
}

// Devuelve el primer problema encontrado, o null si la asignación es válida.
// No se exige que el fin sea posterior al inicio: hay turnos que cruzan la medianoche.
export function validarAsignacion(asignacion: unknown): string | null {
    const { empleado_id, descripcion, fecha, turno } = (asignacion || {}) as Record<string, unknown>;

    if (!esId(empleado_id)) return 'el empleado no es válido';
    if (typeof descripcion !== 'string' || !descripcion.trim()) return 'falta la descripción';
    if (Buffer.byteLength(descripcion) > MAX_BYTES_DESCRIPCION) return 'la descripción es demasiado larga';
    if (!esFecha(fecha)) return 'la fecha no es válida';
    if (!turno) return 'falta el turno';

    const datosTurno = turno as Record<string, unknown>;
    if (!esFecha(datosTurno.fecha)) return 'la fecha del turno no es válida';
    if (!esHora(datosTurno.horario_inicio)) return 'la hora de inicio no es válida';
    if (!esHora(datosTurno.horario_fin)) return 'la hora de fin no es válida';
    return null;
}
