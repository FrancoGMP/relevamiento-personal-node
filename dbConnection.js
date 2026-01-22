require('dotenv').config();
const mysql = require('mysql2');

// Configuración de la base de datos usando variables de entorno
const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT
};

// Función para manejar la desconexión y reconexión
function handleDisconnect() {
    const connection = mysql.createConnection(dbConfig);

    connection.connect(function (err) {
        if (err) {
            console.log('❌ Error al conectar con MySQL:', err);
            setTimeout(handleDisconnect, 2000); // Reintento tras 2 segundos
        } else {
            console.log('✅ Conexión a MySQL exitosa.');
        }
    });

    connection.on('error', function (err) {
        console.log('⚠️ Error en la conexión MySQL:', err);
        if (err.code === 'PROTOCOL_CONNECTION_LOST') {
            // Manejo del error de pérdida de conexión: reconexión automática
            handleDisconnect();
        } else {
            throw err; // Otros errores se lanzan
        }
    });

    return connection;
}

// Exporta la conexión
const connection = handleDisconnect();
module.exports = connection;
