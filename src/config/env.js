// Único lugar donde se leen las variables de entorno.
// Si existe un archivo .env en la raíz, se carga; las variables ya definidas tienen prioridad.
const fs = require('node:fs');
const path = require('node:path');

const envFile = path.join(__dirname, '..', '..', '.env');
if (fs.existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

// Los valores por defecto corresponden a una instalación local de XAMPP
module.exports = {
    // Solo este equipo. La aplicación no tiene inicio de sesión: server.js no arranca con otra dirección
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT || 3001),
    db: {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'relevamiento_app'
    }
};
