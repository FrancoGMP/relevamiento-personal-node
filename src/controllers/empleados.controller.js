// Lee la petición de empleados y arma la respuesta
const empleadosRepository = require('../repositories/empleados.repository');

async function listar(req, res) {
    try {
        res.json(await empleadosRepository.listar());
    } catch (err) {
        console.error('Error al obtener empleados:', err.code || err.message);
        res.status(500).json({ error: 'Error al obtener empleados' });
    }
}

module.exports = { listar };
