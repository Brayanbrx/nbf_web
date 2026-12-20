-- F8.01. El Excel original no se conserva. Cada vista previa pertenece a su operador.
CREATE TABLE import_jobs (
    id UUID PRIMARY KEY,
    created_by UUID NOT NULL REFERENCES users (id),
    checksum CHAR(64) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PREVIEW' CHECK (status IN ('PREVIEW')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX import_jobs_expiry_ix ON import_jobs (expires_at);

CREATE TABLE import_rows (
    job_id UUID NOT NULL REFERENCES import_jobs (id) ON DELETE CASCADE,
    row_number INTEGER NOT NULL CHECK (row_number > 1),
    action VARCHAR(12) NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'UNCHANGED', 'ERROR')),
    brand TEXT NOT NULL,
    sku TEXT NOT NULL,
    name TEXT NOT NULL,
    currency VARCHAR(3),
    base_price NUMERIC(12,2),
    price NUMERIC(12,2),
    reason TEXT NOT NULL,
    -- Entradas y versión observada para revalidar al confirmar. No se devuelven en la API.
    source JSONB NOT NULL,
    product_id UUID,
    product_version INTEGER,
    PRIMARY KEY (job_id, row_number)
);
