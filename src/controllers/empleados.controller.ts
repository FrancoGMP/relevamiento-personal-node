// Lee la petición de empleados y arma la respuesta
import type { Request, Response } from 'express';
import * as empleadosRepository from '../repositories/empleados.repository';
import { resumenDeError } from '../utils/errores';

export async function listar(req: Request, res: Response): Promise<void> {
    try {
        res.json(await empleadosRepository.listar());
    } catch (err) {
        console.error('Error al obtener empleados:', resumenDeError(err));
        res.status(500).json({ error: 'Error al obtener empleados' });
    }
}
