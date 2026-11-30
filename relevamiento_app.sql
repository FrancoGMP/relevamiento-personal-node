CREATE DATABASE IF NOT EXISTS relevamiento_app;
USE relevamiento_app;

-- Tabla empleados
CREATE TABLE IF NOT EXISTS empleados (
    id BIGINT NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(255) NOT NULL,
    apellido VARCHAR(255) NOT NULL,
    dni VARCHAR(50) NOT NULL,
    puesto VARCHAR(255) NOT NULL,
    fecha_ingreso DATE NOT NULL,
    estado ENUM('no', 'trabajando') NOT NULL,
    horario_entrada TIME NOT NULL,
    horario_salida TIME NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE, -- La baja no borra el historial
    PRIMARY KEY (id),
    UNIQUE (dni)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- Tabla activaciones (códigos de un solo uso)
CREATE TABLE IF NOT EXISTS activaciones (
    empleado_id BIGINT NOT NULL,
    codigo_hash CHAR(64) NOT NULL,
    expira BIGINT NOT NULL, -- Milisegundos desde 1970
    PRIMARY KEY (empleado_id),
    UNIQUE (codigo_hash),
    FOREIGN KEY (empleado_id) REFERENCES empleados(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Tabla usuarios (cuentas de acceso)
CREATE TABLE IF NOT EXISTS usuarios (
    id BIGINT NOT NULL AUTO_INCREMENT,
    empleado_id BIGINT NULL, -- Vacío en las cuentas de administrador
    usuario VARCHAR(100) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    rol ENUM('administrador', 'empleado') NOT NULL DEFAULT 'empleado',
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE (usuario),
    UNIQUE (empleado_id),
    FOREIGN KEY (empleado_id) REFERENCES empleados(id),
    CHECK (rol <> 'empleado' OR empleado_id IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- Tabla sesiones
CREATE TABLE IF NOT EXISTS sesiones (
    id VARCHAR(128) NOT NULL,
    datos TEXT NOT NULL,
    expira BIGINT NOT NULL, -- Milisegundos desde 1970
    PRIMARY KEY (id),
    INDEX (expira)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Tabla turnos
CREATE TABLE IF NOT EXISTS turnos (
    id BIGINT NOT NULL AUTO_INCREMENT,
    empleado_id BIGINT NOT NULL,
    fecha DATE NOT NULL,
    horario_inicio TIME NOT NULL,
    horario_fin TIME NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (empleado_id) REFERENCES empleados(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- Tabla actividades
CREATE TABLE IF NOT EXISTS actividades (
    id BIGINT NOT NULL AUTO_INCREMENT,
    empleado_id BIGINT NOT NULL,
    descripcion TEXT NOT NULL,
    fecha DATE NOT NULL,
    turno_id BIGINT,
    completada_en DATETIME NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (empleado_id) REFERENCES empleados(id),
    FOREIGN KEY (turno_id) REFERENCES turnos(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- Tabla asistencias
CREATE TABLE IF NOT EXISTS asistencias (
    id BIGINT NOT NULL AUTO_INCREMENT,
    empleado_id BIGINT NOT NULL,
    entrada DATETIME NOT NULL,
    salida DATETIME NULL, -- Vacía mientras la jornada sigue abierta
    CONSTRAINT salida_posterior CHECK (salida IS NULL OR salida >= entrada),
    PRIMARY KEY (id),
    FOREIGN KEY (empleado_id) REFERENCES empleados(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- Tabla reportes
CREATE TABLE IF NOT EXISTS reportes (
    id BIGINT NOT NULL AUTO_INCREMENT,
    empleado_id BIGINT NOT NULL,
    periodo VARCHAR(255) NOT NULL,
    horas_trabajadas INT NOT NULL,
    incidencias TEXT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (empleado_id) REFERENCES empleados(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- Agregando índices para mejorar rendimiento
CREATE INDEX idx_empleado_id ON actividades (empleado_id);
CREATE INDEX idx_empleado_id_asistencias ON asistencias (empleado_id);
CREATE INDEX idx_empleado_id_reportes ON reportes (empleado_id);
CREATE INDEX idx_empleado_id_turnos ON turnos (empleado_id);
