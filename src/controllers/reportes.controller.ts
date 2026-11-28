// Reporte de actividades y turnos de un empleado
import type { Request, Response } from 'express';
import * as actividadesRepository from '../repositories/actividades.repository';
import { esId } from '../validators/asignaciones.validator';
import { resumenDeError } from '../utils/errores';

export async function porEmpleado(req: Request, res: Response): Promise<void> {
    const empleadoId: unknown = req.params.empleado_id;
    if (!esId(empleadoId)) {
        res.status(400).json({ error: 'El empleado no es válido' });
        return;
    }

    try {
        res.json(await actividadesRepository.listarPorEmpleado(empleadoId));
    } catch (err) {
        console.error('Error al obtener el reporte:', resumenDeError(err));
        res.status(500).json({ error: 'Error al obtener el reporte del empleado' });
    }
}
