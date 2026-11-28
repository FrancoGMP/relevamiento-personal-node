// Comprueba la ficha de un empleado antes de tocar la base
import { esFecha, esHora } from './asignaciones.validator';
import type { DatosEmpleado } from '../types/dominio';

const TEXTOS = [
    ['nombre', 'el nombre', 255],
    ['apellido', 'el apellido', 255],
    ['dni', 'el DNI', 50],
    ['puesto', 'el puesto', 255]
] as const;

// Devuelve los datos limpios o el primer problema encontrado
export function leerEmpleado(cuerpo: unknown): { datos: DatosEmpleado } | { problema: string } {
    const entrada = (cuerpo || {}) as Record<string, unknown>;
    const textos = { nombre: '', apellido: '', dni: '', puesto: '' };

    for (const [campo, etiqueta, maximo] of TEXTOS) {
        const valor = entrada[campo];
        if (typeof valor !== 'string' || !valor.trim()) return { problema: `Falta ${etiqueta}` };
        if (valor.trim().length > maximo) return { problema: `Es demasiado largo ${etiqueta}` };
        textos[campo] = valor.trim();
    }

    // '12.345.678' y '12345678' son la misma persona
    textos.dni = textos.dni.replace(/[.\s]/g, '').toUpperCase();
    if (!textos.dni) return { problema: 'Falta el DNI' };

    const { fecha_ingreso, horario_entrada, horario_salida } = entrada;
    if (!esFecha(fecha_ingreso)) return { problema: 'La fecha de ingreso no es válida' };
    if (!esHora(horario_entrada)) return { problema: 'El horario de entrada no es válido' };
    if (!esHora(horario_salida)) return { problema: 'El horario de salida no es válido' };

    return {
        datos: {
            ...textos,
            fecha_ingreso: fecha_ingreso as string,
            horario_entrada: horario_entrada as string,
            horario_salida: horario_salida as string
        }
    };
}
