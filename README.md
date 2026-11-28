# Asignación de actividades y turnos

Aplicación web para asignar actividades y turnos a empleados y consultar lo asignado a cada persona.

## Funcionalidades

- Asignar una actividad y un turno a uno o varios empleados a la vez.
- Ver el listado de empleados.
- Consultar el reporte de actividades y turnos de un empleado.

## Tecnologías

- Node.js y Express, con el backend en TypeScript (se compila a `dist/`)
- MySQL o MariaDB (por ejemplo, la incluida en XAMPP), mediante `mysql2`
- React y TypeScript con MUI, compilado con Vite (no usa CDN)

## Requisitos

- Node.js 20.19 o superior, o 22.12 o superior (probado con la versión 24)
- MySQL o MariaDB en ejecución (probado con MariaDB 10.4)

## Instalación

1. Instala las dependencias:

   ```
   npm ci
   ```

2. Crea la base de datos importando `relevamiento_app.sql` en una instalación sin esa base. Puedes usar la opción **Importar** de phpMyAdmin o, desde CMD:

   ```
   mysql -u root -p < relevamiento_app.sql
   ```

3. Solo si tus datos de conexión son distintos de los predeterminados, copia `.env.example` como `.env` y edítalo.

4. Opcional, con la tabla de empleados vacía: carga empleados de ejemplo.

   ```
   npm run build
   node consultas.js
   ```

## Uso

```
npm start
```

`npm start` y `npm test` compilan antes de ejecutar. `npm run build` solo compila (backend y frontend) y comprueba los tipos. Para trabajar en el frontend con recarga automática, deja `npm start` abierto y ejecuta en otra terminal `npm run dev:web`. Requiere que la aplicación use el puerto 3001 y solo admite conexiones de este equipo. Tras cambiar el código, vuelve a arrancar la aplicación. Compilar necesita las dependencias de desarrollo: no instales con `--omit=dev`.

Abre <http://localhost:3001>.

## Configuración

| Variable | Valor predeterminado | Descripción |
|---|---|---|
| `HOST` | `127.0.0.1` | Dirección en la que escucha. Mientras no haya inicio de sesión solo se admiten `127.0.0.1`, `localhost` o `::1`; con otra, la aplicación no arranca |
| `PORT` | `3001` | Puerto de la aplicación |
| `DB_HOST` | `localhost` | Servidor de base de datos |
| `DB_PORT` | `3306` | Puerto de la base de datos |
| `DB_USER` | `root` | Usuario |
| `DB_PASSWORD` | vacío | Contraseña |
| `DB_NAME` | `relevamiento_app` | Nombre de la base. Si lo cambias, cámbialo también en el script SQL |

### Usuario de base de datos con permisos limitados

Recomendado en lugar de `root`. Ejecuta esto como administrador de la base, con una contraseña propia, y pon los mismos datos en `.env`:

```sql
CREATE USER 'relevamiento'@'localhost' IDENTIFIED BY 'pon-aqui-tu-contraseña';
GRANT SELECT, INSERT ON relevamiento_app.* TO 'relevamiento'@'localhost';
```

Las pruebas crean y borran bases, así que necesitan un usuario con más permisos.

## Seguridad

- Solo se atienden peticiones dirigidas a `localhost`, `127.0.0.1` o `[::1]`; las demás reciben `403`.
- Las respuestas incluyen cabeceras de seguridad. La política de contenido solo admite scripts propios, nunca en línea ni de otros sitios.

## Pruebas

```
npm test
```

Salvo las de `tests/seguridad.test.js`, necesitan la base de datos encendida y un usuario con permiso para crear y borrar bases. Usan una base propia, `relevamiento_app_test`, que **se borra y se vuelve a crear** en cada ejecución.

## Estructura

```
web/                 Frontend (React): pantallas, componentes y llamadas a la API
src/
  server.ts          Punto de entrada
  app.ts             Configuración de Express
  config/            Variables de entorno y conexión
  middlewares/       Protecciones comunes a las peticiones
  routes/            Qué URL llama a qué función
  controllers/       Leen la petición y responden
  validators/        Comprueban el formato de los datos recibidos
  services/          Reglas de negocio
  repositories/      Consultas SQL
  types/             Tipos del dominio
  utils/             Funciones de apoyo
dist/                Backend y frontend compilados (no se sube a git)
tests/               Pruebas de la API
consultas.js         Carga de empleados de ejemplo
relevamiento_app.sql Esquema de la base
```

## API

| Método y ruta | Descripción |
|---|---|
| `GET /obtenerEmpleados` | Lista de empleados |
| `GET /obtenerReporte/:empleado_id` | Actividades de un empleado con su turno |
| `POST /guardarTareaYTurno` | Guarda un array de asignaciones. Se guardan todas o ninguna |

Los datos inválidos reciben una respuesta `400` con el motivo. Las fechas usan `AAAA-MM-DD` y las horas `HH:MM`. Un turno puede terminar al día siguiente de empezar.

Ejemplo del cuerpo de `POST /guardarTareaYTurno`:

```json
[
  {
    "empleado_id": 1,
    "descripcion": "Probar el inicio de sesión",
    "fecha": "2026-11-27",
    "turno": { "fecha": "2026-11-30", "horario_inicio": "09:00", "horario_fin": "13:00" }
  }
]
```

## Limitaciones conocidas

Es un proyecto para uso local. **No debe publicarse en una red tal como está:**

- No tiene inicio de sesión ni permisos. Por eso solo funciona en el propio equipo.
- Los valores predeterminados usan `root` sin contraseña; conviene crear un usuario con permisos limitados (ver más arriba).
- No impide turnos duplicados o superpuestos.
- No permite crear, editar ni borrar empleados, actividades o turnos desde la interfaz.
- Las tablas `asistencias` y `reportes` existen, pero todavía no se usan.
