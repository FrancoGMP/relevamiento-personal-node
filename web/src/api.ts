// Llamadas al servidor. Las URL son relativas: Express sirve las páginas y la API.
import type { AsignacionNueva, Empleado, FilaReporte } from '../../src/types/dominio';

export class ErrorDeApi extends Error {
    // Explicación del servidor, si la envió
    constructor(descripcion: string, readonly mensaje?: string) {
        super(descripcion);
    }
}

async function pedir<T>(url: string, opciones?: RequestInit): Promise<T> {
    const response = await fetch(url, opciones);
    if (!response.ok) {
        const cuerpo: { mensaje?: string } = await response.json().catch(() => ({}));
        throw new ErrorDeApi(`Error ${response.status} en ${url}`, cuerpo.mensaje);
    }
    return response.json() as Promise<T>;
}

export const api = {
    obtenerEmpleados: () => pedir<Empleado[]>('/obtenerEmpleados'),
    obtenerReporte: (empleadoId: number) => pedir<FilaReporte[]>(`/obtenerReporte/${empleadoId}`),
    guardarAsignaciones: (asignaciones: AsignacionNueva[]) => pedir<{ mensaje: string }>('/guardarTareaYTurno', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(asignaciones)
    })
};
