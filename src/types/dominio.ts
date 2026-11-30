// Tipos del dominio que comparten las capas

export type Rol = 'administrador' | 'empleado';

// Lo que el frontend sabe de quien ha entrado
export interface SesionActual {
    usuario: string;
    rol: Rol;
    empleado_id: number | null;
    csrf: string; // Se envía en las peticiones que modifican datos
}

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
    id: number;
    completada_en: string | null; // 'AAAA-MM-DD HH:MM:SS'
    puede_deshacer: boolean; // Solo el mismo día en que se marcó
    descripcion: string;
    fecha: string;
    fecha_turno: string | null;
    horario_inicio: string | null;
    horario_fin: string | null;
}

// Ficha completa: solo la ve el administrador
export interface DatosEmpleado {
    nombre: string;
    apellido: string;
    dni: string;
    puesto: string;
    fecha_ingreso: string;
    horario_entrada: string;
    horario_salida: string;
}

export interface FichaEmpleado extends DatosEmpleado {
    id: number;
    activo: boolean;
    usuario: string | null; // Vacío mientras no active su cuenta
}

export interface CodigoActivacion {
    codigo: string;
    vence: number; // Milisegundos desde 1970
}

export interface CambioActividad {
    descripcion: string;
    turno: TurnoNuevo;
}

export interface Asistencia {
    id: number;
    entrada: string; // 'AAAA-MM-DD HH:MM:SS'
    salida: string | null;
    abierta: boolean; // Sin salida y todavía a tiempo de registrarla
}

export interface CorreccionAsistencia {
    entrada: string;
    salida: string | null;
}

export interface FiltroEstadisticas {
    desde: string; // 'AAAA-MM-DD', incluida
    hasta: string; // 'AAAA-MM-DD', incluida
    empleadoId: number | null; // null = todos
}

// Lo mínimo para elegir empleado en el resumen, incluidas las bajas
export interface OpcionEmpleado {
    id: number;
    nombre: string;
    apellido: string;
    activo: boolean;
}

export interface ResumenEmpleado extends OpcionEmpleado {
    minutos_registrados: number;
    minutos_asignados: number;
    tareas_hechas: number;
    tareas_vencidas: number;
    tareas_en_plazo: number;
    tareas_sin_turno: number; // Pendientes sin turno
    tareas_anteriores: number; // Con fecha anterior al periodo, hechas o no
    tareas_posteriores: number;
    dias_con_registro: number;
    dias_sin_registro: number;
    jornadas_por_corregir: number;
}

// Cuenta pública de la demostración (GET /demo)
export interface AccesoDemo {
    rol: 'administrador' | 'empleado';
    usuario: string;
    contrasena: string;
}
