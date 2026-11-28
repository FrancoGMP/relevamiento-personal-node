-- Tareas hechas y registro de asistencia. Se puede ejecutar más de una vez.
-- Sintaxis de MariaDB ("IF NOT EXISTS" / "IF EXISTS" en las columnas).

ALTER TABLE actividades ADD COLUMN IF NOT EXISTS completada_en DATETIME NULL;

-- La tabla asistencias no se usaba hasta ahora. Por si alguien la cargó a mano, si aún tiene
-- las columnas antiguas y filas, la migración se detiene aquí ("Subquery returns more than 1 row").
SET @antigua = (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'asistencias' AND column_name = 'hora_entrada');
SET @comprobacion = IF(@antigua > 0,
    'SELECT IF(COUNT(*) > 0, (SELECT 1 UNION SELECT 2), 0) FROM asistencias', 'SELECT 0');
PREPARE revisar FROM @comprobacion;
EXECUTE revisar;
DEALLOCATE PREPARE revisar;

-- Entrada y salida con fecha y hora: admite turnos que pasan la medianoche y salida pendiente.
ALTER TABLE asistencias
    ADD COLUMN IF NOT EXISTS entrada DATETIME NOT NULL,
    ADD COLUMN IF NOT EXISTS salida DATETIME NULL,
    DROP COLUMN IF EXISTS fecha,
    DROP COLUMN IF EXISTS hora_entrada,
    DROP COLUMN IF EXISTS hora_salida;

ALTER TABLE asistencias
    ADD CONSTRAINT IF NOT EXISTS salida_posterior CHECK (salida IS NULL OR salida >= entrada);
