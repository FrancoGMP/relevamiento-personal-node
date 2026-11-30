// Configura Express: archivos estáticos, lectura de JSON y rutas
import express from 'express';
import path from 'node:path';
import apiRoutes = require('./routes/api');
import { cabeceras, soloEsteEquipo } from './middlewares/seguridad';
import { mismoOrigen } from './middlewares/autenticacion';
import { sesiones } from './config/sesiones';
import { modoPublico } from './config/env';

// Errores que genera Express o body-parser
interface ErrorHttp extends Error {
    status?: number;
    type?: string;
}

const app = express();

app.disable('x-powered-by');
// Tras el proxy de Vercel, la IP y el protocolo reales llegan en las cabeceras X-Forwarded-*
if (modoPublico) app.set('trust proxy', 1);
app.use(cabeceras);
app.use(soloEsteEquipo); // Antes que las páginas y la API

app.use(express.static(path.join(__dirname, 'public'))); // Frontend compilado por Vite
app.use(express.json()); // Para analizar JSON
// Después de los estáticos: las respuestas con datos no se guardan en la caché del navegador
app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
app.use(mismoOrigen);
app.use(sesiones); // Después de los estáticos: las páginas no consultan la base
app.use(apiRoutes);

// Errores no capturados (por ejemplo, un JSON mal formado): responder sin detalles internos
app.use((err: ErrorHttp, req: express.Request, res: express.Response, next: express.NextFunction) => {
    const status = err.status || 500;
    // En errores del cliente solo el tipo: el mensaje puede citar datos enviados
    console.error('Error en la petición:', status < 500 ? err.type || err.name : err.message);
    res.status(status).json({ mensaje: status < 500 ? 'La petición no es válida' : 'Error interno del servidor' });
});

export = app;
