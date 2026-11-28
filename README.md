# Asignación de actividades y turnos

Aplicación web para asignar actividades y turnos a empleados y consultar lo asignado a cada persona.

## Funcionalidades

- Entrar con usuario y contraseña, con dos roles: administrador y empleado.
- Dar de alta, editar, dar de baja y reactivar empleados. La baja conserva el historial.
- Cada empleado crea su cuenta con un código de un solo uso que le entrega el administrador (vale 48 horas). Un código nuevo sirve también para restablecer la contraseña, pero la anterior vale hasta que se use: para cortar el acceso de inmediato, da de baja y reactiva.
- El DNI se guarda sin puntos ni espacios y en mayúsculas.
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

En una base creada antes de existir el inicio de sesión, no importes el script completo: sigue "Actualizar una base existente".

Después crea la cuenta del administrador:

```
npm run crear-admin
```

Pide el usuario y la contraseña (de 12 caracteres como mínimo, no se muestra al escribirla). Necesita una terminal interactiva, como PowerShell o CMD.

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

### Actualizar una base existente

Haz antes una copia de seguridad. Después importa en tu base, en orden, los archivos de `migraciones/` (en phpMyAdmin: elige la base y usa **Importar**), o desde CMD:

```
mysql -u root -p relevamiento_app < migraciones/001_usuarios.sql
mysql -u root -p relevamiento_app < migraciones/002_sesiones.sql
mysql -u root -p relevamiento_app < migraciones/003_alta_empleados.sql
```

No borran datos. La `003` añade la columna `activo` a `empleados` y usa una sintaxis de MariaDB: en MySQL, quita `IF NOT EXISTS` de su `ALTER TABLE`. Si usas el usuario de base limitado, ejecuta además los `GRANT` nuevos de la sección anterior.

## Configuración

| Variable | Valor predeterminado | Descripción |
|---|---|---|
| `HOST` | `127.0.0.1` | Dirección en la que escucha. Mientras no haya HTTPS solo se admiten `127.0.0.1`, `localhost` o `::1`; con otra, la aplicación no arranca |
| `SESSION_SECRET` | aleatorio en cada arranque | Clave que firma las sesiones. Sin definir, al reiniciar hay que volver a entrar |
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
GRANT UPDATE ON relevamiento_app.empleados TO 'relevamiento'@'localhost';
GRANT UPDATE ON relevamiento_app.usuarios TO 'relevamiento'@'localhost';
GRANT UPDATE, DELETE ON relevamiento_app.sesiones TO 'relevamiento'@'localhost';
GRANT UPDATE, DELETE ON relevamiento_app.activaciones TO 'relevamiento'@'localhost';
```

Las pruebas crean y borran bases, así que necesitan un usuario con más permisos.

## Seguridad

- Las contraseñas se guardan con `scrypt`; nunca en claro.
- La sesión va en una cookie `HttpOnly` y `SameSite=Strict`. Caduca tras 30 minutos sin uso y, como máximo, a las 8 horas.
- Las peticiones que modifican datos necesitan el token de la sesión en la cabecera `X-CSRF-Token`.
- Tras 5 intentos fallidos con un usuario (o 20 desde un equipo) hay que esperar 15 minutos.
- Del código de activación solo se guarda su huella. Cambiar la contraseña o dar de baja cierra las sesiones abiertas. Tras 10 activaciones fallidas desde un equipo hay que esperar 15 minutos.
- Los permisos se comprueban en el servidor. El administrador gestiona todo; un empleado solo puede consultar su propio reporte.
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
  middlewares/       Seguridad, sesión y permisos
  scripts/           Tareas de consola (crear el administrador)
  routes/            Qué URL llama a qué función
  controllers/       Leen la petición y responden
  validators/        Comprueban el formato de los datos recibidos
  services/          Reglas de negocio
  repositories/      Consultas SQL
  types/             Tipos del dominio
  utils/             Funciones de apoyo
dist/                Backend y frontend compilados (no se sube a git)
tests/               Pruebas de la API
migraciones/         Cambios para bases ya creadas
consultas.js         Carga de empleados de ejemplo
relevamiento_app.sql Esquema de la base
```

## API

| Método y ruta | Quién | Descripción |
|---|---|---|
| `POST /sesion` | Cualquiera | Entra con `{ "usuario", "contrasena" }`. Responde `{ usuario, rol, empleado_id, csrf }` |
| `GET /sesion` | Con sesión | Datos de la sesión actual, con el mismo formato |
| `DELETE /sesion` | Con sesión | Cierra la sesión. Responde `204` |
| `POST /activacion` | Cualquiera, con un código | `{ "codigo", "usuario", "contrasena" }`. Crea o restablece la cuenta del empleado |
| `GET /empleados` | Administrador | Fichas completas, incluidas las bajas, con `activo` y `usuario` |
| `POST /empleados` | Administrador | Alta con `nombre`, `apellido`, `dni`, `puesto`, `fecha_ingreso`, `horario_entrada` y `horario_salida`. Responde `201` con `{ id, codigo, vence }` |
| `PUT /empleados/:empleado_id` | Administrador | Edita la ficha, con los mismos campos |
| `PUT /empleados/:empleado_id/activo` | Administrador | `{ "activo": false }` da de baja; `true` reactiva |
| `POST /empleados/:empleado_id/codigo` | Administrador | Código nuevo, que anula el anterior. Responde `201` con `{ codigo, vence }` |
| `GET /obtenerEmpleados` | Administrador | Empleados activos, para asignar |
| `GET /obtenerReporte/:empleado_id` | Administrador, o el propio empleado | Actividades de un empleado con su turno |
| `POST /guardarTareaYTurno` | Administrador | Guarda un array de asignaciones. Se guardan todas o ninguna |

Sin sesión se responde `401`, sin permiso `403`, si en la gestión de empleados el empleado no existe `404` y con demasiados intentos `429`. Las peticiones con sesión que modifican datos exigen la cabecera `X-CSRF-Token` con el valor `csrf` de la sesión.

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

**No debe publicarse en internet todavía:**

- Falta HTTPS. Por eso solo funciona en el propio equipo.
- Los valores predeterminados usan `root` sin contraseña; conviene crear un usuario con permisos limitados (ver más arriba).
- No se pueden editar ni borrar actividades o turnos.
- El administrador no puede cambiar ni recuperar su contraseña desde la aplicación. El empleado la restablece con un código nuevo.
- El empleado todavía no ve sus turnos ni actividades.
- El límite de intentos se guarda en memoria: se reinicia al reiniciar la aplicación.
- Pendiente antes de abrirla a internet, además de HTTPS: limitar las comprobaciones de contraseña simultáneas y los intentos en total y por cuenta; configurar `trust proxy`; cookie siempre `Secure`; exigir `SESSION_SECRET`; lista configurable de nombres y orígenes admitidos; y registrar quién falla al entrar.
- No impide turnos duplicados o superpuestos.
- Las tablas `asistencias` y `reportes` existen, pero todavía no se usan.
