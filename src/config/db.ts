// Pool de conexiones a la base de datos
import mysql = require('mysql2');
import { db, dbTimeZone } from './env';
import { resumenDeError } from '../utils/errores';

// Pool: abre conexiones según se necesitan y reemplaza las que se pierden
const pool = mysql.createPool({
    ...db,
    dateStrings: true // Las fechas llegan como 'YYYY-MM-DD', sin conversión de zona horaria
});

// NOW() y CURDATE() usan la zona de la sesión. Se fija antes que cualquier otra consulta de la conexión
if (dbTimeZone) {
    pool.on('connection', conexion => {
        conexion.query('SET time_zone = ?', [dbTimeZone], err => {
            if (!err) return;
            // Mejor fallar que guardar horas desfasadas
            console.error('No se pudo fijar la zona horaria:', resumenDeError(err));
            conexion.destroy();
        });
    });
}

export = pool;
