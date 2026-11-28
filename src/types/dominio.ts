// Tipos del dominio que comparten las capas

// El navegador envía los ID como texto
export type Id = number | string;

export interface TurnoNuevo {
    fecha: string; // 'AAAA-MM-DD'
    horario_inicio: string; // 'HH:MM' o 'HH:MM:SS'
    horario_fin: string;
}

export interface AsignacionNueva {
    empleado_id: Id;
    descripcion: string;
    fecha: string;
    turno: TurnoNuevo;
}

export interface Empleado {
    id: number;
    nombre: string;
    apellido: string;
    puesto: string;
}

// Las actividades antiguas no tienen turno
export interface FilaReporte {
    descripcion: string;
    fecha: string;
    fecha_turno: string | null;
    horario_inicio: string | null;
    horario_fin: string | null;
}
