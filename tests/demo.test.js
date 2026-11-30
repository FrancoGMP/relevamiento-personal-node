// MODO_DEMO: cuentas públicas, acciones bloqueadas y límites de contenido. Necesitan MySQL/MariaDB local.
// Cuidado al añadir casos: en un mismo proceso solo caben 30 entradas y 100 cambios.
require('./entorno-local');
process.env.MODO_DEMO = 'true';

const { describe, test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, asignacion } = require('./ayuda');

const BLOQUEADO = { mensaje: 'Esta acción está desactivada en la demostración' };
const EXCESO = { mensaje: 'En la demostración: hasta 20 asignaciones y 500 caracteres por descripción' };

let contexto;
let admin;
let pedir;
let contar;
let jefa;
let uno;

before(async () => {
    contexto = await preparar();
    ({ admin, pedir, contar } = contexto);
    jefa = await contexto.iniciarSesion('jefa');
    uno = await contexto.iniciarSesion('empleado.uno');
}, { timeout: 330000 }); // puede esperar su turno por la base (hasta 300 s)

beforeEach(async () => {
    await admin.query('DELETE FROM actividades');
    await admin.query('DELETE FROM turnos');
    await admin.query('DELETE FROM activaciones');
    await admin.query('UPDATE empleados SET activo = TRUE');
});

after(async () => {
    await contexto?.cerrar();
});

// Todo lo que una acción bloqueada podría cambiar
const estado = async () => {
    const consultar = async sql => (await admin.query(sql))[0];
    return {
        empleados: await consultar('SELECT * FROM empleados ORDER BY id'),
        usuarios: await consultar('SELECT * FROM usuarios ORDER BY id'),
        activaciones: await consultar('SELECT * FROM activaciones ORDER BY empleado_id')
    };
};

const comprobar = async (res, status, cuerpo, nota) => {
    assert.equal(res.status, status, nota);
    assert.deepEqual(await res.json(), cuerpo, nota);
};

// Un código válido guardado directamente, porque la demostración no deja generarlos
const crearActivacion = async empleadoId => {
    const { crearCodigo, huellaDeCodigo } = require('../dist/utils/codigos');
    const codigo = crearCodigo();
    await admin.query('INSERT INTO activaciones (empleado_id, codigo_hash, expira) VALUES (?, ?, ?)',
        [empleadoId, huellaDeCodigo(codigo), Date.now() + 60 * 60 * 1000]);
    return codigo;
};

describe('GET /demo', () => {
    const CUENTAS = [
        { rol: 'administrador', usuario: 'demo.admin', contrasena: 'demo-portfolio-2026' },
        { rol: 'empleado', usuario: 'demo.empleado', contrasena: 'demo-portfolio-2026' }
    ];

    test('sin sesión devuelve las dos cuentas públicas, sin crear sesión ni permitir caché', async () => {
        const res = await pedir('/demo');
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('cache-control'), 'no-store');
        assert.deepEqual(res.headers.getSetCookie(), []);
        assert.deepEqual(await res.json(), CUENTAS);
    });

    test('responde igual con sesión y no admite otros métodos', async () => {
        for (const sesion of [jefa, uno]) await comprobar(await pedir('/demo', { sesion }), 200, CUENTAS);
        for (const metodo of ['POST', 'PUT', 'DELETE']) {
            assert.equal((await pedir('/demo', { sesion: jefa, metodo })).status, 404, metodo);
        }
    });
});

