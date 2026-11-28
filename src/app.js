// Configura Express: archivos estáticos, lectura de JSON y rutas
const express = require('express');
const path = require('path');
const apiRoutes = require('./routes/api');

const app = express();

app.use(express.static(path.join(__dirname, '..', 'public'))); // Páginas y scripts del frontend
app.use(express.json()); // Para analizar JSON
app.use(apiRoutes);

// Errores no capturados (por ejemplo, un JSON mal formado): responder sin detalles internos
app.use((err, req, res, next) => {
    const status = err.status || 500;
    console.error('Error en la petición:', err.message);
    res.status(status).json({ mensaje: status < 500 ? 'La petición no es válida' : 'Error interno del servidor' });
});

module.exports = app;
