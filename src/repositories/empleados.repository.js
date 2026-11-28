// SQL de la tabla empleados
const pool = require('../config/db');

async function listar() {
    const [filas] = await pool.promise().query('SELECT id, nombre, apellido, puesto FROM empleados');
    return filas;
}

module.exports = { listar };
