const mysql = require('mysql2');
const { db } = require('./env');

// Pool: abre conexiones según se necesitan y reemplaza las que se pierden
const pool = mysql.createPool({
    ...db,
    dateStrings: true // Las fechas llegan como 'YYYY-MM-DD', sin conversión de zona horaria
});

module.exports = pool;
