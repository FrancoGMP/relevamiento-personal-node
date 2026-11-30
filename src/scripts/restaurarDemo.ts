// Restaura los datos de la demostración. Borra todo lo que haya en la base configurada.
import pool = require('../config/db');
import { modoDemo } from '../config/env';
import { restaurar } from '../services/demo.service';
import { resumenDeError } from '../utils/errores';

async function main(): Promise<void> {
    // Seguro contra borrar una instalación real
    if (!modoDemo) throw new Error('No se restaura nada: define MODO_DEMO=true solo en la base de la demostración.');
    await restaurar();
    console.log('Datos de la demostración restaurados.');
}

main()
    .catch(err => {
        console.error(resumenDeError(err));
        process.exitCode = 1;
    })
    .finally(() => pool.end());
