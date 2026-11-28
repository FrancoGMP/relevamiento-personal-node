// Quién hace la petición y qué puede hacer. Todo se deniega salvo lo permitido.
import { timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import * as usuariosRepository from '../repositories/usuarios.repository';
import { DURACION_MAXIMA } from '../config/sesiones';
import { resumenDeError } from '../utils/errores';
import { marcaDeCredencial } from '../utils/contrasenas';

declare module 'express-session' {
    interface SessionData {
        usuarioId: number;
        csrf: string;
        creada: number;
        credencial: string;
    }
}

const SIN_SESION = { mensaje: 'Inicia sesión para continuar' };
const SIN_PERMISO = { mensaje: 'No tienes permiso para hacer esto' };

const soloLectura = (metodo: string) => ['GET', 'HEAD', 'OPTIONS'].includes(metodo);

// Los datos de la cuenta se leen en cada petición: una baja o un cambio de rol se aplican al momento
export async function requiereSesion(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const { usuarioId, creada } = req.session;
        if (!usuarioId || !creada) {
            res.status(401).json(SIN_SESION);
            return;
        }

        const cuenta = Date.now() - creada < DURACION_MAXIMA
            ? await usuariosRepository.buscarPorId(usuarioId)
            : undefined;
        if (!cuenta?.activo || marcaDeCredencial(cuenta.password_hash) !== req.session.credencial) {
            req.session.destroy(() => res.status(401).json(SIN_SESION));
            return;
        }

        res.locals.cuenta = cuenta;
        next();
    } catch (err) {
        console.error('Error al comprobar la sesión:', resumenDeError(err));
        res.status(500).json({ mensaje: 'Error interno del servidor' });
    }
}

export function soloAdministrador(req: Request, res: Response, next: NextFunction): void {
    if (res.locals.cuenta?.rol !== 'administrador') {
        res.status(403).json(SIN_PERMISO);
        return;
    }
    next();
}

// Rutas de lo propio: hace falta una cuenta ligada a un empleado
export function soloEmpleado(req: Request, res: Response, next: NextFunction): void {
    if (res.locals.cuenta?.rol !== 'empleado' || res.locals.cuenta.empleado_id == null) {
        res.status(403).json(SIN_PERMISO);
        return;
    }
    next();
}

// El administrador ve a cualquiera; un empleado, solo lo suyo
export function administradorOElMismoEmpleado(req: Request, res: Response, next: NextFunction): void {
    const cuenta = res.locals.cuenta;
    const esElMismo = cuenta?.empleado_id != null && String(cuenta.empleado_id) === req.params.empleado_id;
    if (cuenta?.rol !== 'administrador' && !esElMismo) {
        res.status(403).json(SIN_PERMISO);
        return;
    }
    next();
}

// Contra peticiones falsificadas: quien modifica datos debe enviar el token de su sesión
export function requiereTokenCsrf(req: Request, res: Response, next: NextFunction): void {
    const enviado = Buffer.from(req.get('X-CSRF-Token') || '');
    const esperado = Buffer.from(req.session.csrf || '');
    if (!soloLectura(req.method) && (esperado.length === 0
        || enviado.length !== esperado.length || !timingSafeEqual(enviado, esperado))) {
        res.status(403).json({ mensaje: 'La petición no es válida. Recarga la página.' });
        return;
    }
    next();
}

// Si el navegador indica el origen en una petición que modifica datos, debe ser esta aplicación
export function mismoOrigen(req: Request, res: Response, next: NextFunction): void {
    const origen = req.get('Origin');
    if (!soloLectura(req.method) && origen !== undefined
        && (!URL.canParse(origen) || new URL(origen).host !== req.get('Host'))) {
        res.status(403).json(SIN_PERMISO);
        return;
    }
    next();
}

const limite = {
    windowMs: 15 * 60 * 1000,
    skipSuccessfulRequests: true, // Solo cuentan los intentos fallidos
    standardHeaders: 'draft-8' as const,
    legacyHeaders: false,
    message: { mensaje: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' }
};

// Por equipo y usuario (para no dejar fuera al resto) y, más amplio, por equipo
export const limiteDeIntentos = [
    rateLimit({ ...limite, limit: 20 }),
    rateLimit({
        ...limite,
        limit: 5,
        keyGenerator: req => `${ipKeyGenerator(req.ip || '')}|${String(req.body?.usuario).toLowerCase().slice(0, 100)}`
    })
];

export const limiteDeActivacion = rateLimit({ ...limite, limit: 10 });
