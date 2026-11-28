// Punto de entrada: solo arranca el servidor
const { host, port } = require('./config/env');
const app = require('./app');

app.listen(port, host, () => {
    console.log(`Aplicación disponible en http://localhost:${port}`);
});
