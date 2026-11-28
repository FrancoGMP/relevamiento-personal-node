// Correcciones del administrador sobre actividades y asistencia
import type { Request, Response } from 'express';
import * as asistenciasRepository from '../repositories/asistencias.repository';
import * as actividadesService from '../services/actividades.service';
import * as asistenciasService from '../services/asistencias.service';
import { esId } from '../validators/asignaciones.validator';
import { leerCambioActividad, leerCorreccion, sonValoresAnteriores } from '../validators/registros.validator';
import { responderError } from './errores';

// Devuelve el ID de la ruta, o responde 400 y devuelve null
function leerId(valor: unknown, res: Response): string | number | null {
    if (esId(valor)) return valor;
    res.status(400).json({ mensaje: 'El identificador no es válido' });
    return null;
}

export async function editarActividad(req: Request, res: Response): Promise<void> {
    const id = leerId(req.params.actividad_id, res);
    if (id === null) return;
    const leido = leerCambioActividad(req.body);
    if ('problema' in leido) {
        res.status(400).json({ mensaje: leido.problema });
        return;
    }
    try {
        await actividadesService.editar(id, leido.datos);
        console.log(`Actividad ${id} corregida`);
        res.json({ mensaje: 'Cambios guardados' });
    } catch (err) {
        responderError(res, err, 'Error al guardar la actividad');
    }
}

export async function borrarActividad(req: Request, res: Response): Promise<void> {
    const id = leerId(req.params.actividad_id, res);
    if (id === null) return;
    try {
        await actividadesService.borrar(id);
        console.log(`Actividad ${id} borrada`);
        res.json({ mensaje: 'Actividad borrada' });
    } catch (err) {
        responderError(res, err, 'Error al borrar la actividad');
    }
}

export async function reabrirActividad(req: Request, res: Response): Promise<void> {
    const id = leerId(req.params.actividad_id, res);
    if (id === null) return;
    try {
        await actividadesService.reabrir(id);
        console.log(`Actividad ${id} devuelta a pendiente`);
        res.json({ mensaje: 'La actividad vuelve a estar pendiente' });
    } catch (err) {
        responderError(res, err, 'Error al reabrir la actividad');
    }
}

export async function asistenciasDeEmpleado(req: Request, res: Response): Promise<void> {
    const id = leerId(req.params.empleado_id, res);
    if (id === null) return;
    try {
        res.json(await asistenciasRepository.listarPorEmpleado(id));
    } catch (err) {
        responderError(res, err, 'Error al obtener la asistencia');
    }
}

export async function corregirAsistencia(req: Request, res: Response): Promise<void> {
    const id = leerId(req.params.asistencia_id, res);
    if (id === null) return;
    const leido = leerCorreccion(req.body);
    if ('problema' in leido) {
        res.status(400).json({ mensaje: leido.problema });
        return;
    }
    try {
        const anterior: unknown = req.body.anterior;
        if (anterior !== undefined && !sonValoresAnteriores(anterior)) {
            res.status(400).json({ mensaje: 'Los datos anteriores no son válidos' });
            return;
        }
        await asistenciasService.corregir(id, leido.datos, anterior);
        console.log(`Asistencia ${id} corregida`);
        res.json({ mensaje: 'Cambios guardados' });
    } catch (err) {
        responderError(res, err, 'Error al corregir la asistencia');
    }
}
