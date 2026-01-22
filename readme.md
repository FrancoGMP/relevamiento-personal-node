# 📋 Relevamiento Personal - Node.js

Aplicación backend en **Node.js** + **MySQL** para el relevamiento y gestión inicial de personal/empleados.  
Permite registrar empleados de forma masiva (seeding) y almacenar datos como DNI, puesto, horarios, fecha de ingreso y estado laboral.

Proyecto enfocado en simplicidad y funcionalidad básica para control de personal  
(ideal para RRHH pequeño, pruebas o prototipos).

---

## ✅ Características principales

- Conexión a base de datos MySQL
- Script de seeding masivo de empleados (datos hardcodeados por ahora)
- Estructura básica preparada para crecer (Express, rutas, controllers)
- Frontend HTML estático simple (`index.html`)
- Exportable a entornos de prueba o producción

---

## 🚀 Tecnologías utilizadas

- **Node.js** (v18+ recomendado)
- **MySQL / MariaDB**
- **mysql2** (driver para Node.js)
- HTML + CSS + JavaScript básico (frontend mínimo)
- npm (gestión de paquetes)

---

## 📁 Estructura del proyecto

```txt
relevamiento-personal-node/
├── node_modules/             # dependencias (no subir al repo)
├── src/                      # (sugerido – puedes mover archivos aquí)
│   ├── config/
│   │   └── dbConnection.js   # conexión a la base de datos
│   ├── scripts/
│   │   └── consultas.js      # seeding y consultas de prueba
│   └── server.js             # (futuro) servidor principal Express
├── public/
│   └── index.html            # página principal (frontend básico)
├── sql/
│   └── relevamiento_app.sql  # script para crear tablas y datos iniciales
├── .env.example              # ejemplo de variables de entorno
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
Nota: actualmente el proyecto está en fase inicial, con los archivos en la raíz y el seeding en consultas.js.
⚙️ Instalación y uso
1. Requisitos previos

Node.js ≥ 18

MySQL / MariaDB instalado y en ejecución

npm (o yarn)

2. Clonar el repositorio
git clone https://github.com/tu-usuario/relevamiento-personal-node.git
cd relevamiento-personal-node

3. Instalar dependencias
npm install

4. Configurar la base de datos

Crear una base de datos (por ejemplo):

relevamiento_personal


Importar el script SQL:

mysql -u tu_usuario -p relevamiento_personal < sql/relevamiento_app.sql

5. Configurar variables de entorno

Copiar .env.example a .env y completar los datos:

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=tu_contraseña
DB_NAME=relevamiento_personal
DB_PORT=3306


⚠️ El archivo .env no se sube al repositorio por seguridad.

6. Ejecutar el seeding (insertar empleados de prueba)
node consultas.js


Esto insertará los empleados hardcodeados en la tabla empleados.

7. Próximos pasos sugeridos

Iniciar servidor Express:

node server.js


Crear rutas API:

GET /api/empleados

POST /api/empleados

Mejorar frontend con formularios para alta manual de empleados

🔧 Próximas mejoras planeadas

Servidor Express completo con rutas y middlewares

CRUD completo de empleados (crear, leer, actualizar, eliminar)

Validaciones y manejo de errores

Autenticación básica (login para RRHH)

Exportación de datos a CSV

Frontend más moderno (posible React/Vite en el futuro)

🤝 Contribuciones

¡Las contribuciones son bienvenidas!
Si querés agregar funcionalidades, mejorar el código o reportar errores, podés abrir un issue o un pull request.

📄 Licencia

MIT License — podés usar, modificar y distribuir libremente.
