// Códigos de activación de un solo uso
import { createHash, randomInt } from 'node:crypto';

// Sin 0, O, 1, I ni L, que se confunden al copiarlos a mano
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const VALIDEZ_CODIGO = 48 * 60 * 60 * 1000; // 48 horas

// 'XXXX-XXXX-XXXX'
export function crearCodigo(): string {
    const letras = Array.from({ length: 12 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
    return letras.match(/.{4}/g)!.join('-');
}

// En la base solo se guarda la huella. Da igual escribirlo en minúsculas o sin guiones
export function huellaDeCodigo(codigo: string): string {
    return createHash('sha256').update(codigo.toUpperCase().replace(/[\s-]/g, '')).digest('hex');
}
