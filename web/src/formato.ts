// Cómo se muestran fechas y turnos. El servidor envía 'AAAA-MM-DD' y 'AAAA-MM-DD HH:MM:SS'
import type { FilaReporte } from '../../src/types/dominio';

export const fecha = (valor: string) => valor.slice(0, 10).split('-').reverse().join('/');
export const hora = (valor: string) => valor.slice(0, 5);
export const momento = (valor: string) => `${fecha(valor)} ${hora(valor.slice(11))}`;

export const duracion = (minutos: number) => `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, '0')}`;

export function describirTurno(fila: FilaReporte): string {
    if (!fila.fecha_turno) return 'Sin turno asignado';
    return `Turno: ${fecha(fila.fecha_turno)}, de ${hora(fila.horario_inicio!)} a ${hora(fila.horario_fin!)}`;
}

export const estadoDeTarea = (fila: FilaReporte) =>
    fila.completada_en ? `Hecha el ${momento(fila.completada_en)}` : 'Pendiente';
