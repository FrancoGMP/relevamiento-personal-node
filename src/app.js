// Configura Express: archivos estáticos, lectura de JSON y rutas
const express = require('express');
const path = require('path');
const apiRoutes = require('./routes/api');

const app = express();

app.use(express.static(path.join(__dirname, '..', 'public'))); // Páginas y scripts del frontend
app.use(express.json()); // Para analizar JSON
app.use(apiRoutes);

module.exports = app;
