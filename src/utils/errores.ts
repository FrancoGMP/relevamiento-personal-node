// Errores propios y lectura segura de los datos de un error

// Una regla que no se cumple: su mensaje sí se puede mostrar a quien hace la petición
export class ErrorDeNegocio extends Error {
    constructor(mensaje: string, readonly estado = 400) {
        super(mensaje);
    }
}

// Lee con seguridad los datos de un error capturado, que puede ser de cualquier tipo

export function codigoDeError(err: unknown): string | undefined {
    if (typeof err !== 'object' || err === null || !('code' in err)) return undefined;
    return typeof err.code === 'string' ? err.code : undefined;
}

// Lo que se registra en la consola: el código o, si no hay, el mensaje
export function resumenDeError(err: unknown): string {
    return codigoDeError(err) || (err instanceof Error ? err.message : String(err));
}
