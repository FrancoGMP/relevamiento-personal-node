// Reporte de actividades y turnos de un empleado
const actividadesRepository = require('../repositories/actividades.repository');
const { esId } = require('../validators/asignaciones.validator');

async function porEmpleado(req, res) {
    if (!esId(req.params.empleado_id)) {
        return res.status(400).json({ error: 'El empleado no es válido' });
    }

    try {
        res.json(await actividadesRepository.listarPorEmpleado(req.params.empleado_id));
    } catch (err) {
        console.error('Error al obtener el reporte:', err.code || err.message);
        res.status(500).json({ error: 'Error al obtener el reporte del empleado' });
    }
}

module.exports = { porEmpleado };
