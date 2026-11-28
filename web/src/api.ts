// Llamadas al servidor. Las URL son relativas: Express sirve las páginas y la API.
import type {
    AsignacionNueva, CodigoActivacion, DatosEmpleado, Empleado, FichaEmpleado, FilaReporte, SesionActual
} from '../../src/types/dominio';

// Aviso para volver a la pantalla de entrada cuando la sesión deja de valer
export const SESION_TERMINADA = 'sesion-terminada';

let csrf = ''; // Solo en memoria

export class ErrorDeApi extends Error {
    // mensaje: explicación del servidor, si la envió
    constructor(descripcion: string, readonly estado: number, readonly mensaje?: string) {
        super(descripcion);
    }
}

async function pedir<T>(url: string, opciones?: RequestInit): Promise<T> {
    const response = await fetch(url, opciones);
    if (!response.ok) {
        const cuerpo: { mensaje?: string } = await response.json().catch(() => ({}));
        // El 401 al intentar entrar es una contraseña errónea, no una sesión terminada
        if (response.status === 401 && !(url === '/sesion' && opciones?.method === 'POST')) {
            window.dispatchEvent(new Event(SESION_TERMINADA));
        }
        throw new ErrorDeApi(`Error ${response.status} en ${url}`, response.status, cuerpo.mensaje);
    }
    return (response.status === 204 ? undefined : response.json()) as Promise<T>;
}

// Petición que modifica datos: lleva JSON y el token de la sesión
const enviar = <T>(url: string, method: 'POST' | 'PUT', cuerpo: unknown) => pedir<T>(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(cuerpo)
});

async function recordarToken(peticion: Promise<SesionActual>): Promise<SesionActual> {
    const sesion = await peticion;
    csrf = sesion.csrf;
    return sesion;
}

export const api = {
    obtenerSesion: () => recordarToken(pedir<SesionActual>('/sesion')),
    iniciarSesion: (usuario: string, contrasena: string) => recordarToken(pedir<SesionActual>('/sesion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario, contrasena })
    })),
    cerrarSesion: () => pedir<void>('/sesion', { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } }),
    activar: (codigo: string, usuario: string, contrasena: string) =>
        enviar<{ mensaje: string }>('/activacion', 'POST', { codigo, usuario, contrasena }),
    obtenerFichas: () => pedir<FichaEmpleado[]>('/empleados'),
    crearEmpleado: (datos: DatosEmpleado) => enviar<CodigoActivacion & { id: number }>('/empleados', 'POST', datos),
    editarEmpleado: (id: number, datos: DatosEmpleado) => enviar<{ mensaje: string }>(`/empleados/${id}`, 'PUT', datos),
    cambiarActivo: (id: number, activo: boolean) =>
        enviar<{ mensaje: string }>(`/empleados/${id}/activo`, 'PUT', { activo }),
    generarCodigo: (id: number) => enviar<CodigoActivacion>(`/empleados/${id}/codigo`, 'POST', {}),
    obtenerEmpleados: () => pedir<Empleado[]>('/obtenerEmpleados'),
    obtenerReporte: (empleadoId: number) => pedir<FilaReporte[]>(`/obtenerReporte/${empleadoId}`),
    guardarAsignaciones: (asignaciones: AsignacionNueva[]) => pedir<{ mensaje: string }>('/guardarTareaYTurno', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(asignaciones)
    })
};
