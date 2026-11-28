// Punto de entrada: solo arranca el servidor
const { host, port } = require('./config/env');
const app = require('./app');

// Sin inicio de sesión, abrir la aplicación a la red dejaría los datos a la vista de cualquiera.
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    console.error(`HOST=${host} abriría la aplicación a la red y todavía no tiene inicio de sesión. Usa 127.0.0.1.`);
    process.exit(1);
}

app.listen(port, host, () => {
    console.log(`Aplicación disponible en http://localhost:${port}`);
});
