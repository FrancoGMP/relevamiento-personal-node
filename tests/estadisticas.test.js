// Pruebas del resumen (GET /estadisticas y /mis/estadisticas). Necesitan MySQL/MariaDB encendido.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { preparar } = require('./ayuda');

const SIN_SESION = { mensaje: 'Inicia sesión para continuar' };
const SIN_PERMISO = { mensaje: 'No tienes permiso para hacer esto' };
const NO_EMPLEADO = { mensaje: 'El empleado no existe' };

const CERO = {
    minutos_registrados: 0,
    minutos_asignados: 0,
    tareas_hechas: 0,
    tareas_vencidas: 0,
    tareas_en_plazo: 0,
    tareas_sin_turno: 0,
    tareas_anteriores: 0,
    tareas_posteriores: 0,
    dias_con_registro: 0,
    dias_sin_registro: 0,
    jornadas_por_corregir: 0
};

let contexto;
let admin;
let pedir;
let jefa;
let uno; // Sesión del empleado 1

const limpiar = () => admin.query(`
    DELETE FROM actividades; DELETE FROM turnos; DELETE FROM asistencias;
    UPDATE empleados SET activo = TRUE;`);

before(async () => {
    contexto = await preparar();
    ({ admin, pedir } = contexto);
    await admin.query(`
        INSERT INTO usuarios (usuario, password_hash, rol, empleado_id)
        SELECT 'empleado.dos', password_hash, 'empleado', 2 FROM usuarios WHERE usuario = 'empleado.uno'
    `);
    jefa = await contexto.iniciarSesion('jefa');
    uno = await contexto.iniciarSesion('empleado.uno');
});

beforeEach(limpiar);

after(async () => {
    await contexto?.cerrar();
});

const turno = async (fecha, inicio, fin, empleado = 1) => (await admin.query(
    'INSERT INTO turnos (empleado_id, fecha, horario_inicio, horario_fin) VALUES (?, ?, ?, ?)',
    [empleado, fecha, inicio, fin]
))[0].insertId;

// Turno que empieza y termina a los minutos indicados desde ahora, según el reloj de la base
const turnoRelativo = async (desde, hasta, empleado = 1) => (await admin.query(`
    INSERT INTO turnos (empleado_id, fecha, horario_inicio, horario_fin)
    VALUES (?, DATE(NOW() + INTERVAL ? MINUTE), TIME(NOW() + INTERVAL ? MINUTE), TIME(NOW() + INTERVAL ? MINUTE))`,
[empleado, desde, desde, hasta]
))[0].insertId;

const actividad = (fecha, turnoId = null, completada = null, empleado = 1) => admin.query(
    'INSERT INTO actividades (empleado_id, descripcion, fecha, turno_id, completada_en) VALUES (?, ?, ?, ?, ?)',
    [empleado, 'tarea', fecha, turnoId, completada]
);

const registro = (entrada, salida = null, empleado = 1) => admin.query(
    'INSERT INTO asistencias (empleado_id, entrada, salida) VALUES (?, ?, ?)', [empleado, entrada, salida]
);

const abiertaHace = (minutos, empleado = 1) => admin.query(
    'INSERT INTO asistencias (empleado_id, entrada) VALUES (?, NOW() - INTERVAL ? MINUTE)', [empleado, minutos]
);

const darDeBaja = id => admin.query('UPDATE empleados SET activo = FALSE WHERE id = ?', [id]);

// Periodo alrededor de hoy, según el reloj de la base
const cercaDeHoy = async () => (await admin.query(`
    SELECT DATE_FORMAT(CURDATE() - INTERVAL 3 DAY, '%Y-%m-%d') AS desde,
           DATE_FORMAT(CURDATE() + INTERVAL 3 DAY, '%Y-%m-%d') AS hasta`))[0][0];

const consulta = (desde, hasta, extra = '') => `/estadisticas?desde=${desde}&hasta=${hasta}${extra}`;

async function resumen(desde, hasta, extra) {
    const res = await pedir(consulta(desde, hasta, extra), { sesion: jefa });
    assert.equal(res.status, 200);
    return res.json();
}

