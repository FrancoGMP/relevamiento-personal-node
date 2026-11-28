// Fechas de los periodos del resumen, en hora local. Las semanas empiezan el lunes
export const PERIODOS = {
    semana: 'Esta semana',
    semanaAnterior: 'Semana anterior',
    mes: 'Este mes',
    mesAnterior: 'Mes anterior',
    personalizado: 'Fechas a elegir'
};

export type Periodo = keyof typeof PERIODOS;

export interface Rango {
    desde: string; // 'AAAA-MM-DD'
    hasta: string;
}

const texto = (dia: Date) => dia.toLocaleDateString('en-CA');

export function rangoDe(periodo: Exclude<Periodo, 'personalizado'>, hoy = new Date()): Rango {
    const anio = hoy.getFullYear();
    const mes = hoy.getMonth();
    if (periodo === 'mes' || periodo === 'mesAnterior') {
        const elegido = periodo === 'mes' ? mes : mes - 1;
        return { desde: texto(new Date(anio, elegido, 1)), hasta: texto(new Date(anio, elegido + 1, 0)) };
    }
    const lunes = hoy.getDate() - (hoy.getDay() + 6) % 7 - (periodo === 'semana' ? 0 : 7);
    return { desde: texto(new Date(anio, mes, lunes)), hasta: texto(new Date(anio, mes, lunes + 6)) };
}
