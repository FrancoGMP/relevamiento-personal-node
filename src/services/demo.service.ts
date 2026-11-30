// Deja la demostración como nueva: borra TODOS los datos y carga unos ficticios con fechas de estos días
import type { PoolConnection } from 'mysql2/promise';
import * as demoRepository from '../repositories/demo.repository';
import { enTransaccion } from './transaccion';
import { ACCESOS_DEMO } from '../config/demo';
import { crearHash } from '../utils/contrasenas';

// La primera persona es la de la cuenta de empleado
const EMPLEADOS = [
    ['Ana', 'Ejemplo', 'DEMO0001', 'Desarrolladora'],
    ['Bruno', 'Muestra', 'DEMO0002', 'Tester'],
    ['Carla', 'Ficticia', 'DEMO0003', 'Diseñadora'],
    ['Diego', 'Prueba', 'DEMO0004', 'Soporte']
] as const;

const TAREAS = [
    'Revisar el tablero de incidencias',
    'Preparar el informe semanal',
    'Probar el inicio de sesión',
    'Actualizar la documentación',
    'Atender consultas de clientes'
];

// Segundo seguro además de MODO_DEMO: la base debe estar vacía o contener solo cuentas de la demostración
async function comprobarQueEsLaDemo(conn: PoolConnection): Promise<void> {
    const propias = new Set(ACCESOS_DEMO.map(acceso => acceso.usuario));
    const cuentas = await demoRepository.nombresDeCuentas(conn);
    if (cuentas.some(usuario => !propias.has(usuario))
        || (cuentas.length === 0 && await demoRepository.hayEmpleados(conn))) {
        throw new Error('No se restaura nada: la base tiene datos que no son de la demostración.');
    }
}

export async function restaurar(): Promise<void> {
    const cuentas = await Promise.all(
        ACCESOS_DEMO.map(async acceso => ({ ...acceso, hash: await crearHash(acceso.contrasena) }))
    );

    await enTransaccion(async conn => {
        await comprobarQueEsLaDemo(conn);
        await demoRepository.vaciar(conn);

        const ids: number[] = [];
        for (const [nombre, apellido, dni, puesto] of EMPLEADOS) {
            ids.push(await demoRepository.insertarEmpleado(conn, nombre, apellido, dni, puesto));
        }
        for (const cuenta of cuentas) {
            const empleadoId = cuenta.rol === 'empleado' ? ids[0]! : null;
            await demoRepository.insertarCuenta(conn, cuenta.usuario, cuenta.hash, cuenta.rol, empleadoId);
        }

        for (const [posicion, id] of ids.entries()) {
            for (let dia = -7; dia <= 5; dia++) {
                const tarea = TAREAS[(dia + 7 + posicion) % TAREAS.length]!;
                // Queda alguna tarea pasada sin hacer, para que el resumen muestre vencidas
                await demoRepository.insertarTarea(conn, id, tarea, dia, dia < 0 && (dia + posicion) % 4 !== 0);
                if (dia < 0) {
                    await demoRepository.insertarAsistencia(conn, id, dia, `09:0${posicion}`, `17:1${posicion}`);
                }
            }
        }
    });
}
