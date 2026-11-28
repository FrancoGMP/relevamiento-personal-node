# Asignación de actividades y turnos

Aplicación web para asignar actividades y turnos a empleados y consultar lo asignado a cada persona.

## Funcionalidades

- Asignar una actividad y un turno a uno o varios empleados a la vez.
- Ver el listado de empleados.
- Consultar el reporte de actividades y turnos de un empleado.

## Tecnologías

- Node.js y Express
- MySQL o MariaDB (por ejemplo, la incluida en XAMPP), mediante `mysql2`
- HTML y JavaScript sin framework, con Materialize desde CDN (requiere internet)

## Requisitos

- Node.js 20.12 o superior (probado con la versión 24)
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
   node consultas.js
   ```

## Uso

```
npm start
```

Abre <http://localhost:3001>.

## Configuración

| Variable | Valor predeterminado | Descripción |
|---|---|---|
| `HOST` | `127.0.0.1` | Dirección en la que escucha. El valor predeterminado solo admite conexiones de este equipo |
| `PORT` | `3001` | Puerto de la aplicación |
| `DB_HOST` | `localhost` | Servidor de base de datos |
| `DB_PORT` | `3306` | Puerto de la base de datos |
| `DB_USER` | `root` | Usuario |
| `DB_PASSWORD` | vacío | Contraseña |
| `DB_NAME` | `relevamiento_app` | Nombre de la base. Si lo cambias, cámbialo también en el script SQL |

## Pruebas

```
npm test
```

Necesitan la base de datos encendida y un usuario con permiso para crear y borrar bases. Usan una base propia, `relevamiento_app_test`, que **se borra y se vuelve a crear** en cada ejecución.

## Estructura

```
public/              Páginas y scripts del navegador
src/
  server.js          Punto de entrada
  app.js             Configuración de Express
  config/            Variables de entorno y conexión
  routes/            Qué URL llama a qué función
  controllers/       Leen la petición y responden
  validators/        Comprueban el formato de los datos recibidos
  services/          Reglas de negocio
  repositories/      Consultas SQL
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

- No tiene inicio de sesión ni permisos. Por eso, de forma predeterminada, solo escucha en el propio equipo.
- Los valores predeterminados usan `root` sin contraseña; en otro entorno, crea un usuario con permisos limitados.
- No impide turnos duplicados o superpuestos.
- No permite crear, editar ni borrar empleados, actividades o turnos desde la interfaz.
- Las tablas `asistencias` y `reportes` existen, pero todavía no se usan.