// Fila de un solo empleado
async function de(desde, hasta = desde, empleado = 1) {
    const filas = await resumen(desde, hasta, `&empleado_id=${empleado}`);
    assert.equal(filas.length, 1);
    assert.equal(filas[0].id, empleado);
    return filas[0];
}

const cifras = (fila, esperadas, caso) => {
    const obtenidas = Object.fromEntries(Object.keys(esperadas).map(clave => [clave, fila[clave]]));
    assert.deepEqual(obtenidas, esperadas, caso);
};

// Permisos

test('resumen: sin sesión responde 401 y a un empleado 403, aun pidiendo lo suyo', async () => {
    const rutas = [
        consulta('2020-03-01', '2020-03-31'),
        consulta('2020-03-01', '2020-03-31', '&empleado_id=1'),
        '/estadisticas'
    ];
    for (const ruta of rutas) {
        const anonima = await pedir(ruta);
        assert.equal(anonima.status, 401, ruta);
        assert.deepEqual(await anonima.json(), SIN_SESION);

        const empleado = await pedir(ruta, { sesion: uno });
        assert.equal(empleado.status, 403, ruta);
        assert.deepEqual(await empleado.json(), SIN_PERMISO);
    }
});

// Validación

test('resumen: rechaza con 400 fechas, orden, periodo y empleado no válidos', async () => {
    const FECHA_INICIAL = 'La fecha inicial no es válida';
    const FECHA_FINAL = 'La fecha final no es válida';
    const ORDEN = 'La fecha final no puede ser anterior a la inicial';
    const LARGO = 'El periodo no puede superar un año';
    const EMPLEADO = 'El empleado no es válido';
    const bien = 'desde=2026-03-01&hasta=2026-03-31';
    const casos = [
        ['', FECHA_INICIAL],
        ['hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-03-01', FECHA_FINAL],
        ['desde=&hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-02-30&hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2027-02-29&hasta=2027-03-31', FECHA_INICIAL],
        ['desde=01-03-2026&hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-03-01T00:00&hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-03-01&hasta=2026-13-01', FECHA_FINAL],
        ['desde=2026-03-01&hasta=hoy', FECHA_FINAL],
        ['desde=2026-03-01&desde=2026-03-02&hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-03-01&hasta=2026-03-31&hasta=2026-03-31', FECHA_FINAL],
        ['desde=2026-03-02&hasta=2026-03-01', ORDEN],
        ['desde=2026-01-01&hasta=2027-01-02', LARGO],
        ['desde=2028-01-01&hasta=2029-01-01', LARGO],
        ...['', 'abc', '0', '-1', '1.5', '1e3', '%201', '9007199254740992']
            .map(id => [`${bien}&empleado_id=${id}`, EMPLEADO]),
        [`${bien}&empleado_id=1&empleado_id=2`, EMPLEADO],
        [`${bien}&empleado_id=1&empleado_id=1`, EMPLEADO],
        [`${bien}&empleado_id[]=1`, EMPLEADO],
        [`${bien}&empleado_id[a]=1`, EMPLEADO]
    ];
    for (const [parametros, mensaje] of casos) {
        const res = await pedir(`/estadisticas?${parametros}`, { sesion: jefa });
        assert.equal(res.status, 400, parametros);
        assert.deepEqual(await res.json(), { mensaje }, parametros);
    }
});

test('resumen: admite un solo día y periodos de 366 días', async () => {
    const casos = [
        ['2026-03-01', '2026-03-01'],
        ['2026-01-01', '2027-01-01'], // 366 días de un año no bisiesto
        ['2028-01-01', '2028-12-31'], // año bisiesto completo
        ['2028-02-29', '2028-02-29']
    ];
    for (const [desde, hasta] of casos) await resumen(desde, hasta);
});

test('resumen: un empleado que no existe responde 404', async () => {
    for (const id of ['999999', '9007199254740991']) {
        const res = await pedir(consulta('2020-03-01', '2020-03-31', `&empleado_id=${id}`), { sesion: jefa });
        assert.equal(res.status, 404, id);
        assert.deepEqual(await res.json(), NO_EMPLEADO);
    }
});

