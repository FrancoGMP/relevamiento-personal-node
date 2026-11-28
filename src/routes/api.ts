// Qué URL llama a qué función
import { Router } from 'express';
import * as empleados from '../controllers/empleados.controller';
import * as reportes from '../controllers/reportes.controller';
import * as asignaciones from '../controllers/asignaciones.controller';
import * as sesion from '../controllers/sesion.controller';
import * as activacion from '../controllers/activacion.controller';
import * as mis from '../controllers/mis.controller';
import * as registros from '../controllers/registros.controller';
import * as estadisticas from '../controllers/estadisticas.controller';
import {
    requiereSesion, soloAdministrador, administradorOElMismoEmpleado, requiereTokenCsrf, limiteDeIntentos,
    limiteDeActivacion, soloEmpleado
} from '../middlewares/autenticacion';

const router = Router();

router.post('/sesion', limiteDeIntentos, sesion.iniciar); // Sin sesión, igual que /activacion
router.post('/activacion', limiteDeActivacion, activacion.activar);
router.get('/sesion', requiereSesion, sesion.consultar);
router.delete('/sesion', requiereSesion, requiereTokenCsrf, sesion.cerrar);

router.get('/obtenerEmpleados', requiereSesion, soloAdministrador, empleados.listar);
router.get('/estadisticas', requiereSesion, soloAdministrador, estadisticas.consultar);
router.get('/estadisticas/empleados', requiereSesion, soloAdministrador, estadisticas.opciones);
router.get('/obtenerReporte/:empleado_id', requiereSesion, administradorOElMismoEmpleado, reportes.porEmpleado);
router.post('/guardarTareaYTurno', requiereSesion, soloAdministrador, requiereTokenCsrf, asignaciones.guardar);

// Gestión de empleados
const gestion = [requiereSesion, soloAdministrador, requiereTokenCsrf];
router.get('/empleados', requiereSesion, soloAdministrador, empleados.listarFichas);
router.post('/empleados', gestion, empleados.crear);
router.put('/empleados/:empleado_id', gestion, empleados.editar);
router.put('/empleados/:empleado_id/activo', gestion, empleados.cambiarActivo);
router.post('/empleados/:empleado_id/codigo', gestion, empleados.generarCodigo);

// Correcciones del administrador
router.put('/actividades/:actividad_id', gestion, registros.editarActividad);
router.delete('/actividades/:actividad_id', gestion, registros.borrarActividad);
router.put('/actividades/:actividad_id/pendiente', gestion, registros.reabrirActividad);
router.get('/empleados/:empleado_id/asistencias', requiereSesion, soloAdministrador, registros.asistenciasDeEmpleado);
router.put('/asistencias/:asistencia_id', gestion, registros.corregirAsistencia);

// Lo propio del empleado
const propio = [requiereSesion, soloEmpleado];
const cambioPropio = [requiereSesion, soloEmpleado, requiereTokenCsrf];
router.get('/mis/actividades', propio, mis.actividades);
router.put('/mis/actividades/:actividad_id/hecha', cambioPropio, mis.marcarActividad);
router.get('/mis/asistencias', propio, mis.asistencias);
router.get('/mis/estadisticas', propio, mis.estadisticas);
router.post('/mis/asistencias/entrada', cambioPropio, mis.entrada);
router.post('/mis/asistencias/salida', cambioPropio, mis.salida);

export = router;
