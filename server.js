const express = require("express");
const path = require("path");
const connection = require("./dbConnection");

const app = express();

app.use(express.static(path.join(__dirname, 'public'))); // Páginas y scripts del frontend
app.use(express.json()); // Para analizar JSON

// Ruta para asignar y guardar actividades y turnos
app.post('/guardarTareaYTurno', async (req, res) => {
    console.log('Petición recibida en /guardarTareaYTurno');
    const tareas = req.body;

    console.log('Datos recibidos:', tareas); 

    if (!Array.isArray(tareas) || tareas.length === 0) {
        return res.status(400).json({ mensaje: 'No se enviaron actividades válidas' });
    }

    // Cada actividad se guarda con su turno, todo dentro de una única transacción
    let conn;
    try {
        conn = await connection.promise().getConnection();
        await conn.beginTransaction();

        for (const tarea of tareas) {
            const [turno] = await conn.query(
                'INSERT INTO turnos (empleado_id, fecha, horario_inicio, horario_fin) VALUES (?, ?, ?, ?)',
                [tarea.empleado_id, tarea.turno.fecha, tarea.turno.horario_inicio, tarea.turno.horario_fin]
            );
            await conn.query(
                'INSERT INTO actividades (empleado_id, descripcion, fecha, turno_id) VALUES (?, ?, ?, ?)',
                [tarea.empleado_id, tarea.descripcion, tarea.fecha, turno.insertId]
            );
        }

        await conn.commit();
        return res.status(200).json({ mensaje: 'Actividades y turnos guardados correctamente' });
    } catch (err) {
        if (conn) await conn.rollback().catch(() => {});
        console.error('Error al guardar actividades y turnos:', err.message);
        return res.status(500).json({ mensaje: 'Error al guardar las actividades y los turnos' });
    } finally {
        if (conn) conn.release();
    }
});

// Endpoint para obtener todos los empleados
// Ruta para obtener empleados
app.get('/obtenerEmpleados', (req, res) => {
    connection.query('SELECT id, nombre, apellido, puesto FROM empleados', (err, results) => {
        if (err) {
            console.error("Error al obtener empleados:", err);
            return res.status(500).json({ error: "Error al obtener empleados" });
        }
        res.json(results); // Envía los resultados al frontend
    });
});

// Obtener Reportes de Actividades y Turnos
app.get('/obtenerReporte/:empleado_id', (req, res) => {
    const empleadoId = req.params.empleado_id;

    const query = `
        SELECT a.descripcion, a.fecha, t.fecha AS fecha_turno, t.horario_inicio, t.horario_fin
        FROM actividades a
        LEFT JOIN turnos t ON t.id = a.turno_id
        WHERE a.empleado_id = ?
        ORDER BY a.id
    `;

    connection.query(query, [empleadoId], (err, results) => {
        if (err) {
            console.error("Error al obtener el reporte:", err);
            return res.status(500).json({ error: "Error al obtener el reporte del empleado" });
        }

        res.json(results); // Envía los resultados al frontend
    });
});

// Servidor en el puerto 3001 (solo al ejecutar `node server.js`, no al importarlo desde las pruebas)
const PORT = 3001;
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Aplicación disponible en http://localhost:${PORT}`);
    });
}

module.exports = app;