test('resumen: sin datos devuelve a los activos con las cifras a cero, y filtra por empleado', async () => {
    const filaUno = { id: 1, nombre: 'Uno', apellido: 'Prueba', activo: true, ...CERO };
    const filaDos = { id: 2, nombre: 'Dos', apellido: 'Prueba', activo: true, ...CERO };
    // Orden por apellido y nombre
    assert.deepEqual(await resumen('2020-03-01', '2020-03-31'), [filaDos, filaUno]);
    assert.deepEqual(await resumen('2020-03-01', '2020-03-31', '&empleado_id=1'), [filaUno]);
});

test('resumen: las cifras de cada empleado no se mezclan', async () => {
    const propio = await turno('2020-03-02', '09:00', '13:00', 1);
    await turno('2020-03-02', '09:00', '11:00', 2);
    await actividad('2020-03-01', propio, null, 1);
    await actividad('2020-03-02', null, null, 2); // sin turno: cuenta por su fecha de registro
    await registro('2020-03-02 09:00', '2020-03-02 10:00', 1);

    const [dos, primero] = await resumen('2020-03-02', '2020-03-02');
    const base = { nombre: 'Uno', apellido: 'Prueba', activo: true };
    assert.deepEqual(primero, {
        id: 1, ...base, ...CERO,
        minutos_registrados: 60, minutos_asignados: 240, tareas_vencidas: 1, dias_con_registro: 1
    });
    assert.deepEqual(dos, {
        id: 2, ...base, nombre: 'Dos', ...CERO,
        minutos_asignados: 120, tareas_sin_turno: 1, dias_sin_registro: 1
    });
    assert.deepEqual(await de('2020-03-02', '2020-03-02', 2), dos);
});

// Horas asignadas

test('horas asignadas: lo repetido o superpuesto cuenta una vez y el cruce de medianoche suma', async () => {
    const casos = [
        ['repetido', [['09:00', '13:00'], ['09:00', '13:00'], ['09:00', '13:00']], 240],
        ['superpuesto', [['09:00', '13:00'], ['11:00', '15:00']], 360],
        ['contenidos', [['09:00', '17:00'], ['10:00', '11:00'], ['12:00', '13:00']], 480],
        ['mismo inicio', [['09:00', '10:00'], ['09:00', '12:00']], 180],
        ['contiguos', [['09:00', '10:00'], ['10:00', '11:00']], 120],
        ['separados', [['09:00', '10:00'], ['12:00', '13:00']], 120],
        ['medianoche', [['22:00', '06:00']], 480],
        ['medianoche repetido y contenido', [['22:00', '06:00'], ['22:00', '06:00'], ['23:00', '23:30']], 480],
        ['medianoche superpuesto', [['20:00', '23:00'], ['22:00', '02:00']], 360],
        ['hasta las 00:00', [['22:00', '00:00']], 120],
        ['inicio igual a fin', [['09:00', '09:00']], 0],
        ['cero junto a otro', [['09:00', '10:00'], ['09:30', '09:30'], ['12:00', '12:00']], 60]
    ];
    for (const [caso, turnos, minutos] of casos) {
        await limpiar();
        for (const [inicio, fin] of turnos) await turno('2020-03-02', inicio, fin);
        cifras(await de('2020-03-02'), { minutos_asignados: minutos }, caso);
    }
});

test('horas asignadas: un turno nocturno es del día en que empieza y se une con el del día siguiente', async () => {
    await turno('2020-03-02', '22:00', '06:00');
    cifras(await de('2020-03-02'), { minutos_asignados: 480 });
    cifras(await de('2020-03-03'), { minutos_asignados: 0 });

    await turno('2020-03-03', '04:00', '08:00');
    cifras(await de('2020-03-02', '2020-03-03'), { minutos_asignados: 600 });
});

test('horas asignadas: incluye el primer y el último día del periodo y los turnos futuros', async () => {
    await turno('2020-02-29', '09:00', '10:00');
    await turno('2020-03-01', '09:00', '11:00');
    await turno('2020-03-31', '22:00', '01:00');
    await turno('2020-04-01', '09:00', '13:00');
    cifras(await de('2020-03-01', '2020-03-31'), { minutos_asignados: 300 });

    await turno('2099-03-02', '09:00', '13:00');
    cifras(await de('2099-03-02'), { minutos_asignados: 240, dias_con_registro: 0, dias_sin_registro: 0 });
});

// Jornadas

