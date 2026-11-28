// Configura Express: archivos estáticos, lectura de JSON y rutas
const express = require('express');
const path = require('path');
const apiRoutes = require('./routes/api');
const { cabeceras, soloEsteEquipo } = require('./middlewares/seguridad');

const app = express();

app.disable('x-powered-by');
app.use(cabeceras);
app.use(soloEsteEquipo); // Antes que las páginas y la API

app.use(express.static(path.join(__dirname, '..', 'public'))); // Páginas y scripts del frontend
app.use(express.json()); // Para analizar JSON
app.use(apiRoutes);

// Errores no capturados (por ejemplo, un JSON mal formado): responder sin detalles internos
app.use((err, req, res, next) => {
    const status = err.status || 500;
    // En errores del cliente solo el tipo: el mensaje puede citar datos enviados
    console.error('Error en la petición:', status < 500 ? err.type || err.name : err.message);
    res.status(status).json({ mensaje: status < 500 ? 'La petición no es válida' : 'Error interno del servidor' });
});

module.exports = app;
