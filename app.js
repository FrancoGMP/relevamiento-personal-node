// Entrada para Vercel: exporta la aplicación compilada sin escuchar. En local se usa dist/server.js
require('express');
module.exports = require('./dist/app');
