// Pool de conexiones a la base de datos
import mysql = require('mysql2');
import { db } from './env';

// Pool: abre conexiones según se necesitan y reemplaza las que se pierden
const pool = mysql.createPool({
    ...db,
    dateStrings: true // Las fechas llegan como 'YYYY-MM-DD', sin conversión de zona horaria
});

export = pool;
