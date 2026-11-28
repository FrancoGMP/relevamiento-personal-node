// Entrar, consultar la sesión actual y salir
import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import * as usuariosService from '../services/usuarios.service';
import { sonCredenciales } from '../validators/usuarios.validator';
import { NOMBRE_COOKIE } from '../config/sesiones';
import type { FilaUsuario } from '../repositories/usuarios.repository';
import type { SesionActual } from '../types/dominio';
import { resumenDeError } from '../utils/errores';
import { marcaDeCredencial } from '../utils/contrasenas';

// Nunca se devuelve el hash ni otros datos de la cuenta
const describir = ({ usuario, rol, empleado_id }: FilaUsuario, csrf: string): SesionActual =>
    ({ usuario, rol, empleado_id, csrf });

export async function iniciar(req: Request, res: Response): Promise<void> {
    const cuerpo: unknown = req.body;
    if (!sonCredenciales(cuerpo)) {
        res.status(400).json({ mensaje: 'Indica el usuario y la contraseña' });
        return;
    }

    try {
        const cuenta = await usuariosService.autenticar(cuerpo.usuario, cuerpo.contrasena);
        if (!cuenta) {
            console.warn('Intento de acceso fallido');
            res.status(401).json({ mensaje: 'Usuario o contraseña incorrectos' });
            return;
        }

        // Identificador nuevo al entrar, para que no sirva uno fijado de antemano
        await new Promise<void>((resolve, reject) => {
            req.session.regenerate(err => (err ? reject(err) : resolve()));
        });
        const csrf = randomBytes(32).toString('base64url');
        Object.assign(req.session, {
            usuarioId: cuenta.id, csrf, creada: Date.now(), credencial: marcaDeCredencial(cuenta.password_hash)
        });
        res.json(describir(cuenta, csrf));
    } catch (err) {
        console.error('Error al iniciar sesión:', resumenDeError(err));
        res.status(500).json({ mensaje: 'Error al iniciar sesión' });
    }
}

export function consultar(req: Request, res: Response): void {
    res.json(describir(res.locals.cuenta, req.session.csrf!));
}

export function cerrar(req: Request, res: Response): void {
    req.session.destroy(err => {
        if (err) {
            console.error('Error al cerrar la sesión:', resumenDeError(err));
            res.status(500).json({ mensaje: 'Error al cerrar la sesión' });
            return;
        }
        res.clearCookie(NOMBRE_COOKIE).status(204).end();
    });
}