test('jornadas: cuentan en el día de su entrada, con los límites del periodo', async () => {
    await registro('2020-02-29 23:59:00', '2020-03-01 08:00:00'); // fuera: entra antes
    await registro('2020-03-01 00:00:00', '2020-03-01 01:00:00'); // 60
    await registro('2020-03-31 23:59:00', '2020-04-01 07:59:00'); // 480
    await registro('2020-04-01 09:00:00', '2020-04-01 10:00:00'); // fuera
    cifras(await de('2020-03-01', '2020-03-31'), { minutos_registrados: 540, jornadas_por_corregir: 0 });
});

test('jornadas: suma más de 30 registros del periodo', async () => {
    for (let dia = 1; dia <= 31; dia++) {
        const fecha = `2020-03-${String(dia).padStart(2, '0')}`;
        await registro(`${fecha} 09:00`, `${fecha} 10:00`);
        await registro(`${fecha} 11:00`, `${fecha} 11:30`);
    }
    cifras(await de('2020-03-01', '2020-03-31'), { minutos_registrados: 31 * 90 });
});

test('jornadas: sin salida no suman horas y quedan por corregir a partir de 16 horas', async () => {
    const { desde, hasta } = await cercaDeHoy();
    await abiertaHace(16 * 60 - 1);
    cifras(await de(desde, hasta), { minutos_registrados: 0, jornadas_por_corregir: 0 }, 'aún abierta');

    await abiertaHace(16 * 60);
    cifras(await de(desde, hasta), { minutos_registrados: 0, jornadas_por_corregir: 1 }, '16 horas justas');

    await registro('2020-03-02 09:00', null);
    await registro('2020-03-03 09:00', null);
    await registro('2020-03-03 12:00', '2020-03-03 13:00');
    cifras(await de('2020-03-01', '2020-03-31'), { minutos_registrados: 60, jornadas_por_corregir: 2 });
});

// Tareas

test('tareas: separa hechas, vencidas, en plazo y sin turno', async () => {
    const { desde, hasta } = await cercaDeHoy();
    const terminado = await turnoRelativo(-120, -5);
    const enCurso = await turnoRelativo(-60, 5);
    const sinEmpezar = await turnoRelativo(60, 120);
    await actividad(desde, terminado);
    await actividad(desde, enCurso);
    await actividad(desde, sinEmpezar);
    await actividad(desde, terminado, `${desde} 10:00:00`); // hecha: no cuenta como vencida
    await actividad(desde, sinEmpezar, `${desde} 10:00:00`);
    await actividad(desde);
    await actividad(desde);
    await actividad(desde);
    await actividad(desde, null, `${desde} 10:00:00`);

    cifras(await de(desde, hasta), {
        tareas_hechas: 3, tareas_vencidas: 1, tareas_en_plazo: 2, tareas_sin_turno: 3
    });
});

test('tareas: un turno nocturno pasado vence y uno futuro está en plazo', async () => {
    await actividad('2020-03-01', await turno('2020-03-02', '22:00', '06:00'));
    cifras(await de('2020-03-02'), { tareas_vencidas: 1, tareas_en_plazo: 0 });

    await actividad('2020-03-01', await turno('2099-03-02', '22:00', '06:00'));
    cifras(await de('2099-03-02'), { tareas_vencidas: 0, tareas_en_plazo: 1 });
});

test('tareas: la fecha es la del turno y, sin turno, la de registro; los límites se incluyen', async () => {
    // Con turno: manda la fecha del turno, no la de registro
    await actividad('2020-01-01', await turno('2020-03-01', '09:00', '10:00'));
    await actividad('2020-01-01', await turno('2020-03-31', '09:00', '10:00'));
    await actividad('2020-03-15', await turno('2020-02-29', '09:00', '10:00'));
    await actividad('2020-03-15', await turno('2020-04-01', '09:00', '10:00'));
    // Sin turno: manda la fecha de registro
    await actividad('2020-03-01');
    await actividad('2020-03-31', null, '2020-06-01 10:00:00'); // cuenta aunque se hiciera después
    await actividad('2020-02-29');
    await actividad('2020-04-01', null, '2020-03-15 10:00:00');

    cifras(await de('2020-03-01', '2020-03-31'), {
        tareas_hechas: 1, tareas_vencidas: 2, tareas_en_plazo: 0, tareas_sin_turno: 1,
        tareas_anteriores: 2, tareas_posteriores: 2 // Hechas o no
    });
});

