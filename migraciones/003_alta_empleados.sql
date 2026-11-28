-- Alta y baja de empleados. Se puede ejecutar más de una vez.
-- Usa "ADD COLUMN IF NOT EXISTS", propio de MariaDB. En MySQL, quita "IF NOT EXISTS" de esa línea.

-- La baja no borra nada: el historial se conserva
ALTER TABLE empleados ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;

-- Códigos de un solo uso para que cada empleado cree o restablezca su cuenta
CREATE TABLE IF NOT EXISTS activaciones (
    empleado_id BIGINT NOT NULL,
    codigo_hash CHAR(64) NOT NULL,
    expira BIGINT NOT NULL, -- Milisegundos desde 1970
    PRIMARY KEY (empleado_id),
    UNIQUE (codigo_hash),
    FOREIGN KEY (empleado_id) REFERENCES empleados(id)
) ENGINE=InnoDB;
