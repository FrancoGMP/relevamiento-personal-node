// Punto de entrada: solo arranca el servidor
import { host, port } from './config/env';
import app = require('./app');

// Sin HTTPS, abrir la aplicación a la red dejaría las contraseñas a la vista de quien escuche.
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    console.error(`HOST=${host} abriría la aplicación a la red y todavía no está preparada (falta HTTPS). Usa 127.0.0.1.`);
    process.exit(1);
}

app.listen(port, host, () => {
    console.log(`Aplicación disponible en http://localhost:${port}`);
});
