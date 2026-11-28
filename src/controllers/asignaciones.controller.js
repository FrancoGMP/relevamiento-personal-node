// Lee la petición de guardado y arma la respuesta
const asignacionesService = require('../services/asignaciones.service');

async function guardar(req, res) {
    console.log('Petición recibida en /guardarTareaYTurno');
    const tareas = req.body;

    console.log('Datos recibidos:', tareas);

    if (!Array.isArray(tareas) || tareas.length === 0) {
        return res.status(400).json({ mensaje: 'No se enviaron actividades válidas' });
    }

    try {
        await asignacionesService.guardar(tareas);
        return res.status(200).json({ mensaje: 'Actividades y turnos guardados correctamente' });
    } catch (err) {
        console.error('Error al guardar actividades y turnos:', err.message);
        return res.status(500).json({ mensaje: 'Error al guardar las actividades y los turnos' });
    }
}

module.exports = { guardar };
