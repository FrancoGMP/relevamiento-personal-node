// Qué URL llama a qué función
const { Router } = require('express');
const empleados = require('../controllers/empleados.controller');
const reportes = require('../controllers/reportes.controller');
const asignaciones = require('../controllers/asignaciones.controller');

const router = Router();

router.get('/obtenerEmpleados', empleados.listar);
router.get('/obtenerReporte/:empleado_id', reportes.porEmpleado);
router.post('/guardarTareaYTurno', asignaciones.guardar);

module.exports = router;
