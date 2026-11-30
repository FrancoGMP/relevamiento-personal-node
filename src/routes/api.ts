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
import {
    bloqueadoEnDemo, limiteDeCambiosDemo, limiteDeContenidoDemo, limiteDeEntradasDemo,
    topeDeDemo
} from '../middlewares/demo';
import { modoDemo } from '../config/env';
import { ACCESOS_DEMO } from '../config/demo';

const router = Router();

// Solo existe en la demostración: la pantalla de entrada ofrece estas cuentas
if (modoDemo) router.get('/demo', (req, res) => { res.json(ACCESOS_DEMO); });

router.post('/sesion', limiteDeEntradasDemo, limiteDeIntentos, sesion.iniciar); // Sin sesión, igual que /activacion
router.post('/activacion', bloqueadoEnDemo, limiteDeActivacion, activacion.activar);
router.get('/sesion', requiereSesion, sesion.consultar);
router.delete('/sesion', requiereSesion, requiereTokenCsrf, sesion.cerrar);

router.get('/obtenerEmpleados', requiereSesion, soloAdministrador, empleados.listar);
router.get('/estadisticas', requiereSesion, soloAdministrador, estadisticas.consultar);
router.get('/estadisticas/empleados', requiereSesion, soloAdministrador, estadisticas.opciones);
router.get('/obtenerReporte/:empleado_id', requiereSesion, administradorOElMismoEmpleado, reportes.porEmpleado);
router.post('/guardarTareaYTurno', requiereSesion, soloAdministrador, requiereTokenCsrf, limiteDeCambiosDemo,
    limiteDeContenidoDemo, topeDeDemo('actividades'), asignaciones.guardar);

// Gestión de empleados
const gestion = [requiereSesion, soloAdministrador, requiereTokenCsrf, limiteDeCambiosDemo];
router.get('/empleados', requiereSesion, soloAdministrador, empleados.listarFichas);
router.post('/empleados', gestion, topeDeDemo('empleados'), empleados.crear);
router.put('/empleados/:empleado_id', gestion, empleados.editar);
router.put('/empleados/:empleado_id/activo', gestion, bloqueadoEnDemo, empleados.cambiarActivo);
router.post('/empleados/:empleado_id/codigo', gestion, bloqueadoEnDemo, empleados.generarCodigo);

// Correcciones del administrador
router.put('/actividades/:actividad_id', gestion, limiteDeContenidoDemo, registros.editarActividad);
router.delete('/actividades/:actividad_id', gestion, registros.borrarActividad);
router.put('/actividades/:actividad_id/pendiente', gestion, registros.reabrirActividad);
router.get('/empleados/:empleado_id/asistencias', requiereSesion, soloAdministrador, registros.asistenciasDeEmpleado);
router.put('/asistencias/:asistencia_id', gestion, registros.corregirAsistencia);

// Lo propio del empleado
const propio = [requiereSesion, soloEmpleado];
const cambioPropio = [requiereSesion, soloEmpleado, requiereTokenCsrf, limiteDeCambiosDemo];
router.get('/mis/actividades', propio, mis.actividades);
router.put('/mis/actividades/:actividad_id/hecha', cambioPropio, mis.marcarActividad);
router.get('/mis/asistencias', propio, mis.asistencias);
router.get('/mis/estadisticas', propio, mis.estadisticas);
router.post('/mis/asistencias/entrada', cambioPropio, mis.entrada);
router.post('/mis/asistencias/salida', cambioPropio, mis.salida);

export = router;
