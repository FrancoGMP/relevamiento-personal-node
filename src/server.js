// Punto de entrada: solo arranca el servidor
const app = require('./app');

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`Aplicación disponible en http://localhost:${PORT}`);
});
