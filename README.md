# Asignación de actividades y turnos

Aplicación web para asignar actividades y turnos a empleados y consultar lo asignado a cada persona.

## Funcionalidades

- Entrar con usuario y contraseña, con dos roles: administrador y empleado.
- Dar de alta, editar, dar de baja y reactivar empleados. La baja conserva el historial.
- Cada empleado crea su cuenta con un código de un solo uso que le entrega el administrador (vale 48 horas). Un código nuevo sirve también para restablecer la contraseña, pero la anterior vale hasta que se use: para cortar el acceso de inmediato, da de baja y reactiva.
- El DNI se guarda sin puntos ni espacios y en mayúsculas.
- Asignar una actividad y un turno a uno o varios empleados a la vez.
- Ver el listado de empleados.
- Resumen para el administrador, con gráficos de horas registradas y asignadas, tareas y asistencia por empleado y periodo.
- Consultar el reporte de actividades y turnos de un empleado, separado en pendientes y hechas, corregirlas y borrarlas.
- Cada empleado ve sus turnos y actividades y marca las hechas. Puede deshacerlo el mismo día.
- Cada empleado ve sus horas registradas y asignadas de la semana y del mes.
- Cada empleado registra su entrada y salida, con la hora del servidor de base de datos. El administrador corrige los registros. Una entrada sin salida durante 16 horas queda pendiente de corrección. No se registra la ubicación.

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
mysql -u root -p relevamiento_app < migraciones/004_tareas_y_asistencia.sql
```

La `003` y la `004` usan sintaxis de MariaDB: en MySQL, quita `IF NOT EXISTS` e `IF EXISTS` de sus `ALTER TABLE`. La `004` sustituye columnas de `asistencias`, que hasta ahora no se usaba: si tuviera filas, la migración se detiene sin cambiarla. Si usas el usuario de base limitado, ejecuta además los `GRANT` nuevos de la sección anterior.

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
| `DB_SSL` | `false` | Con `true`, cifra la conexión con la base y comprueba su certificado. Lo exigen bases remotas como TiDB Cloud |
| `MODO_DEMO` | `false` | Con `true`, modo de demostración pública (ver "Demostración pública") |
| `DB_TIME_ZONE` | vacío | Zona horaria de la sesión de base de datos, por ejemplo `-03:00` (Argentina). Vacía, la del servidor de base de datos |
| `DOMINIOS_PUBLICOS` | vacío | Solo para publicar tras un proxy con HTTPS: dominios admitidos, separados por comas y sin `https://`. Activa `trust proxy`, HSTS y la cookie `Secure`, y exige `SESSION_SECRET` de 32 caracteres como mínimo |

### Usuario de base de datos con permisos limitados

Recomendado en lugar de `root`. Ejecuta esto como administrador de la base, con una contraseña propia, y pon los mismos datos en `.env`:

```sql
CREATE USER 'relevamiento'@'localhost' IDENTIFIED BY 'pon-aqui-tu-contraseña';
GRANT SELECT, INSERT ON relevamiento_app.* TO 'relevamiento'@'localhost';
GRANT UPDATE ON relevamiento_app.empleados TO 'relevamiento'@'localhost';
GRANT UPDATE ON relevamiento_app.usuarios TO 'relevamiento'@'localhost';
GRANT UPDATE, DELETE ON relevamiento_app.actividades TO 'relevamiento'@'localhost';
GRANT UPDATE, DELETE ON relevamiento_app.turnos TO 'relevamiento'@'localhost';
GRANT UPDATE ON relevamiento_app.asistencias TO 'relevamiento'@'localhost';
GRANT UPDATE, DELETE ON relevamiento_app.sesiones TO 'relevamiento'@'localhost';
GRANT UPDATE, DELETE ON relevamiento_app.activaciones TO 'relevamiento'@'localhost';
```

Las pruebas crean y borran bases, así que necesitan un usuario con más permisos.

## Demostración pública

Con `MODO_DEMO=true`:

- La pantalla de entrada ofrece dos cuentas compartidas (administrador y empleado), definidas en `src/config/demo.ts`.
- Responden `403` la baja o reactivación de empleados, la generación de códigos y la activación de cuentas.
- Se limitan por equipo las entradas (30) y los cambios (100) cada 15 minutos, y cada envío a 20 asignaciones con descripciones de 500 caracteres.
- No se admiten altas por encima de 500 actividades o 30 empleados. Las altas de cada tipo van de una en una: si coinciden, las demás reciben `409`.

