// El empleado crea su cuenta con el código que le dio el administrador
import type { Request, Response } from 'express';
import * as empleadosService from '../services/empleados.service';
import { problemaDeContrasena, problemaDeUsuario } from '../validators/usuarios.validator';
import { responderError } from './errores';

export async function activar(req: Request, res: Response): Promise<void> {
    const { codigo, usuario, contrasena } = (req.body || {}) as Record<string, unknown>;
    if (typeof codigo !== 'string' || !codigo.trim() || codigo.length > 40
        || typeof usuario !== 'string' || typeof contrasena !== 'string') {
        res.status(400).json({ mensaje: 'Indica el código, el usuario y la contraseña' });
        return;
    }

    const problema = problemaDeUsuario(usuario) ?? problemaDeContrasena(contrasena);
    if (problema) {
        res.status(400).json({ mensaje: `No se activó la cuenta: ${problema}` });
        return;
    }

    try {
        await empleadosService.activar(codigo, usuario, contrasena);
        console.log('Cuenta de empleado activada');
        res.json({ mensaje: 'Cuenta activada. Ya puedes iniciar sesión.' });
    } catch (err) {
        console.warn(`Activación rechazada desde ${req.ip}`);
        responderError(res, err, 'Error al activar la cuenta');
    }
}
