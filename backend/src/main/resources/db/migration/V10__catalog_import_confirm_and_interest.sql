-- F8.02: confirmar una importación por lotes y cargar fotos. F8.03: interés de los visitantes, solo en totales.

ALTER TABLE import_jobs DROP CONSTRAINT import_jobs_status_check;
ALTER TABLE import_jobs ADD CONSTRAINT import_jobs_status_check CHECK (status IN ('PREVIEW', 'APPLYING', 'DONE'));
ALTER TABLE import_jobs ADD COLUMN kind VARCHAR(8) NOT NULL DEFAULT 'EXCEL' CHECK (kind IN ('EXCEL', 'PHOTOS'));
-- Las fotos se suben marca por marca: dos marcas pueden repetir un código.
ALTER TABLE import_jobs ADD COLUMN brand_id UUID REFERENCES brands (id);
ALTER TABLE import_jobs ADD CONSTRAINT import_jobs_brand_ck CHECK ((kind = 'PHOTOS') = (brand_id IS NOT NULL));

-- Sin resultado, la fila todavía no se guardó.
ALTER TABLE import_rows ADD COLUMN result VARCHAR(8) CHECK (result IN ('APPLIED', 'FAILED'));
ALTER TABLE import_rows ADD COLUMN failure TEXT;

CREATE TABLE import_photos (
    job_id       UUID        NOT NULL REFERENCES import_jobs (id) ON DELETE CASCADE,
    file_number  INTEGER     NOT NULL CHECK (file_number > 0),
    entry_name   TEXT        NOT NULL,
    product_id   UUID,
    product_name TEXT,
    -- 1 es la foto principal.
    position     INTEGER,
    action       VARCHAR(8)  NOT NULL CHECK (action IN ('ADD', 'REPLACE', 'ERROR')),
    reason       TEXT        NOT NULL,
    result       VARCHAR(8)  CHECK (result IN ('APPLIED', 'FAILED')),
    failure      TEXT,
    PRIMARY KEY (job_id, file_number)
);

-- Totales por día. No guardan quién, desde dónde ni con qué dispositivo.
CREATE TABLE search_misses (
    day  DATE        NOT NULL,
    term VARCHAR(60) NOT NULL,
    hits INTEGER     NOT NULL DEFAULT 1 CHECK (hits > 0),
    PRIMARY KEY (day, term)
);
CREATE TABLE whatsapp_clicks (
    day   DATE        NOT NULL,
    place VARCHAR(12) NOT NULL CHECK (place IN ('ORDER', 'CART', 'CONTACT', 'HELP', 'OTHER')),
    hits  INTEGER     NOT NULL DEFAULT 1 CHECK (hits > 0),
    PRIMARY KEY (day, place)
);
