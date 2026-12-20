-- F9: respaldos. El panel solo registra solicitudes; las ejecuta el servicio ops con sus propias credenciales.

CREATE TABLE backup_settings (
    id             SMALLINT    PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    daily_enabled  BOOLEAN     NOT NULL DEFAULT TRUE,
    -- Hora de Bolivia.
    daily_at       TIME        NOT NULL DEFAULT '02:30',
    keep_daily     INTEGER     NOT NULL DEFAULT 7  CHECK (keep_daily BETWEEN 1 AND 60),
    keep_weekly    INTEGER     NOT NULL DEFAULT 4  CHECK (keep_weekly BETWEEN 0 AND 52),
    -- Los creados a mano y los previos a una restauración.
    keep_days      INTEGER     NOT NULL DEFAULT 30 CHECK (keep_days BETWEEN 1 AND 365),
    version        INTEGER     NOT NULL DEFAULT 0
);
INSERT INTO backup_settings DEFAULT VALUES;

-- Última señal de vida de ops. Aparte de los ajustes: cambia cada pocos segundos.
CREATE TABLE backup_worker (
    id      SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    seen_at TIMESTAMPTZ
);
INSERT INTO backup_worker DEFAULT VALUES;

CREATE TABLE backups (
    id                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    origin            VARCHAR(16)  NOT NULL CHECK (origin IN ('MANUAL', 'SCHEDULED', 'BEFORE_RESTORE')),
    status            VARCHAR(10)  NOT NULL DEFAULT 'REQUESTED'
                                   CHECK (status IN ('REQUESTED', 'RUNNING', 'READY', 'FAILED', 'DELETED')),
    requested_by      VARCHAR(50),
    requested_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    finished_at       TIMESTAMPTZ,
    file_name         VARCHAR(80)  UNIQUE,
    size_bytes        BIGINT,
    checksum          CHAR(64),
    schema_version    INTEGER,
    app_version       VARCHAR(80),
    -- Por qué falló o, si está listo, qué le falta.
    notice            TEXT,
    -- Cuándo llegó la copia cifrada fuera del servidor.
    copied_at         TIMESTAMPTZ,
    CHECK (status <> 'READY' OR (file_name IS NOT NULL AND size_bytes IS NOT NULL AND checksum IS NOT NULL))
);
-- Uno a la vez.
CREATE UNIQUE INDEX backups_active_uk ON backups ((TRUE)) WHERE status IN ('REQUESTED', 'RUNNING');
CREATE INDEX backups_requested_ix ON backups (requested_at DESC);

-- Pedir una restauración no la ejecuta: la hace en el servidor quien lo opera.
CREATE TABLE restore_requests (
    id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    backup_id    UUID         NOT NULL REFERENCES backups (id),
    status       VARCHAR(10)  NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'CANCELLED', 'DONE')),
    requested_by VARCHAR(50)  NOT NULL,
    requested_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ
);
CREATE UNIQUE INDEX restore_requests_open_uk ON restore_requests ((TRUE)) WHERE status = 'REQUESTED';

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saludplena_app') THEN
        REVOKE UPDATE, DELETE ON backups FROM saludplena_app;
        REVOKE DELETE ON restore_requests FROM saludplena_app;
        REVOKE INSERT, UPDATE, DELETE ON backup_worker FROM saludplena_app;
        REVOKE INSERT, DELETE ON backup_settings FROM saludplena_app;
    END IF;
END $$;
