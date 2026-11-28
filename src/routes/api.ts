// Qué URL llama a qué función
import { Router } from 'express';
import * as empleados from '../controllers/empleados.controller';
import * as reportes from '../controllers/reportes.controller';
import * as asignaciones from '../controllers/asignaciones.controller';
import * as sesion from '../controllers/sesion.controller';
import {
    requiereSesion, soloAdministrador, administradorOElMismoEmpleado, requiereTokenCsrf, limiteDeIntentos
} from '../middlewares/autenticacion';

const router = Router();

router.post('/sesion', limiteDeIntentos, sesion.iniciar); // La única ruta sin sesión
router.get('/sesion', requiereSesion, sesion.consultar);
router.delete('/sesion', requiereSesion, requiereTokenCsrf, sesion.cerrar);

router.get('/obtenerEmpleados', requiereSesion, soloAdministrador, empleados.listar);
router.get('/obtenerReporte/:empleado_id', requiereSesion, administradorOElMismoEmpleado, reportes.porEmpleado);
router.post('/guardarTareaYTurno', requiereSesion, soloAdministrador, requiereTokenCsrf, asignaciones.guardar);

export = router;
