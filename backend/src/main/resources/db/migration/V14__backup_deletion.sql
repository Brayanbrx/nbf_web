-- Eliminar un respaldo desde el panel: aquí solo se anota; el archivo lo borra el servicio ops.

ALTER TABLE backups
    ADD COLUMN delete_requested_at TIMESTAMPTZ,
    ADD COLUMN delete_requested_by VARCHAR(50);

INSERT INTO permissions (code, module, description, sort_order) VALUES
    ('backups.delete', 'Respaldos', 'Eliminar respaldos', 1305);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saludplena_app') THEN
        -- Solo estas dos columnas: el resto de la lista lo sigue escribiendo únicamente ops.
        GRANT UPDATE (delete_requested_at, delete_requested_by) ON backups TO saludplena_app;
    END IF;
END $$;
