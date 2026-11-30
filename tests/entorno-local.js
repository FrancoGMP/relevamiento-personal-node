// Fuerza la base local antes de cargar dist/. No es un archivo de pruebas.
// Lo usan las pruebas de la demostración, que borran datos: un .env puede apuntar a un servidor
// remoto. Las asignaciones son fijas a propósito y las variables ya definidas ganan al .env.
Object.assign(process.env, {
    DB_HOST: 'localhost',
    DB_PORT: '3306',
    DB_USER: 'root',
    DB_PASSWORD: '',
    DB_SSL: 'false',
    DB_TIME_ZONE: '',
    DB_NAME: 'relevamiento_app_test',
    PRUEBAS_REMOTAS: '',
    DOMINIOS_PUBLICOS: '',
    SESSION_SECRET: ''
});
