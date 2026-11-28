// Reglas de la asistencia: una sola jornada abierta por empleado
import { enTransaccion } from './transaccion';
import * as asistenciasRepository from '../repositories/asistencias.repository';
import * as empleadosRepository from '../repositories/empleados.repository';
import { ErrorDeNegocio } from '../utils/errores';
import type { CorreccionAsistencia, Id } from '../types/dominio';

export function registrarEntrada(empleadoId: number): Promise<void> {
    return enTransaccion(async conn => {
        // Bloquear al empleado evita dos entradas por pulsar a la vez
        const empleado = await empleadosRepository.bloquear(conn, empleadoId);
        if (!empleado?.activo) throw new ErrorDeNegocio('No puedes registrar asistencia', 403);
        if (await asistenciasRepository.hayAbierta(conn, empleadoId)) {
            throw new ErrorDeNegocio('Ya registraste la entrada. Registra primero la salida.');
        }
        await asistenciasRepository.registrarEntrada(conn, empleadoId);
    });
}

export async function registrarSalida(empleadoId: number): Promise<void> {
    if (!await asistenciasRepository.registrarSalida(empleadoId)) {
        throw new ErrorDeNegocio('No hay una entrada abierta. Pide al administrador que la corrija.');
    }
}

// 'anterior' es lo que veía el administrador: si el registro cambió entretanto, no se pisa
export async function corregir(id: Id, correccion: CorreccionAsistencia, anterior?: CorreccionAsistencia): Promise<void> {
    const empleadoId = await asistenciasRepository.buscarEmpleado(id);
    if (empleadoId === undefined) throw new ErrorDeNegocio('El registro no existe', 404);

    await enTransaccion(async conn => {
        await empleadosRepository.bloquear(conn, empleadoId);
        const actual = await asistenciasRepository.bloquear(conn, id);
        if (anterior && (actual?.entrada !== anterior.entrada || actual.salida !== anterior.salida)) {
            throw new ErrorDeNegocio('El registro cambió mientras lo editabas. Vuelve a abrirlo.', 409);
        }
        if (await asistenciasRepository.esFuturo(conn, correccion.salida ?? correccion.entrada)) {
            throw new ErrorDeNegocio('No se pueden registrar horas futuras');
        }
        if (await asistenciasRepository.seSolapa(conn, empleadoId, id, correccion)) {
            throw new ErrorDeNegocio('Se solapa con otro registro del empleado');
        }
        if (correccion.salida === null && await asistenciasRepository.hayOtraAbierta(conn, empleadoId, id)) {
            throw new ErrorDeNegocio('El empleado ya tiene otra jornada abierta');
        }
        await asistenciasRepository.corregir(conn, id, correccion);
    });
}
