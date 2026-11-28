// Pruebas de las fechas de los periodos del resumen (web/src/periodos.ts). No necesitan la base.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// El frontend no se compila a módulos sueltos: se carga el .ts, que requiere un Node que quite los tipos
const opciones = { skip: !process.features.typescript && 'este Node no carga TypeScript' };

let rangoDe;

before(async () => {
    if (opciones.skip) return;
    ({ rangoDe } = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'src', 'periodos.ts'))));
});

// Mediodía y últimas horas del día en hora local (el mes empieza en 1)
const dia = (anio, mes, numero, hora = 12) => new Date(anio, mes - 1, numero, hora, hora === 23 ? 59 : 0);
const rango = (desde, hasta) => ({ desde, hasta });

function comprobar(periodo, casos) {
    for (const [hoy, desde, hasta] of casos) {
        assert.deepEqual(rangoDe(periodo, hoy), rango(desde, hasta), `${periodo} ${hoy}`);
    }
}

test('periodos: la semana va de lunes a domingo, también si hoy es domingo', opciones, () => {
    comprobar('semana', [
        [dia(2026, 11, 23, 0), '2026-11-23', '2026-11-29'], // lunes
        [dia(2026, 11, 28), '2026-11-23', '2026-11-29'], // sábado
        [dia(2026, 11, 29, 23), '2026-11-23', '2026-11-29'], // domingo
        [dia(2026, 12, 2), '2026-11-30', '2026-12-06'], // empieza en el mes anterior
        [dia(2027, 1, 1), '2026-12-28', '2027-01-03'] // empieza en el año anterior
    ]);
});

test('periodos: la semana anterior es la de lunes a domingo previa', opciones, () => {
    comprobar('semanaAnterior', [
        [dia(2026, 11, 23, 0), '2026-11-16', '2026-11-22'],
        [dia(2026, 11, 29, 23), '2026-11-16', '2026-11-22'],
        [dia(2027, 1, 4), '2026-12-28', '2027-01-03'],
        [dia(2028, 3, 6), '2028-02-28', '2028-03-05']
    ]);
});

test('periodos: este mes y el anterior van del día 1 al último', opciones, () => {
    comprobar('mes', [
        [dia(2026, 11, 28), '2026-11-01', '2026-11-30'],
        [dia(2026, 12, 31, 23), '2026-12-01', '2026-12-31'],
        [dia(2028, 2, 1, 0), '2028-02-01', '2028-02-29']
    ]);
    comprobar('mesAnterior', [
        [dia(2026, 3, 31), '2026-02-01', '2026-02-28'],
        [dia(2028, 3, 1, 0), '2028-02-01', '2028-02-29'],
        [dia(2027, 1, 15), '2026-12-01', '2026-12-31']
    ]);
});
