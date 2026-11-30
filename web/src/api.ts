// Llamadas al servidor. Las URL son relativas: Express sirve las páginas y la API.
import type {
    AccesoDemo, AsignacionNueva, Asistencia, CambioActividad, CodigoActivacion, CorreccionAsistencia, DatosEmpleado, Empleado,
    FichaEmpleado, FilaReporte, OpcionEmpleado, ResumenEmpleado, SesionActual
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
const enviar = <T>(url: string, method: 'POST' | 'PUT' | 'DELETE', cuerpo: unknown) => pedir<T>(url, {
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
    obtenerAccesosDemo: () => pedir<AccesoDemo[]>('/demo'), // 404 fuera de la demostración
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
    obtenerEstadisticas: (desde: string, hasta: string, empleadoId?: number) => {
        const filtro = new URLSearchParams({ desde, hasta });
        if (empleadoId) filtro.set('empleado_id', String(empleadoId));
        return pedir<ResumenEmpleado[]>(`/estadisticas?${filtro}`);
    },
    obtenerOpcionesDeEmpleado: () => pedir<OpcionEmpleado[]>('/estadisticas/empleados'),
    crearEmpleado: (datos: DatosEmpleado) => enviar<CodigoActivacion & { id: number }>('/empleados', 'POST', datos),
    editarEmpleado: (id: number, datos: DatosEmpleado) => enviar<{ mensaje: string }>(`/empleados/${id}`, 'PUT', datos),
    cambiarActivo: (id: number, activo: boolean) =>
        enviar<{ mensaje: string }>(`/empleados/${id}/activo`, 'PUT', { activo }),
    generarCodigo: (id: number) => enviar<CodigoActivacion>(`/empleados/${id}/codigo`, 'POST', {}),
    editarActividad: (id: number, cambio: CambioActividad) =>
        enviar<{ mensaje: string }>(`/actividades/${id}`, 'PUT', cambio),
    borrarActividad: (id: number) => enviar<{ mensaje: string }>(`/actividades/${id}`, 'DELETE', {}),
    reabrirActividad: (id: number) => enviar<{ mensaje: string }>(`/actividades/${id}/pendiente`, 'PUT', {}),
    obtenerAsistencias: (empleadoId: number) => pedir<Asistencia[]>(`/empleados/${empleadoId}/asistencias`),
    corregirAsistencia: (id: number, correccion: CorreccionAsistencia, anterior: CorreccionAsistencia) =>
        enviar<{ mensaje: string }>(`/asistencias/${id}`, 'PUT', { ...correccion, anterior }),
    misActividades: () => pedir<FilaReporte[]>('/mis/actividades'),
    marcarTarea: (id: number, hecha: boolean) =>
        enviar<{ mensaje: string }>(`/mis/actividades/${id}/hecha`, 'PUT', { hecha }),
    misEstadisticas: (desde: string, hasta: string) =>
        pedir<ResumenEmpleado>(`/mis/estadisticas?${new URLSearchParams({ desde, hasta })}`),
    misAsistencias: () => pedir<Asistencia[]>('/mis/asistencias'),
    registrarAsistencia: (tipo: 'entrada' | 'salida') =>
        enviar<{ mensaje: string }>(`/mis/asistencias/${tipo}`, 'POST', {}),
    obtenerEmpleados: () => pedir<Empleado[]>('/obtenerEmpleados'),
    obtenerReporte: (empleadoId: number) => pedir<FilaReporte[]>(`/obtenerReporte/${empleadoId}`),
    guardarAsignaciones: (asignaciones: AsignacionNueva[]) => pedir<{ mensaje: string }>('/guardarTareaYTurno', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(asignaciones)
    })
};
