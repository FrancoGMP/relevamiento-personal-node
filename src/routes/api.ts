// Qué URL llama a qué función
import { Router } from 'express';
import * as empleados from '../controllers/empleados.controller';
import * as reportes from '../controllers/reportes.controller';
import * as asignaciones from '../controllers/asignaciones.controller';

const router = Router();

router.get('/obtenerEmpleados', empleados.listar);
router.get('/obtenerReporte/:empleado_id', reportes.porEmpleado);
router.post('/guardarTareaYTurno', asignaciones.guardar);

export = router;
