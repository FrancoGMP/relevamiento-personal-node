// Lee la petición de guardado y arma la respuesta
import type { Request, Response } from 'express';
import * as asignacionesService from '../services/asignaciones.service';
import { validarAsignacion } from '../validators/asignaciones.validator';
import type { AsignacionNueva } from '../types/dominio';
import { codigoDeError, resumenDeError } from '../utils/errores';

export async function guardar(req: Request, res: Response): Promise<void> {
    const tareas: unknown = req.body;

    if (!Array.isArray(tareas) || tareas.length === 0) {
        res.status(400).json({ mensaje: 'No se enviaron actividades válidas' });
        return;
    }

    for (const [indice, tarea] of tareas.entries()) {
        const problema = validarAsignacion(tarea);
        if (problema) {
            res.status(400).json({ mensaje: `Asignación ${indice + 1}: ${problema}` });
            return;
        }
    }

    // Solo la cantidad: el contenido puede incluir datos personales
    console.log(`Petición en /guardarTareaYTurno con ${tareas.length} asignaciones`);

    try {
        // El bucle anterior ya comprobó la forma de cada elemento
        await asignacionesService.guardar(tareas as AsignacionNueva[]);
        res.status(200).json({ mensaje: 'Actividades y turnos guardados correctamente' });
    } catch (err) {
        console.error('Error al guardar actividades y turnos:', resumenDeError(err));
        if (codigoDeError(err) === 'ER_NO_REFERENCED_ROW_2') { // La clave foránea del empleado
            res.status(400).json({ mensaje: 'Alguno de los empleados no existe' });
            return;
        }
        res.status(500).json({ mensaje: 'Error al guardar las actividades y los turnos' });
    }
}
