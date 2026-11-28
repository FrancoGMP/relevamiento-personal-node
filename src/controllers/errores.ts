// Convierte un error en la respuesta, sin mostrar detalles internos
import type { Response } from 'express';
import { codigoDeError, ErrorDeNegocio, resumenDeError } from '../utils/errores';

export function responderError(
    res: Response,
    err: unknown,
    contexto: string,
    explicaciones: Record<string, string> = {}, // Mensaje según el código de la base
    clave: 'mensaje' | 'error' = 'mensaje'
): void {
    if (err instanceof ErrorDeNegocio) {
        res.status(err.estado).json({ [clave]: err.message });
        return;
    }
    console.error(`${contexto}:`, resumenDeError(err));
    const explicacion = explicaciones[codigoDeError(err) ?? ''];
    res.status(explicacion ? 400 : 500).json({ [clave]: explicacion ?? contexto });
}