test('tareas: lo marcado hoy con turno fuera de la semana cuenta como anterior o posterior, sin mezclarse', async () => {
    const { desde, hasta } = await cercaDeHoy();
    const dos = await contexto.iniciarSesion('empleado.dos');
    const [antes, despues] = (await admin.query(`
        SELECT DATE_FORMAT(CURDATE() - INTERVAL 14 DAY, '%Y-%m-%d') AS antes,
               DATE_FORMAT(CURDATE() + INTERVAL 14 DAY, '%Y-%m-%d') AS despues`))[0].map(Object.values)[0];

    // La fecha de registro es de esta semana: manda la del turno
    for (const [empleado, sesion, fecha] of [[1, uno, antes], [2, dos, despues]]) {
        const [{ insertId }] = await actividad(desde, await turno(fecha, '09:00', '10:00', empleado), null, empleado);
        const res = await pedir(`/mis/actividades/${insertId}/hecha`,
            { sesion, metodo: 'PUT', cuerpo: { hecha: true } });
        assert.equal(res.status, 200);
    }

    const [filaDos, filaUno] = await resumen(desde, hasta);
    cifras(filaUno, { tareas_hechas: 0, tareas_anteriores: 1, tareas_posteriores: 0 });
    cifras(filaDos, { tareas_hechas: 0, tareas_anteriores: 0, tareas_posteriores: 1 });
    assert.deepEqual(await de(desde, hasta, 2), filaDos);

    for (const [sesion, fila] of [[uno, filaUno], [dos, filaDos]]) {
        const res = await pedir(consultaPropia(desde, hasta), { sesion });
        assert.equal(res.status, 200);
        assert.deepEqual(await res.json(), fila);
    }
});

// Días con y sin registro

test('días: la entrada vale desde 4 horas antes del inicio hasta el fin del turno', async () => {
    const casos = [
        ['4 horas antes', '2020-03-02 05:00:00', true],
        ['más de 4 horas antes', '2020-03-02 04:59:59', false],
        ['dentro del turno', '2020-03-02 10:00:00', true],
        ['al terminar', '2020-03-02 13:00:00', true],
        ['después de terminar', '2020-03-02 13:00:01', false],
        ['sin entrada', null, false]
    ];
    for (const [caso, entrada, vale] of casos) {
        await limpiar();
        await turno('2020-03-02', '09:00', '13:00');
        if (entrada) await registro(entrada, '2020-03-02 14:00:00');
        cifras(await de('2020-03-02'), {
            dias_con_registro: vale ? 1 : 0, dias_sin_registro: vale ? 0 : 1
        }, caso);
    }
});

test('días: valen una entrada sin salida y una del día anterior, pero no la de otro empleado', async () => {
    await turno('2020-03-02', '01:00', '08:00');
    await registro('2020-03-02 02:00', '2020-03-02 08:00', 2);
    cifras(await de('2020-03-02'), { dias_con_registro: 0, dias_sin_registro: 1 }, 'de otro empleado');

    await registro('2020-03-01 22:00', null);
    cifras(await de('2020-03-02'), {
        dias_con_registro: 1, dias_sin_registro: 0, minutos_registrados: 0
    }, 'entrada del día anterior, fuera del periodo');
});

test('días: en un turno nocturno la entrada de la madrugada cuenta para el día en que empezó', async () => {
    await turno('2020-03-02', '22:00', '06:00');
    await registro('2020-03-03 05:00', '2020-03-03 06:00');
    cifras(await de('2020-03-02'), { dias_con_registro: 1, dias_sin_registro: 0 });
    cifras(await de('2020-03-03'), { dias_con_registro: 0, dias_sin_registro: 0 });
});

test('días: varios turnos el mismo día cuentan un día, registrado si alguno tiene entrada', async () => {
    await turno('2020-03-02', '08:00', '10:00');
    await turno('2020-03-02', '08:00', '10:00');
    await turno('2020-03-02', '18:00', '20:00');
    cifras(await de('2020-03-02'), { dias_con_registro: 0, dias_sin_registro: 1 });

    await registro('2020-03-02 18:00', '2020-03-02 20:00');
    cifras(await de('2020-03-02'), { dias_con_registro: 1, dias_sin_registro: 0 });

    await turno('2020-03-03', '08:00', '10:00');
    cifras(await de('2020-03-02', '2020-03-03'), { dias_con_registro: 1, dias_sin_registro: 1 });
});

