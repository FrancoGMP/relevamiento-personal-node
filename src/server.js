// Punto de entrada: solo arranca el servidor
const { port } = require('./config/env');
const app = require('./app');

app.listen(port, () => {
    console.log(`Aplicación disponible en http://localhost:${port}`);
});
