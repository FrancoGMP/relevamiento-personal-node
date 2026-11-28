-- Cuentas de acceso. Para una base creada antes de existir el inicio de sesión.
-- No modifica las tablas ni los datos existentes.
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
) ENGINE=InnoDB;
