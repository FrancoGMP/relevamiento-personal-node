// Lee la petición de guardado y arma la respuesta
const asignacionesService = require('../services/asignaciones.service');
const { validarAsignacion } = require('../validators/asignaciones.validator');

async function guardar(req, res) {
    const tareas = req.body;

    if (!Array.isArray(tareas) || tareas.length === 0) {
        return res.status(400).json({ mensaje: 'No se enviaron actividades válidas' });
    }

    for (const [indice, tarea] of tareas.entries()) {
        const problema = validarAsignacion(tarea);
        if (problema) {
            return res.status(400).json({ mensaje: `Asignación ${indice + 1}: ${problema}` });
        }
    }

    // Solo la cantidad: el contenido puede incluir datos personales
    console.log(`Petición en /guardarTareaYTurno con ${tareas.length} asignaciones`);

    try {
        await asignacionesService.guardar(tareas);
        return res.status(200).json({ mensaje: 'Actividades y turnos guardados correctamente' });
    } catch (err) {
        console.error('Error al guardar actividades y turnos:', err.code || err.message);
        if (err.code === 'ER_NO_REFERENCED_ROW_2') { // La clave foránea del empleado
            return res.status(400).json({ mensaje: 'Alguno de los empleados no existe' });
        }
        return res.status(500).json({ mensaje: 'Error al guardar las actividades y los turnos' });
    }
}

module.exports = { guardar };
