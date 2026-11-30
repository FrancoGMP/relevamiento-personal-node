// SQL de las cifras del resumen: solo lectura
import type { RowDataPacket } from 'mysql2/promise';
import pool = require('../config/db');
import type { FiltroEstadisticas } from '../types/dominio';

// Mismo plazo que en asistencias: pasado, una entrada sin salida queda por corregir
const HORAS_ABIERTA = 16;
// Cuánto antes del turno puede registrarse la entrada que le corresponde
const HORAS_ANTES_DEL_TURNO = 4;

// Un fin anterior al inicio es del día siguiente. Si son iguales, el turno dura cero.
// TiDB no admite INTERVAL (condición) DAY, por eso el IF
const inicioDe = (t: string) => `TIMESTAMP(${t}.fecha, ${t}.horario_inicio)`;
const finDe = (t: string) => {
    const fin = `TIMESTAMP(${t}.fecha, ${t}.horario_fin)`;
    return `IF(${t}.horario_fin < ${t}.horario_inicio, ${fin} + INTERVAL 1 DAY, ${fin})`;
};

async function consultar<T>(sql: string, valores: unknown[]): Promise<T[]> {
    const [filas] = await pool.promise().query<(T & RowDataPacket)[]>(sql, valores);
    return filas;
}

// Los SUM llegan como texto: quien los usa los convierte a número
type Cifra = number | string;

export function empleados(empleadoId: number | null) {
    return consultar<{ id: number; nombre: string; apellido: string; activo: number }>(
        `SELECT id, nombre, apellido, activo FROM empleados
         WHERE ? IS NULL OR id = ? ORDER BY apellido, nombre, id`,
        [empleadoId, empleadoId]
    );
}

// El tiempo repetido o superpuesto entre turnos se cuenta una sola vez
export function horasAsignadas({ desde, hasta, empleadoId }: FiltroEstadisticas) {
    return consultar<{ empleado_id: number; segundos: Cifra }>(`
        WITH distintos AS (
            SELECT DISTINCT t.empleado_id, ${inicioDe('t')} AS ini, ${finDe('t')} AS fin
            FROM turnos t
            WHERE t.fecha BETWEEN ? AND ? AND (? IS NULL OR t.empleado_id = ?)
        ), marcados AS (
            SELECT empleado_id, ini, fin,
                   MAX(fin) OVER (PARTITION BY empleado_id ORDER BY ini, fin
                                  ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS fin_previo
            FROM distintos
        )
        SELECT empleado_id,
               SUM(GREATEST(0, TIMESTAMPDIFF(SECOND, GREATEST(ini, COALESCE(fin_previo, ini)), fin))) AS segundos
        FROM marcados GROUP BY empleado_id
    `, [desde, hasta, empleadoId, empleadoId]);
}

// Cada jornada cuenta en el día de su entrada. Sin salida no suma horas
export function jornadas({ desde, hasta, empleadoId }: FiltroEstadisticas) {
    return consultar<{ empleado_id: number; segundos: Cifra; por_corregir: Cifra }>(`
        SELECT empleado_id,
               COALESCE(SUM(TIMESTAMPDIFF(SECOND, entrada, salida)), 0) AS segundos,
               SUM(salida IS NULL AND entrada <= NOW() - INTERVAL ${HORAS_ABIERTA} HOUR) AS por_corregir
        FROM asistencias
        WHERE entrada >= ? AND entrada < ? + INTERVAL 1 DAY AND (? IS NULL OR empleado_id = ?)
        GROUP BY empleado_id
    `, [desde, hasta, empleadoId, empleadoId]);
}

// La fecha es la del turno; sin turno, la de registro
export function tareas({ desde, hasta, empleadoId }: FiltroEstadisticas) {
    return consultar<{ empleado_id: number; hechas: Cifra; vencidas: Cifra; en_plazo: Cifra; sin_turno: Cifra }>(`
        SELECT a.empleado_id,
               SUM(a.completada_en IS NOT NULL) AS hechas,
               SUM(a.completada_en IS NULL AND t.id IS NOT NULL AND ${finDe('t')} < NOW()) AS vencidas,
               SUM(a.completada_en IS NULL AND t.id IS NOT NULL AND ${finDe('t')} >= NOW()) AS en_plazo,
               SUM(a.completada_en IS NULL AND t.id IS NULL) AS sin_turno
        FROM actividades a
        LEFT JOIN turnos t ON t.id = a.turno_id
        WHERE COALESCE(t.fecha, a.fecha) BETWEEN ? AND ? AND (? IS NULL OR a.empleado_id = ?)
        GROUP BY a.empleado_id
    `, [desde, hasta, empleadoId, empleadoId]);
}

// Las que el periodo deja fuera, con el mismo criterio de fecha, para poder avisarlo
export function tareasFuera({ desde, hasta, empleadoId }: FiltroEstadisticas) {
    return consultar<{ empleado_id: number; anteriores: Cifra; posteriores: Cifra }>(`
        SELECT a.empleado_id,
               SUM(COALESCE(t.fecha, a.fecha) < ?) AS anteriores,
               SUM(COALESCE(t.fecha, a.fecha) > ?) AS posteriores
        FROM actividades a
        LEFT JOIN turnos t ON t.id = a.turno_id
        WHERE ? IS NULL OR a.empleado_id = ?
        GROUP BY a.empleado_id
    `, [desde, hasta, empleadoId, empleadoId]);
}

// Solo turnos ya terminados. Un día cuenta como registrado si alguno de sus turnos tiene entrada
export function diasConTurno({ desde, hasta, empleadoId }: FiltroEstadisticas) {
    return consultar<{ empleado_id: number; con_registro: Cifra; sin_registro: Cifra }>(`
        SELECT empleado_id, SUM(registrado) AS con_registro, SUM(1 - registrado) AS sin_registro
        FROM (
            SELECT t.empleado_id, t.fecha,
                   MAX(EXISTS (
                       SELECT 1 FROM asistencias a
                       WHERE a.empleado_id = t.empleado_id
                         AND a.entrada >= ${inicioDe('t')} - INTERVAL ${HORAS_ANTES_DEL_TURNO} HOUR
                         AND a.entrada <= ${finDe('t')}
                   )) AS registrado
            FROM turnos t
            WHERE t.fecha BETWEEN ? AND ? AND (? IS NULL OR t.empleado_id = ?) AND ${finDe('t')} < NOW()
            GROUP BY t.empleado_id, t.fecha
        ) AS dias
        GROUP BY empleado_id
    `, [desde, hasta, empleadoId, empleadoId]);
}
