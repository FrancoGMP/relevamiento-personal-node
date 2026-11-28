// Lee las peticiones sobre empleados y arma la respuesta
import type { Request, Response } from 'express';
import * as empleadosRepository from '../repositories/empleados.repository';
import * as empleadosService from '../services/empleados.service';
import { leerEmpleado } from '../validators/empleados.validator';
import { esId } from '../validators/asignaciones.validator';
import { responderError } from './errores';

const DNI_REPETIDO = { ER_DUP_ENTRY: 'Ya hay un empleado con ese DNI' };

export async function listar(req: Request, res: Response): Promise<void> {
    try {
        res.json(await empleadosRepository.listar());
    } catch (err) {
        responderError(res, err, 'Error al obtener empleados', {}, 'error');
    }
}

export async function listarFichas(req: Request, res: Response): Promise<void> {
    try {
        res.json(await empleadosRepository.listarFichas());
    } catch (err) {
        responderError(res, err, 'Error al obtener empleados');
    }
}

export async function crear(req: Request, res: Response): Promise<void> {
    const leido = leerEmpleado(req.body);
    if ('problema' in leido) {
        res.status(400).json({ mensaje: leido.problema });
        return;
    }
    try {
        const alta = await empleadosService.darDeAlta(leido.datos);
        console.log(`Alta del empleado ${alta.id}`);
        res.status(201).json(alta);
    } catch (err) {
        responderError(res, err, 'Error al dar de alta al empleado', DNI_REPETIDO);
    }
}

// Devuelve el ID de la ruta, o responde 400 y devuelve null
function leerId(req: Request, res: Response): string | null {
    const id = req.params.empleado_id;
    if (id !== undefined && esId(id)) return id;
    res.status(400).json({ mensaje: 'El empleado no es válido' });
    return null;
}

export async function editar(req: Request, res: Response): Promise<void> {
    const id = leerId(req, res);
    if (id === null) return;
    const leido = leerEmpleado(req.body);
    if ('problema' in leido) {
        res.status(400).json({ mensaje: leido.problema });
        return;
    }
    try {
        if (!await empleadosRepository.actualizar(id, leido.datos)) {
            res.status(404).json({ mensaje: 'El empleado no existe' });
            return;
        }
        res.json({ mensaje: 'Cambios guardados' });
    } catch (err) {
        responderError(res, err, 'Error al guardar el empleado', DNI_REPETIDO);
    }
}

export async function cambiarActivo(req: Request, res: Response): Promise<void> {
    const id = leerId(req, res);
    if (id === null) return;
    const activo: unknown = req.body?.activo;
    if (typeof activo !== 'boolean') {
        res.status(400).json({ mensaje: 'Indica si el empleado queda activo' });
        return;
    }
    try {
        await empleadosService.cambiarActivo(id, activo);
        console.log(`${activo ? 'Reactivación' : 'Baja'} del empleado ${id}`);
        res.json({ mensaje: activo ? 'Empleado reactivado' : 'Empleado dado de baja' });
    } catch (err) {
        responderError(res, err, 'Error al cambiar el estado del empleado');
    }
}

export async function generarCodigo(req: Request, res: Response): Promise<void> {
    const id = leerId(req, res);
    if (id === null) return;
    try {
        const activacion = await empleadosService.generarCodigo(id);
        console.log(`Código nuevo para el empleado ${id}`);
        res.status(201).json(activacion);
    } catch (err) {
        responderError(res, err, 'Error al generar el código');
    }
}
