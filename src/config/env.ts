// Único lugar donde se leen las variables de entorno.
// Si existe un archivo .env en la raíz, se carga; las variables ya definidas tienen prioridad.
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

const envFile = path.join(__dirname, '..', '..', '.env');
if (fs.existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

// Los valores por defecto corresponden a una instalación local de XAMPP

// Solo este equipo. Falta HTTPS para abrirla a otros: server.ts no arranca con otra dirección
export const host = process.env.HOST || '127.0.0.1';
export const port = Number(process.env.PORT || 3001);
// Firma la cookie de sesión. Sin definir, se genera uno en cada arranque y hay que volver a entrar
export const sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
export const db = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'relevamiento_app'
};