`node dist/scripts/restaurarDemo.js` (tras compilar) **borra todos los datos** de la base configurada y carga datos ficticios. Solo funciona con `MODO_DEMO=true` y si la base está vacía o solo tiene las cuentas de la demostración. El workflow `.github/workflows/restaurar-demo.yml` lo ejecuta una vez al día; necesita los secretos `DB_HOST`, `DB_USER` y `DB_PASSWORD`, y GitHub solo programa los de la rama principal.

La publicación usa Vercel (`app.js` y `vercel.json`) y TiDB Cloud, con `DB_SSL=true`, `DB_TIME_ZONE`, `DOMINIOS_PUBLICOS`, `SESSION_SECRET` y `MODO_DEMO=true`.

## Seguridad

- Las contraseñas se guardan con `scrypt`; nunca en claro.
- La sesión va en una cookie `HttpOnly` y `SameSite=Strict`. Caduca tras 30 minutos sin uso y, como máximo, a las 8 horas.
- Las peticiones que modifican datos necesitan el token de la sesión en la cabecera `X-CSRF-Token`.
- Tras 5 intentos fallidos con un usuario (o 20 desde un equipo) hay que esperar 15 minutos.
- Del código de activación solo se guarda su huella. Cambiar la contraseña o dar de baja cierra las sesiones abiertas. Tras 10 activaciones fallidas desde un equipo hay que esperar 15 minutos.
- Los permisos se comprueban en el servidor. El administrador gestiona todo; un empleado solo ve y marca lo suyo, identificado por su sesión.
- Solo se atienden peticiones dirigidas a `localhost`, `127.0.0.1`, `[::1]` o un dominio de `DOMINIOS_PUBLICOS`; las demás reciben `403`.
- Las respuestas incluyen cabeceras de seguridad. La política de contenido solo admite scripts propios, nunca en línea ni de otros sitios.

## Pruebas

```
npm test
```

Salvo las de `tests/seguridad.test.js`, necesitan la base de datos encendida y un usuario con permiso para crear y borrar bases. Usan una base propia, `relevamiento_app_test`, que **se borra y se vuelve a crear** en cada ejecución.

Si `DB_HOST` no es local, las pruebas que preparan esa base se niegan a ejecutarse, salvo con `PRUEBAS_REMOTAS=si`. Varias usan funciones que TiDB no tiene, como los triggers.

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
| `GET /demo` | Cualquiera, solo con `MODO_DEMO` | Cuentas de la demostración: array de `{ rol, usuario, contrasena }`. Sin el modo, `404` |
| `POST /sesion` | Cualquiera | Entra con `{ "usuario", "contrasena" }`. Responde `{ usuario, rol, empleado_id, csrf }` |
| `GET /sesion` | Con sesión | Datos de la sesión actual, con el mismo formato |
| `DELETE /sesion` | Con sesión | Cierra la sesión. Responde `204` |
| `POST /activacion` | Cualquiera, con un código | `{ "codigo", "usuario", "contrasena" }`. Crea o restablece la cuenta del empleado |
| `GET /empleados` | Administrador | Fichas completas, incluidas las bajas, con `activo` y `usuario` |
| `POST /empleados` | Administrador | Alta con `nombre`, `apellido`, `dni`, `puesto`, `fecha_ingreso`, `horario_entrada` y `horario_salida`. Responde `201` con `{ id, codigo, vence }` |
| `PUT /empleados/:empleado_id` | Administrador | Edita la ficha, con los mismos campos |
| `PUT /empleados/:empleado_id/activo` | Administrador | `{ "activo": false }` da de baja; `true` reactiva |
| `POST /empleados/:empleado_id/codigo` | Administrador | Código nuevo, que anula el anterior. Responde `201` con `{ codigo, vence }` |
| `PUT /actividades/:actividad_id` | Administrador | Corrige `{ descripcion, turno: { fecha, horario_inicio, horario_fin } }` |
| `PUT /actividades/:actividad_id/pendiente` | Administrador | Quita la marca de hecha |
| `DELETE /actividades/:actividad_id` | Administrador | Borra la actividad y su turno. No se puede deshacer |
| `GET /empleados/:empleado_id/asistencias` | Administrador | Últimos 30 registros |
| `PUT /asistencias/:asistencia_id` | Administrador | Corrige `{ "entrada": "AAAA-MM-DD HH:MM", "salida": "..." o null }`, sin horas futuras ni solapes. Con `anterior` (los valores que se veían), responde `409` si el registro cambió |
| `GET /mis/actividades` | Empleado | Sus actividades, con `completada_en` y `puede_deshacer` |
| `PUT /mis/actividades/:actividad_id/hecha` | Empleado | `{ "hecha": true }` o `false` |
| `GET /mis/asistencias` | Empleado | Sus últimos 30 registros |
| `GET /mis/estadisticas?desde&hasta` | Empleado | Sus cifras del periodo, con los campos de "Cómo se calcula el resumen" |
| `POST /mis/asistencias/entrada` y `/salida` | Empleado | Registran la hora actual |
| `GET /estadisticas?desde&hasta&empleado_id` | Administrador | Cifras por empleado de un periodo de hasta 366 días; `empleado_id` es opcional |
| `GET /estadisticas/empleados` | Administrador | `id`, `nombre`, `apellido` y `activo` de todos, para filtrar el resumen |
| `GET /obtenerEmpleados` | Administrador | Empleados activos, para asignar |
| `GET /obtenerReporte/:empleado_id` | Administrador, o el propio empleado | Actividades de un empleado con su turno |
| `POST /guardarTareaYTurno` | Administrador | Guarda un array de asignaciones. Se guardan todas o ninguna |

