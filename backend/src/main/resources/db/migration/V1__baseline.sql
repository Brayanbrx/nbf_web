-- Línea base del esquema (F1). La aplica el job `migration` con el usuario DDL.
-- pg_trgm y unaccent son extensiones "trusted" en PostgreSQL 13+: las puede crear el dueño de la base.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Tabla técnica mínima: permite comprobar la conexión del usuario runtime sin tocar datos de negocio.
CREATE TABLE app_info (
    key        VARCHAR(64)  PRIMARY KEY,
    value      VARCHAR(255) NOT NULL,
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

INSERT INTO app_info (key, value) VALUES ('schema_baseline', '1');
