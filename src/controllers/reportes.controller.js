// Reporte de actividades y turnos de un empleado
const actividadesRepository = require('../repositories/actividades.repository');

async function porEmpleado(req, res) {
    try {
        res.json(await actividadesRepository.listarPorEmpleado(req.params.empleado_id));
    } catch (err) {
        console.error('Error al obtener el reporte:', err);
        res.status(500).json({ error: 'Error al obtener el reporte del empleado' });
    }
}

module.exports = { porEmpleado };