Sin sesión se responde `401`, sin permiso `403`, si en la gestión de empleados o en el resumen el empleado no existe `404` y con demasiados intentos `429`. Las peticiones con sesión que modifican datos exigen la cabecera `X-CSRF-Token` con el valor `csrf` de la sesión.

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

### Cómo se calcula el resumen

`GET /estadisticas` devuelve un array con `id`, `nombre`, `apellido`, `activo` y estas cifras. Incluye a los empleados activos y a las bajas con datos en el periodo; una baja pedida con `empleado_id` aparece aunque no los tenga.

| Campo | Qué cuenta |
|---|---|
| `minutos_registrados` | Jornadas con salida, en el día de su entrada |
| `minutos_asignados` | Turnos del periodo, también los futuros. El tiempo repetido o superpuesto cuenta una vez; con inicio igual a fin, cero. El que cruza la medianoche es del día en que empieza |
| `tareas_hechas`, `tareas_vencidas`, `tareas_en_plazo`, `tareas_sin_turno` | Tareas según la fecha de su turno o, si no tienen, la de registro. Las tres últimas son pendientes |
| `tareas_anteriores`, `tareas_posteriores` | Tareas, hechas o no, cuya fecha queda antes o después del periodo |
| `dias_con_registro`, `dias_sin_registro` | Días con turnos terminados, según haya o no una entrada desde 4 horas antes del inicio hasta el fin de alguno |
| `jornadas_por_corregir` | Entradas sin salida desde hace 16 horas o más |

## Limitaciones conocidas

**Una instalación con datos reales no debe publicarse en internet todavía.** Solo está prevista la demostración, con datos ficticios.

- La aplicación no ofrece HTTPS por sí misma: `server.js` solo escucha en el propio equipo. En internet solo funciona tras un proxy con HTTPS (ver "Demostración pública").
- Los valores predeterminados usan `root` sin contraseña; conviene crear un usuario con permisos limitados (ver más arriba).
- No hay historial de correcciones: no queda constancia de qué se cambió ni de quién lo hizo, solo una línea en la consola.
- Los registros de asistencia no se pueden borrar y solo se muestran los 30 últimos.
- Editar una actividad conserva su marca de hecha; se quita con "Volver a pendiente".
- Las horas dependen de `DB_TIME_ZONE` o, sin ella, de la zona horaria del servidor de base de datos.
- El administrador no puede cambiar ni recuperar su contraseña desde la aplicación. El empleado la restablece con un código nuevo.
- El límite de intentos se guarda en memoria: se reinicia al reiniciar la aplicación.
- Pendiente antes de abrirla a internet: limitar las comprobaciones de contraseña simultáneas y los intentos en total y por cuenta (en Vercel, además, cada instancia lleva su propia cuenta de intentos), y registrar quién falla al entrar.
- No impide turnos duplicados o superpuestos.
- El resumen no distingue ausencias justificadas: no hay vacaciones, festivos ni licencias. Los turnos de quien está de baja siguen contando, y borrar o corregir datos cambia las cifras de periodos pasados.
- La tabla `reportes` existe, pero todavía no se usa.

## Licencia

MIT. Consulta el archivo [LICENSE](LICENSE).
