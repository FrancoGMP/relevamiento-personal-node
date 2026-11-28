const express = require("express");
const cors = require("cors");
const connection = require("./dbConnection");

const app = express();

app.use(cors({ origin: 'http://127.0.0.1:5500' }));
app.use(express.json()); // Para analizar JSON

// Ruta para asignar y guardar actividades y turnos
app.post('/guardarTareaYTurno', (req, res) => {
    console.log('Petición recibida en /guardarTareaYTurno');
    const tareas = req.body;

    console.log('Datos recibidos:', tareas); 

    if (!Array.isArray(tareas) || tareas.length === 0) {
        return res.status(400).json({ mensaje: 'No se enviaron actividades válidas' });
    }

    // Preparamos las consultas para guardar actividades y turnos
    let queryActividades = 'INSERT INTO actividades (empleado_id, descripcion, fecha) VALUES ?';
    let queryTurnos = 'INSERT INTO turnos (empleado_id, fecha, horario_inicio, horario_fin) VALUES ?';

    const valuesActividades = tareas.map(tarea => [
        tarea.empleado_id, 
        tarea.descripcion, 
        tarea.fecha
    ]);

    const valuesTurnos = tareas.map(tarea => [
        tarea.empleado_id, 
        tarea.turno.fecha, 
        tarea.turno.horario_inicio, 
        tarea.turno.horario_fin
    ]);

    // Guardar actividades
    connection.query(queryActividades, [valuesActividades], (errActividades, resultActividades) => {
        if (errActividades) {
            console.error('Error al guardar las actividades:', errActividades.message);
            return res.status(500).json({ mensaje: 'Error al guardar las actividades', error: errActividades.message });
        }
        console.log('Actividades guardadas correctamente:', resultActividades);

        // Guardar turnos después de guardar actividades
        connection.query(queryTurnos, [valuesTurnos], (errTurnos, resultTurnos) => {
            if (errTurnos) {
                console.error('Error al guardar los turnos:', errTurnos.message);
                return res.status(500).json({ mensaje: 'Error al guardar los turnos', error: errTurnos.message });
            }
            console.log('Turnos guardados correctamente:', resultTurnos);

            return res.status(200).json({ mensaje: 'Actividades y turnos guardados correctamente' });
        });
    });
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
        SELECT a.descripcion, a.fecha, t.horario_inicio, t.horario_fin 
        FROM actividades a
        JOIN turnos t ON a.empleado_id = t.empleado_id
        WHERE a.empleado_id = ?
    `;

    connection.query(query, [empleadoId], (err, results) => {
        if (err) {
            console.error("Error al obtener el reporte:", err);
            return res.status(500).json({ error: "Error al obtener el reporte del empleado" });
        }

        // Validar si hay resultados
        if (results.length === 0) {
            return res.status(404).json({ error: "No se encontraron actividades para el empleado" });
        }

        res.json(results); // Envía los resultados al frontend
    });
});

// Servidor en el puerto 3001
const PORT = 3001;
app.listen(PORT, () => {
    console.log(`Servidor corriendo en el puerto ${PORT}`);
});
