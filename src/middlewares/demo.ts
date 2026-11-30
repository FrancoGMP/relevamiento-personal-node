// Protecciones de la demostración pública. Sin MODO_DEMO, ninguna hace nada.
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { modoDemo } from '../config/env';
import * as demoRepository from '../repositories/demo.repository';
import { resumenDeError } from '../utils/errores';

const MAX_ASIGNACIONES = 20;
const MAX_DESCRIPCION = 500;
// Topes totales hasta la siguiente restauración, para que las pantallas y la cuota no se desborden
const MAX_TOTAL = { actividades: 500, empleados: 30 };

const seguir: RequestHandler = (req, res, next) => next();

// Lo que dejaría la demostración inutilizable para el siguiente visitante
export function bloqueadoEnDemo(req: Request, res: Response, next: NextFunction): void {
    if (modoDemo) {
        res.status(403).json({ mensaje: 'Esta acción está desactivada en la demostración' });
        return;
    }
    next();
}

const limite = (maximo: number) => (modoDemo ? rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maximo,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { mensaje: 'Demasiadas peticiones. Espera 15 minutos y vuelve a probar.' }
}) : seguir);

// Las contraseñas son públicas: también se limitan las entradas correctas
export const limiteDeEntradasDemo = limite(30);
export const limiteDeCambiosDemo = limite(100);

const demasiadoLarga = (descripcion: unknown) =>
    typeof descripcion === 'string' && descripcion.length > MAX_DESCRIPCION;

export function limiteDeContenidoDemo(req: Request, res: Response, next: NextFunction): void {
    if (modoDemo) {
        const envio: { descripcion?: unknown }[] = Array.isArray(req.body) ? req.body : [req.body];
        if (envio.length > MAX_ASIGNACIONES || envio.some(elemento => demasiadoLarga(elemento?.descripcion))) {
            res.status(400).json({
                mensaje: `En la demostración: hasta ${MAX_ASIGNACIONES} asignaciones y ${MAX_DESCRIPCION} caracteres por descripción`
            });
            return;
        }
    }
    next();
}

export const topeDeDemo = (tabla: keyof typeof MAX_TOTAL): RequestHandler => async (req, res, next) => {
    if (!modoDemo) return next();
    try {
        // Contar e insertar sin que otra alta se cuele en medio, también entre varias instancias
        const liberar = await demoRepository.reservar(tabla);
        if (!liberar) {
            res.status(409).json({ mensaje: 'Hay otra alta en curso. Vuelve a intentarlo.' });
            return;
        }
        const soltar = () => {
            liberar().catch(err => console.error('Error al liberar el tope de la demostración:', resumenDeError(err)));
        };
        if (res.destroyed) return soltar(); // El visitante ya se fue
        res.once('close', soltar);

        const nuevos = Array.isArray(req.body) ? req.body.length : 1;
        if (await demoRepository.contar(tabla) + nuevos > MAX_TOTAL[tabla]) {
            res.status(400).json({ mensaje: 'La demostración llegó a su límite de datos. Se restablece cada día.' });
            return;
        }
        next();
    } catch (err) {
        console.error('Error al comprobar el tope de la demostración:', resumenDeError(err));
        res.status(500).json({ mensaje: 'Error interno del servidor' });
    }
};
