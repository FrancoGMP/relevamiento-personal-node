// Cuentas de la demostración. Son públicas a propósito: solo existen con MODO_DEMO y datos ficticios.
import type { AccesoDemo } from '../types/dominio';

const CONTRASENA_DEMO = 'demo-portfolio-2026';

export const ACCESOS_DEMO: AccesoDemo[] = [
    { rol: 'administrador', usuario: 'demo.admin', contrasena: CONTRASENA_DEMO },
    { rol: 'empleado', usuario: 'demo.empleado', contrasena: CONTRASENA_DEMO }
];
