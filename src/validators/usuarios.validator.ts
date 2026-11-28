// Comprueba el formato de los datos de las cuentas
import { LARGO_MAXIMO, LARGO_MINIMO } from '../utils/contrasenas';

const CARACTERES_DE_USUARIO = /^[A-Za-z0-9._@-]{1,100}$/;

// Al entrar se admiten solo los caracteres de las cuentas: la base trata como iguales las variantes
// con tildes o espacios finales, y con ellas se esquivaría el límite de intentos por usuario
export function sonCredenciales(valor: unknown): valor is { usuario: string; contrasena: string } {
    const { usuario, contrasena } = (valor || {}) as Record<string, unknown>;
    return typeof usuario === 'string' && CARACTERES_DE_USUARIO.test(usuario)
        && typeof contrasena === 'string' && contrasena.length > 0 && contrasena.length <= LARGO_MAXIMO;
}

// Devuelven el problema encontrado, o null si el valor sirve
export function problemaDeUsuario(usuario: string): string | null {
    if (!/^[A-Za-z0-9._@-]{3,100}$/.test(usuario)) {
        return 'el usuario debe tener al menos 3 caracteres: letras sin tilde, números, punto, guion, guion bajo o @';
    }
    return null;
}

export function problemaDeContrasena(contrasena: string): string | null {
    if (contrasena.length < LARGO_MINIMO) return `la contraseña debe tener al menos ${LARGO_MINIMO} caracteres`;
    if (contrasena.length > LARGO_MAXIMO) return `la contraseña no puede superar ${LARGO_MAXIMO} caracteres`;
    return null;
}