describe('acciones desactivadas', () => {
    test('la baja de un empleado responde 403 y no cambia nada ni cierra su sesión', async () => {
        const antes = await estado();
        for (const ruta of ['/empleados/1/activo', '/empleados/1/activo/', '/EMPLEADOS/1/ACTIVO']) {
            const res = await pedir(ruta, { sesion: jefa, metodo: 'PUT', cuerpo: { activo: false } });
            await comprobar(res, 403, BLOQUEADO, ruta);
        }
        assert.deepEqual(await estado(), antes);
        assert.equal((await pedir('/sesion', { sesion: uno })).status, 200);
    });

    test('la reactivación responde 403 y el empleado sigue de baja', async () => {
        await admin.query('UPDATE empleados SET activo = FALSE WHERE id = 2');
        const antes = await estado();
        const res = await pedir('/empleados/2/activo', { sesion: jefa, metodo: 'PUT', cuerpo: { activo: true } });
        await comprobar(res, 403, BLOQUEADO);
        assert.deepEqual(await estado(), antes);
    });

    test('generar un código responde 403 sin crear ni sustituir ninguno', async () => {
        await crearActivacion(1);
        const antes = await estado();
        for (const id of [1, 2]) {
            const res = await pedir(`/empleados/${id}/codigo`, { sesion: jefa, metodo: 'POST' });
            await comprobar(res, 403, BLOQUEADO, `empleado ${id}`);
        }
        assert.deepEqual(await estado(), antes);
    });

    test('activar con un código válido responde 403: ni crea cuenta, ni cambia contraseña, ni gasta el código',
        async () => {
            const nuevo = await crearActivacion(2); // sin cuenta todavía
            const restablecer = await crearActivacion(1); // ya tiene cuenta
            const antes = await estado();
            for (const [codigo, usuario] of [[nuevo, 'intruso'], [restablecer, 'empleado.uno']]) {
                const res = await pedir('/activacion', {
                    metodo: 'POST', cuerpo: { codigo, usuario, contrasena: 'otra-contraseña-456' }
                });
                await comprobar(res, 403, BLOQUEADO, usuario);
            }
            await comprobar(await pedir('/activacion', { metodo: 'POST', cuerpo: {} }), 403, BLOQUEADO);
            assert.deepEqual(await estado(), antes);
            assert.equal((await pedir('/sesion', { sesion: uno })).status, 200);
        });

    test('antes del bloqueo siguen mandando la sesión, el permiso y el token', async () => {
        const rutas = [['PUT', '/empleados/1/activo', { activo: false }], ['POST', '/empleados/1/codigo']];
        const antes = await estado();
        for (const [metodo, ruta, cuerpo] of rutas) {
            assert.equal((await pedir(ruta, { metodo, cuerpo })).status, 401, ruta);
            await comprobar(await pedir(ruta, { sesion: uno, metodo, cuerpo }), 403,
                { mensaje: 'No tienes permiso para hacer esto' }, ruta);
            await comprobar(await pedir(ruta, { sesion: { ...jefa, csrf: 'falso' }, metodo, cuerpo }), 403,
                { mensaje: 'La petición no es válida. Recarga la página.' }, ruta);
        }
        assert.deepEqual(await estado(), antes);
    });

    test('el alta y la edición de empleados siguen disponibles', async () => {
        const ficha = {
            nombre: 'Visita', apellido: 'Demo', dni: 'VISITA1', puesto: 'Tester',
            fecha_ingreso: '2026-01-05', horario_entrada: '09:00', horario_salida: '17:00'
        };
        const alta = await pedir('/empleados', { sesion: jefa, metodo: 'POST', cuerpo: ficha });
        assert.equal(alta.status, 201);
        const { id } = await alta.json();
        try {
            const edicion = await pedir(`/empleados/${id}`,
                { sesion: jefa, metodo: 'PUT', cuerpo: { ...ficha, puesto: 'Soporte' } });
            assert.equal(edicion.status, 200);
        } finally {
            await admin.query('DELETE FROM activaciones WHERE empleado_id = ?', [id]);
            await admin.query('DELETE FROM empleados WHERE id = ?', [id]);
        }
    });
});

describe('límite de contenido', () => {
    const una = (descripcion = 'Tarea') => asignacion(1, descripcion, '2026-03-02', '09:00', '13:00');
    const varias = cantidad => Array.from({ length: cantidad }, () => una());
    const guardar = cuerpo => pedir('/guardarTareaYTurno', { sesion: jefa, metodo: 'POST', cuerpo });
    const nada = { actividades: 0, turnos: 0 };

    test('acepta 20 asignaciones y rechaza 21 sin guardar ninguna', async () => {
        await comprobar(await guardar(varias(21)), 400, EXCESO);
        assert.deepEqual(await contar(), nada);

        assert.equal((await guardar(varias(20))).status, 200);
        assert.deepEqual(await contar(), { actividades: 20, turnos: 20 });
    });

    test('acepta descripciones de 500 caracteres, también con tildes', async () => {
        assert.equal((await guardar([una('a'.repeat(500)), una('ñ'.repeat(500))])).status, 200);
        assert.deepEqual(await contar(), { actividades: 2, turnos: 2 });
    });

    test('una descripción de 501 caracteres rechaza el envío completo', async () => {
        for (const envio of [[una('a'.repeat(501))], [una(), una(), una('a'.repeat(501))]]) {
            await comprobar(await guardar(envio), 400, EXCESO);
        }
        assert.deepEqual(await contar(), nada);
    });

    test('los cuerpos mal formados siguen respondiendo 400, no 500', async () => {
        for (const cuerpo of [[null], [{ ...una(), descripcion: { length: 999 } }], {}, []]) {
            assert.equal((await guardar(cuerpo)).status, 400, JSON.stringify(cuerpo));
        }
        assert.deepEqual(await contar(), nada);
    });

    test('PUT /actividades acepta 500 caracteres y con 501 no cambia actividad ni turno', async () => {
        assert.equal((await guardar([una('Original')])).status, 200);
        const leer = async () => (await admin.query(
            `SELECT a.id, a.descripcion, t.fecha, t.horario_inicio, t.horario_fin
             FROM actividades a JOIN turnos t ON t.id = a.turno_id`
        ))[0];
        const [original] = await leer();
        const editar = descripcion => pedir(`/actividades/${original.id}`, {
            sesion: jefa,
            metodo: 'PUT',
            cuerpo: { descripcion, turno: { fecha: '2026-03-09', horario_inicio: '10:00', horario_fin: '11:00' } }
        });

        const antes = await leer();
        await comprobar(await editar('a'.repeat(501)), 400, EXCESO);
        assert.deepEqual(await leer(), antes);

        assert.equal((await editar('b'.repeat(500))).status, 200);
        assert.equal((await leer())[0].descripcion, 'b'.repeat(500));
    });
});
