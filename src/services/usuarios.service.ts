// Reglas de las cuentas de acceso
import * as usuariosRepository from '../repositories/usuarios.repository';
import * as sesionesRepository from '../repositories/sesiones.repository';
import { coincide, crearHash } from '../utils/contrasenas';

// Hash que no corresponde a ninguna cuenta: así se tarda lo mismo exista o no el usuario
const hashDeRelleno = crearHash('relleno-sin-uso');

export async function autenticar(usuario: string, contrasena: string) {
    const cuenta = await usuariosRepository.buscarPorNombre(usuario);
    const correcta = await coincide(contrasena, cuenta?.password_hash ?? await hashDeRelleno);
    if (!cuenta || !cuenta.activo || !correcta) return null;

    await sesionesRepository.borrarCaducadas();
    return cuenta;
}

export async function crearAdministrador(usuario: string, contrasena: string): Promise<void> {
    await usuariosRepository.insertarAdministrador(usuario, await crearHash(contrasena));
}
