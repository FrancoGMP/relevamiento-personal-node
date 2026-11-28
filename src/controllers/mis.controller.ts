// Lo propio del empleado que ha entrado. El ID sale siempre de la sesión, nunca de la petición
import type { Request, Response } from 'express';
import * as actividadesRepository from '../repositories/actividades.repository';
import * as asistenciasRepository from '../repositories/asistencias.repository';
import * as actividadesService from '../services/actividades.service';
import * as asistenciasService from '../services/asistencias.service';
import * as estadisticasService from '../services/estadisticas.service';
import { esId } from '../validators/asignaciones.validator';
import { leerFiltro } from '../validators/estadisticas.validator';
import { responderError } from './errores';

const empleadoActual = (res: Response): number => res.locals.cuenta.empleado_id;

export async function actividades(req: Request, res: Response): Promise<void> {
    try {
        res.json(await actividadesRepository.listarPorEmpleado(empleadoActual(res)));
    } catch (err) {
        responderError(res, err, 'Error al obtener tus actividades');
    }
}

export async function marcarActividad(req: Request, res: Response): Promise<void> {
    const id: unknown = req.params.actividad_id;
    const hecha: unknown = req.body?.hecha;
    if (!esId(id) || typeof hecha !== 'boolean') {
        res.status(400).json({ mensaje: 'La petición no es válida' });
        return;
    }
    try {
        await actividadesService.marcar(id, empleadoActual(res), hecha);
        res.json({ mensaje: hecha ? 'Tarea marcada como hecha' : 'Tarea marcada como pendiente' });
    } catch (err) {
        responderError(res, err, 'Error al marcar la tarea');
    }
}

export async function asistencias(req: Request, res: Response): Promise<void> {
    try {
        res.json(await asistenciasRepository.listarPorEmpleado(empleadoActual(res)));
    } catch (err) {
        responderError(res, err, 'Error al obtener tu asistencia');
    }
}

export async function estadisticas(req: Request, res: Response): Promise<void> {
    // Solo se leen las fechas: cualquier empleado_id de la petición se ignora
    const filtro = leerFiltro({ desde: req.query.desde, hasta: req.query.hasta });
    if ('problema' in filtro) {
        res.status(400).json({ mensaje: filtro.problema });
        return;
    }
    try {
        const [propio] = await estadisticasService.resumir({ ...filtro.datos, empleadoId: empleadoActual(res) });
        res.json(propio);
    } catch (err) {
        responderError(res, err, 'Error al obtener tus horas');
    }
}

export async function entrada(req: Request, res: Response): Promise<void> {
    try {
        await asistenciasService.registrarEntrada(empleadoActual(res));
        res.status(201).json({ mensaje: 'Entrada registrada' });
    } catch (err) {
        responderError(res, err, 'Error al registrar la entrada');
    }
}

export async function salida(req: Request, res: Response): Promise<void> {
    try {
        await asistenciasService.registrarSalida(empleadoActual(res));
        res.json({ mensaje: 'Salida registrada' });
    } catch (err) {
        responderError(res, err, 'Error al registrar la salida');
    }
}
