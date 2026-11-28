// Comprueba el formato de los datos que llegan, antes de tocar la base
const MAX_BYTES_DESCRIPCION = 65535; // Capacidad de una columna TEXT

// Acepta números o texto numérico, porque el navegador envía el ID como texto
function esId(valor) {
    const esNumerico = typeof valor === 'number' || (typeof valor === 'string' && /^\d+$/.test(valor));
    return esNumerico && Number.isSafeInteger(Number(valor)) && Number(valor) > 0;
}

// 'AAAA-MM-DD' de un día que exista en el calendario
function esFecha(valor) {
    if (typeof valor !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(valor)) return false;
    const fecha = new Date(`${valor}T00:00:00Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

// 'HH:MM' o 'HH:MM:SS'
function esHora(valor) {
    return typeof valor === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(valor);
}

// Devuelve el primer problema encontrado, o null si la asignación es válida.
// No se exige que el fin sea posterior al inicio: hay turnos que cruzan la medianoche.
function validarAsignacion(asignacion) {
    const { empleado_id, descripcion, fecha, turno } = asignacion || {};

    if (!esId(empleado_id)) return 'el empleado no es válido';
    if (typeof descripcion !== 'string' || !descripcion.trim()) return 'falta la descripción';
    if (Buffer.byteLength(descripcion) > MAX_BYTES_DESCRIPCION) return 'la descripción es demasiado larga';
    if (!esFecha(fecha)) return 'la fecha no es válida';
    if (!turno) return 'falta el turno';
    if (!esFecha(turno.fecha)) return 'la fecha del turno no es válida';
    if (!esHora(turno.horario_inicio)) return 'la hora de inicio no es válida';
    if (!esHora(turno.horario_fin)) return 'la hora de fin no es válida';
    return null;
}

module.exports = { esId, validarAsignacion };
