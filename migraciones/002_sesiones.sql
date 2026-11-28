-- Sesiones abiertas. Se guardan en la base para que sobrevivan a un reinicio y se puedan cerrar.
CREATE TABLE IF NOT EXISTS sesiones (
    id VARCHAR(128) NOT NULL,
    datos TEXT NOT NULL,
    expira BIGINT NOT NULL, -- Milisegundos desde 1970
    PRIMARY KEY (id),
    INDEX (expira)
) ENGINE=InnoDB;
