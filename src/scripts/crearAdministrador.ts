// Crea una cuenta de administrador pidiendo los datos por la consola
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import pool = require('../config/db');
import * as usuariosService from '../services/usuarios.service';
import { problemaDeContrasena, problemaDeUsuario } from '../validators/usuarios.validator';
import { codigoDeError, resumenDeError } from '../utils/errores';

// Salida que se puede silenciar para que la contraseña no se vea al escribirla
let oculto = false;
const salida = new Writable({
    write(trozo, codificacion, callback) {
        if (!oculto) process.stdout.write(trozo, codificacion);
        callback();
    }
});

async function main(): Promise<void> {
    if (!process.stdin.isTTY) {
        throw new Error('Ejecuta este comando en una terminal interactiva (PowerShell o CMD).');
    }
    const consola = createInterface({ input: process.stdin, output: salida, terminal: true });
    consola.on('SIGINT', () => process.exit(1));

    async function preguntarOculto(texto: string): Promise<string> {
        process.stdout.write(texto);
        oculto = true;
        try {
            return await consola.question('');
        } finally {
            oculto = false;
            process.stdout.write('\n');
        }
    }

    try {
        const usuario = (await consola.question('Usuario del administrador: ')).trim();
        const problemaUsuario = problemaDeUsuario(usuario);
        if (problemaUsuario) throw new Error(`No se creó la cuenta: ${problemaUsuario}.`);

        const contrasena = await preguntarOculto('Contraseña (no se muestra al escribir): ');
        const problema = problemaDeContrasena(contrasena);
        if (problema) throw new Error(`No se creó la cuenta: ${problema}.`);
        if (await preguntarOculto('Repite la contraseña: ') !== contrasena) {
            throw new Error('No se creó la cuenta: las contraseñas no coinciden.');
        }

        await usuariosService.crearAdministrador(usuario, contrasena);
        console.log(`Cuenta de administrador "${usuario}" creada.`);
    } finally {
        consola.close();
    }
}

main()
    .catch(err => {
        const explicaciones: Record<string, string> = {
            ER_DUP_ENTRY: 'No se creó la cuenta: ese usuario ya existe.',
            ER_NO_SUCH_TABLE: 'Falta la tabla de usuarios. Revisa "Actualizar una base existente" en el README.',
            ECONNREFUSED: 'No se pudo conectar con la base de datos. Comprueba que MySQL está encendido.'
        };
        console.error(explicaciones[codigoDeError(err) ?? ''] ?? resumenDeError(err));
        process.exitCode = 1;
    })
    .finally(() => pool.end());
