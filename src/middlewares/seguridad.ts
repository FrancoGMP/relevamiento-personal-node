// Protecciones comunes a todas las peticiones: nombres de equipo admitidos y cabeceras de seguridad
import type { Request, Response, NextFunction } from 'express';
import { dominiosPublicos, modoPublico } from '../config/env';

// Solo se atiende a quien pide por el propio equipo o por un dominio de DOMINIOS_PUBLICOS.
// Así una web ajena no puede llegar a la aplicación apuntando su dominio a 127.0.0.1.
const NOMBRES_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]']);

const POLITICA_DE_CONTENIDO = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'", // MUI inserta sus estilos en la página
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join('; ');

export function soloEsteEquipo(req: Request, res: Response, next: NextFunction): void {
    const nombre = (req.headers.host || '').replace(/:\d+$/, ''); // Sin el puerto
    if (!NOMBRES_LOCALES.has(nombre.toLowerCase()) && !dominiosPublicos.includes(nombre.toLowerCase())) {
        res.status(403).json({ mensaje: 'Acceso no permitido' });
        return;
    }
    next();
}

export function cabeceras(req: Request, res: Response, next: NextFunction): void {
    res.set({
        'Content-Security-Policy': POLITICA_DE_CONTENIDO,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'same-origin'
    });
    if (modoPublico) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
}
