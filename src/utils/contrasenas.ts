// Guarda y comprueba contraseñas con scrypt. Nunca se almacena la contraseña en claro.
import { createHash, randomBytes, scrypt, timingSafeEqual, ScryptOptions } from 'node:crypto';

export const LARGO_MINIMO = 12;
export const LARGO_MAXIMO = 128;

const COSTE = { N: 2 ** 17, r: 8, p: 1 };
const LARGO_CLAVE = 64;

function derivar(contrasena: string, sal: Buffer, opciones: ScryptOptions): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        // maxmem: este coste usa unos 128 MB, por encima del límite predeterminado de Node
        scrypt(contrasena.normalize('NFKC'), sal, LARGO_CLAVE, { ...opciones, maxmem: 256 * 1024 * 1024 },
            (err, clave) => (err ? reject(err) : resolve(clave)));
    });
}

// Formato: scrypt$N$r$p$sal$clave. El coste va incluido para poder subirlo más adelante.
export async function crearHash(contrasena: string): Promise<string> {
    const sal = randomBytes(16);
    const clave = await derivar(contrasena, sal, COSTE);
    return ['scrypt', COSTE.N, COSTE.r, COSTE.p, sal.toString('base64'), clave.toString('base64')].join('$');
}

export async function coincide(contrasena: string, hash: string): Promise<boolean> {
    const [algoritmo, N, r, p, sal, clave] = hash.split('$');
    if (algoritmo !== 'scrypt' || !sal || !clave) return false;

    const esperada = Buffer.from(clave, 'base64');
    const obtenida = await derivar(contrasena, Buffer.from(sal, 'base64'), { N: Number(N), r: Number(r), p: Number(p) });
    return esperada.length === obtenida.length && timingSafeEqual(esperada, obtenida);
}

// Marca que se guarda en la sesión: cambia cuando cambia la contraseña
export const marcaDeCredencial = (hash: string) => createHash('sha256').update(hash).digest('hex');
