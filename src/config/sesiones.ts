// Configura las sesiones y las guarda en la base de datos
import { createHash } from 'node:crypto';
import session from 'express-session';
import * as sesionesRepository from '../repositories/sesiones.repository';
import { sessionSecret, modoPublico } from './env';
import { resumenDeError } from '../utils/errores';

export const NOMBRE_COOKIE = 'sesion';
export const INACTIVIDAD_MAXIMA = 30 * 60 * 1000; // 30 minutos sin usar la aplicación
export const DURACION_MAXIMA = 8 * 60 * 60 * 1000; // 8 horas desde que se entró

const caducidad = (datos: session.SessionData) => (datos.cookie.expires
    ? new Date(datos.cookie.expires).getTime()
    : Date.now() + INACTIVIDAD_MAXIMA);

// En la base se guarda la huella del identificador: leer la tabla no permite usar la sesión
const huella = (sid: string) => createHash('sha256').update(sid).digest('hex');

class AlmacenEnBase extends session.Store {
    get(sid: string, callback: (err: unknown, datos?: session.SessionData | null) => void): void {
        sesionesRepository.obtener(huella(sid))
            .then(datos => callback(null, datos ? JSON.parse(datos) : null))
            .catch(err => callback(err));
    }

    set(sid: string, datos: session.SessionData, callback?: (err?: unknown) => void): void {
        sesionesRepository.guardar(huella(sid), JSON.stringify(datos), caducidad(datos))
            .then(() => callback?.())
            .catch(err => callback?.(err));
    }

    destroy(sid: string, callback?: (err?: unknown) => void): void {
        sesionesRepository.borrar(huella(sid))
            .then(() => callback?.())
            .catch(err => callback?.(err));
    }

    // Alarga la caducidad por inactividad en cada petición
    touch(sid: string, datos: session.SessionData, callback?: () => void): void {
        sesionesRepository.renovar(huella(sid), caducidad(datos))
            .catch(err => console.error('Error al renovar la sesión:', resumenDeError(err)))
            .finally(() => callback?.());
    }
}

export const sesiones = session({
    name: NOMBRE_COOKIE,
    secret: sessionSecret,
    store: new AlmacenEnBase(),
    resave: false,
    saveUninitialized: false, // Sin iniciar sesión no se guarda nada
    rolling: true,
    cookie: {
        httpOnly: true,
        sameSite: 'strict',
        secure: modoPublico || 'auto', // En público, siempre solo HTTPS; en local, según llegue la petición
        maxAge: INACTIVIDAD_MAXIMA
    }
});