test('días: los turnos sin terminar o futuros no cuentan, ni con entrada', async () => {
    const { desde, hasta } = await cercaDeHoy();
    await turnoRelativo(-60, 60);
    await turnoRelativo(24 * 60, 25 * 60);
    cifras(await de(desde, hasta), { dias_con_registro: 0, dias_sin_registro: 0 });

    await abiertaHace(30);
    cifras(await de(desde, hasta), { dias_con_registro: 0, dias_sin_registro: 0 });
});

// Bajas

test('bajas: sin datos en el periodo no aparecen, salvo que se pidan expresamente', async () => {
    await darDeBaja(2);
    // Datos fuera del periodo
    await actividad('2020-04-01', await turno('2020-04-01', '09:00', '10:00', 2), null, 2);
    await registro('2020-02-29 09:00', '2020-02-29 10:00', 2);

    assert.deepEqual((await resumen('2020-03-01', '2020-03-31')).map(f => f.id), [1]);
    assert.deepEqual(await de('2020-03-01', '2020-03-31', 2),
        { id: 2, nombre: 'Dos', apellido: 'Prueba', activo: false, ...CERO, tareas_posteriores: 1 });
});

test('bajas: con cualquier dato en el periodo aparecen, marcadas como inactivas', async () => {
    const casos = [
        ['solo un turno', () => turno('2020-03-02', '09:00', '10:00', 2),
            { minutos_asignados: 60, dias_sin_registro: 1 }],
        ['solo un turno de duración cero', () => turno('2020-03-02', '09:00', '09:00', 2),
            { minutos_asignados: 0 }],
        ['solo una jornada', () => registro('2020-03-02 09:00', '2020-03-02 10:00', 2),
            { minutos_registrados: 60 }],
        ['solo una jornada sin salida', () => registro('2020-03-02 09:00', null, 2),
            { jornadas_por_corregir: 1 }],
        ['solo una tarea sin turno', () => actividad('2020-03-02', null, null, 2),
            { tareas_sin_turno: 1 }]
    ];
    for (const [caso, preparacion, esperadas] of casos) {
        await limpiar();
        await darDeBaja(2);
        await preparacion();
        const filas = await resumen('2020-03-01', '2020-03-31');
        assert.deepEqual(filas.map(f => [f.id, f.activo]), [[2, false], [1, true]], caso);
        cifras(filas[0], esperadas, caso);
    }
});

// Errores del servidor

test('resumen: si falla la base responde 500 sin detalles internos', async () => {
    await admin.query('RENAME TABLE asistencias TO asistencias_oculta');
    try {
        const res = await pedir(consulta('2020-03-01', '2020-03-31'), { sesion: jefa });
        assert.equal(res.status, 500);
        assert.deepEqual(await res.json(), { mensaje: 'Error al obtener el resumen' });
    } finally {
        await admin.query('RENAME TABLE asistencias_oculta TO asistencias');
    }
});

test('las opciones de empleado incluyen las bajas, sin datos personales, solo para el administrador', async () => {
    await darDeBaja(2);

    const res = await pedir('/estadisticas/empleados', { sesion: jefa });
    assert.equal(res.status, 200);
    const filas = await res.json();
    for (const fila of filas) assert.deepEqual(Object.keys(fila).sort(), ['activo', 'apellido', 'id', 'nombre']);
    assert.equal(filas.find(fila => fila.id === 2).activo, false);

    assert.equal((await pedir('/estadisticas/empleados')).status, 401);
    assert.equal((await pedir('/estadisticas/empleados', { sesion: uno })).status, 403);
});

// Lo propio del empleado (GET /mis/estadisticas)

const consultaPropia = (desde, hasta, extra = '') => `/mis${consulta(desde, hasta, extra)}`;

