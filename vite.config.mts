import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const carpeta = (ruta: string) => fileURLToPath(new URL(ruta, import.meta.url));

// Igual que server.ts: sin inicio de sesión, el servidor de desarrollo tampoco se abre a la red
const soloEsteEquipo: Plugin = {
    name: 'solo-este-equipo',
    apply: 'serve',
    configResolved({ server }) {
        if (![undefined, 'localhost', '127.0.0.1', '::1'].includes(server.host as string | undefined)) {
            throw new Error('La aplicación todavía no tiene inicio de sesión: no uses --host.');
        }
    }
};

// El frontend está en web/ y se compila a dist/public/, que sirve Express
export default defineConfig({
    root: 'web',
    plugins: [react(), soloEsteEquipo],
    build: {
        outDir: '../dist/public',
        emptyOutDir: true
    },
    // Solo para desarrollo (npm run dev:web)
    server: {
        cors: false, // Páginas y API comparten origen
        fs: { allow: [carpeta('./web'), carpeta('./node_modules')] },
        // Las llamadas a la API van a la aplicación en marcha, que debe estar en el puerto 3001.
        // changeOrigin: false conserva la cabecera Host para que Express la compruebe.
        proxy: Object.fromEntries(
            ['/demo', '/estadisticas', '/mis', '/actividades', '/asistencias', '/sesion', '/activacion', '/empleados', '/obtenerEmpleados', '/obtenerReporte', '/guardarTareaYTurno']
                .map(ruta => [ruta, { target: 'http://localhost:3001', changeOrigin: false }])
        )
    }
});
