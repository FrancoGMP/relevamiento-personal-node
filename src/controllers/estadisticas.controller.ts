// Cifras de horas, tareas y asistencia de un periodo
import type { Request, Response } from 'express';
import * as estadisticasRepository from '../repositories/estadisticas.repository';
import * as estadisticasService from '../services/estadisticas.service';
import { leerFiltro } from '../validators/estadisticas.validator';
import { responderError } from './errores';

export async function consultar(req: Request, res: Response): Promise<void> {
    const filtro = leerFiltro(req.query);
    if ('problema' in filtro) {
        res.status(400).json({ mensaje: filtro.problema });
        return;
    }

    try {
        res.json(await estadisticasService.resumir(filtro.datos));
    } catch (err) {
        responderError(res, err, 'Error al obtener el resumen');
    }
}

export async function opciones(_req: Request, res: Response): Promise<void> {
    try {
        const filas = await estadisticasRepository.empleados(null);
        res.json(filas.map(fila => ({ ...fila, activo: Boolean(fila.activo) })));
    } catch (err) {
        responderError(res, err, 'Error al obtener los empleados');
    }
}
