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
// Dominios por los que se publica tras un proxy con HTTPS (Vercel), separados por comas. Vacío: solo local
export const dominiosPublicos = (process.env.DOMINIOS_PUBLICOS || '')
    .split(',').map(nombre => nombre.trim().toLowerCase()).filter(Boolean);
export const modoPublico = dominiosPublicos.length > 0;
// Con varias instancias, una clave aleatoria por arranque no serviría
if (modoPublico && (process.env.SESSION_SECRET || '').length < 32) {
    throw new Error('Con DOMINIOS_PUBLICOS hay que definir SESSION_SECRET, de 32 caracteres como mínimo');
}
// Demostración pública con cuentas compartidas: limita lo que se puede hacer y permite restaurar los datos
export const modoDemo = process.env.MODO_DEMO === 'true';
// Zona horaria de la sesión de base de datos, por ejemplo -03:00. Vacía: la del servidor de base de datos
export const dbTimeZone = process.env.DB_TIME_ZONE || '';
// Firma la cookie de sesión. Sin definir, se genera uno en cada arranque y hay que volver a entrar
export const sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
export const db = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'relevamiento_app',
    // Conexión cifrada y con certificado comprobado, para bases remotas como TiDB Cloud
    ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true, verifyIdentity: true } : undefined
};
