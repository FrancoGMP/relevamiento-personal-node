const mysql = require('mysql2');

// Configuración de la base de datos
const dbConfig = {
    host: 'localhost',
    user: 'root',
    password: '',
    database: process.env.DB_NAME || 'relevamiento_app',
    port: '3306'
};

// Pool: abre conexiones según se necesitan y reemplaza las que se pierden
const pool = mysql.createPool({
    ...dbConfig,
    dateStrings: true // Las fechas llegan como 'YYYY-MM-DD', sin conversión de zona horaria
});

module.exports = pool;
