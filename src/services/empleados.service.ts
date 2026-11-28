// Alta, baja y activación de cuentas de empleados.
// Para no bloquearse entre sí, todas las operaciones bloquean en el mismo orden:
// empleados, después activaciones y después usuarios.
import type { PoolConnection } from 'mysql2/promise';
import { enTransaccion } from './transaccion';
import * as empleadosRepository from '../repositories/empleados.repository';
import * as activacionesRepository from '../repositories/activaciones.repository';
import * as usuariosRepository from '../repositories/usuarios.repository';
import { crearCodigo, huellaDeCodigo, VALIDEZ_CODIGO } from '../utils/codigos';
import { crearHash } from '../utils/contrasenas';
import { codigoDeError, ErrorDeNegocio } from '../utils/errores';
import type { CodigoActivacion, DatosEmpleado, Id } from '../types/dominio';

const NO_EXISTE = () => new ErrorDeNegocio('El empleado no existe', 404);
const CODIGO_NO_VALIDO = () => new ErrorDeNegocio('El código no es válido o ha caducado');

async function nuevoCodigo(conn: PoolConnection, empleadoId: Id): Promise<CodigoActivacion> {
    const codigo = crearCodigo();
    const vence = Date.now() + VALIDEZ_CODIGO;
    await activacionesRepository.reemplazar(conn, empleadoId, huellaDeCodigo(codigo), vence);
    return { codigo, vence };
}

export function darDeAlta(datos: DatosEmpleado): Promise<CodigoActivacion & { id: number }> {
    return enTransaccion(async conn => {
        const id = await empleadosRepository.insertar(conn, datos);
        return { id, ...await nuevoCodigo(conn, id) };
    });
}

export function generarCodigo(empleadoId: Id): Promise<CodigoActivacion> {
    return enTransaccion(async conn => {
        const empleado = await empleadosRepository.bloquear(conn, empleadoId);
        if (!empleado) throw NO_EXISTE();
        if (!empleado.activo) throw new ErrorDeNegocio('El empleado está de baja: reactívalo antes');
        return nuevoCodigo(conn, empleadoId);
    });
}

// Al reactivar, la cuenta sigue cerrada hasta que el empleado use un código nuevo
export function cambiarActivo(empleadoId: Id, activo: boolean): Promise<void> {
    return enTransaccion(async conn => {
        if (!await empleadosRepository.bloquear(conn, empleadoId)) throw NO_EXISTE();
        await empleadosRepository.cambiarActivo(conn, empleadoId, activo);
        if (!activo) {
            await activacionesRepository.borrar(conn, empleadoId);
            await usuariosRepository.desactivarDeEmpleado(conn, empleadoId);
        }
    });
}

// Crea la cuenta del empleado, o cambia su usuario y contraseña si ya la tenía
export async function activar(codigo: string, usuario: string, contrasena: string): Promise<void> {
    const huella = huellaDeCodigo(codigo);
    const empleadoId = await activacionesRepository.buscarEmpleado(huella);
    if (!empleadoId) throw CODIGO_NO_VALIDO();
    const hash = await crearHash(contrasena); // Fuera de la transacción: tarda

    try {
        await enTransaccion(async conn => {
            const empleado = await empleadosRepository.bloquear(conn, empleadoId);
            const activacion = await activacionesRepository.bloquear(conn, empleadoId);
            if (!empleado?.activo || activacion?.codigo_hash !== huella || activacion.expira <= Date.now()) {
                throw CODIGO_NO_VALIDO();
            }

            const cuenta = await usuariosRepository.bloquearPorEmpleado(conn, empleadoId);
            if (!cuenta) {
                await usuariosRepository.insertarEmpleado(conn, empleadoId, usuario, hash);
            } else if (cuenta.rol === 'empleado') {
                await usuariosRepository.restablecer(conn, cuenta.id, usuario, hash);
            } else {
                throw CODIGO_NO_VALIDO(); // Un código nunca toca una cuenta de administrador
            }
            await activacionesRepository.borrar(conn, empleadoId); // Un solo uso
        });
    } catch (err) {
        // La transacción se deshace entera, así que el código sigue sirviendo
        if (codigoDeError(err) === 'ER_DUP_ENTRY') throw new ErrorDeNegocio('Ese nombre de usuario ya está en uso');
        throw err;
    }
}