// Datos distintos para cada empleado, para que se note si se mezclan; devuelve lo esperado del empleado 1
async function datosDeAmbos() {
    await turno('2020-03-02', '09:00', '13:00', 1);
    await registro('2020-03-02 09:00', '2020-03-02 10:00', 1);
    await turno('2020-03-02', '09:00', '11:00', 2);
    await actividad('2020-03-02', null, null, 2);
    return {
        id: 1, nombre: 'Uno', apellido: 'Prueba', activo: true, ...CERO,
        minutos_registrados: 60, minutos_asignados: 240, dias_con_registro: 1
    };
}

test('mis cifras: sin sesión responde 401 y al administrador 403', async () => {
    const rutas = [
        consultaPropia('2020-03-01', '2020-03-31'),
        consultaPropia('2020-03-01', '2020-03-31', '&empleado_id=1'),
        '/mis/estadisticas'
    ];
    for (const ruta of rutas) {
        const anonima = await pedir(ruta);
        assert.equal(anonima.status, 401, ruta);
        assert.deepEqual(await anonima.json(), SIN_SESION);

        const administrador = await pedir(ruta, { sesion: jefa });
        assert.equal(administrador.status, 403, ruta);
        assert.deepEqual(await administrador.json(), SIN_PERMISO);
    }
});

test('mis cifras: rechaza con 400 fechas, orden y periodo no válidos', async () => {
    const FECHA_INICIAL = 'La fecha inicial no es válida';
    const FECHA_FINAL = 'La fecha final no es válida';
    const casos = [
        ['', FECHA_INICIAL],
        ['hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-03-01', FECHA_FINAL],
        ['desde=2026-02-30&hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-03-01&hasta=hoy', FECHA_FINAL],
        ['desde=2026-03-01&desde=2026-03-02&hasta=2026-03-31', FECHA_INICIAL],
        ['desde=2026-03-01&hasta=2026-03-31&hasta=2026-03-31', FECHA_FINAL],
        ['desde=2026-03-02&hasta=2026-03-01', 'La fecha final no puede ser anterior a la inicial'],
        ['desde=2026-01-01&hasta=2027-01-02', 'El periodo no puede superar un año']
    ];
    for (const [parametros, mensaje] of casos) {
        const res = await pedir(`/mis/estadisticas?${parametros}`, { sesion: uno });
        assert.equal(res.status, 400, parametros);
        assert.deepEqual(await res.json(), { mensaje }, parametros);
    }
});

test('mis cifras: devuelve un objeto solo con las cifras propias', async () => {
    const esperado = await datosDeAmbos();
    const res = await pedir(consultaPropia('2020-03-01', '2020-03-31'), { sesion: uno });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), esperado);
});

test('mis cifras: ignora cualquier empleado_id de la URL', async () => {
    const esperado = await datosDeAmbos();
    const extras = [
        'empleado_id=2',
        'empleado_id=999999',
        'empleado_id=2&empleado_id=2',
        'empleado_id=1&empleado_id=2',
        'empleado_id[]=2',
        'empleado_id[a]=2',
        'empleado_id=',
        'empleado_id=abc',
        'empleado_id=-1'
    ];
    for (const extra of extras) {
        const res = await pedir(consultaPropia('2020-03-01', '2020-03-31', `&${extra}`), { sesion: uno });
        assert.equal(res.status, 200, extra);
        assert.deepEqual(await res.json(), esperado, extra);
    }
});

test('mis cifras: un empleado dado de baja no accede', async () => {
    // Sesión aparte: la baja la destruye
    const sesion = await contexto.iniciarSesion('empleado.uno');
    const ruta = consultaPropia('2020-03-01', '2020-03-31');
    assert.equal((await pedir(ruta, { sesion })).status, 200);

    try {
        // Por la ruta real: además de la ficha, desactiva la cuenta
        const baja = await pedir('/empleados/1/activo', { sesion: jefa, metodo: 'PUT', cuerpo: { activo: false } });
        assert.equal(baja.status, 200);

        const res = await pedir(ruta, { sesion });
        assert.equal(res.status, 401);
        assert.deepEqual(await res.json(), SIN_SESION);
        assert.equal((await contexto.entrar('empleado.uno')).status, 401);
    } finally {
        await admin.query("UPDATE usuarios SET activo = TRUE WHERE usuario = 'empleado.uno'");
    }
});
