// Protecciones comunes a todas las peticiones: nombres de equipo admitidos y cabeceras de seguridad
import type { Request, Response, NextFunction } from 'express';

// Mientras no haya inicio de sesión solo se atiende a quien pide por el propio equipo.
// Así una web ajena no puede llegar a la aplicación apuntando su dominio a 127.0.0.1.
const NOMBRES_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]']);

// Solo Materialize, no todo el CDN
const MATERIALIZE = 'https://cdnjs.cloudflare.com/ajax/libs/materialize/1.0.0/';

const POLITICA_DE_CONTENIDO = [
    "default-src 'self'",
    `script-src 'self' ${MATERIALIZE}`,
    `style-src 'self' 'unsafe-inline' ${MATERIALIZE}`, // Materialize aplica estilos en línea
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join('; ');

export function soloEsteEquipo(req: Request, res: Response, next: NextFunction): void {
    const nombre = (req.headers.host || '').replace(/:\d+$/, ''); // Sin el puerto
    if (!NOMBRES_LOCALES.has(nombre.toLowerCase())) {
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
        'Referrer-Policy': 'no-referrer'
    });
    next();
}
