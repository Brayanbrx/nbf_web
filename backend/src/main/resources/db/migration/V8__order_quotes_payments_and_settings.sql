-- F7: cotización del vendedor, pago y reglas de los pedidos que se cambian desde el panel.

CREATE TABLE order_settings (
    -- Una sola fila: las reglas son las mismas para todas las marcas.
    id             SMALLINT    PRIMARY KEY CHECK (id = 1),
    request_hours  INTEGER     NOT NULL DEFAULT 72 CHECK (request_hours BETWEEN 1 AND 720),
    quote_hours    INTEGER     NOT NULL DEFAULT 24 CHECK (quote_hours BETWEEN 1 AND 720),
    payment_hours  INTEGER     NOT NULL DEFAULT 48 CHECK (payment_hours BETWEEN 1 AND 720),
    access_days    INTEGER     NOT NULL DEFAULT 7  CHECK (access_days BETWEEN 1 AND 90),
    max_quantity   INTEGER     NOT NULL DEFAULT 99 CHECK (max_quantity BETWEEN 1 AND 999),
    max_products   INTEGER     NOT NULL DEFAULT 30 CHECK (max_products BETWEEN 1 AND 100),
    name_required  BOOLEAN     NOT NULL DEFAULT FALSE,
    phone_required BOOLEAN     NOT NULL DEFAULT FALSE,
    -- QR de cobro vigente. Privado: solo lo entrega el backend.
    qr_asset_id    UUID        REFERENCES media_assets (id),
    version        INTEGER     NOT NULL DEFAULT 0,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO order_settings (id) VALUES (1);

-- El límite por producto ahora es un ajuste; aquí queda solo el máximo que admite.
ALTER TABLE order_items DROP CONSTRAINT order_items_quantity_check;
ALTER TABLE order_items ADD CONSTRAINT order_items_quantity_check CHECK (quantity BETWEEN 1 AND 999);

-- Cada propuesta del vendedor es una revisión nueva: las anteriores no se modifican.
CREATE TABLE order_quotes (
    id              UUID          PRIMARY KEY,
    order_id        UUID          NOT NULL REFERENCES orders (id),
    revision        INTEGER       NOT NULL CHECK (revision > 0),
    subtotal        NUMERIC(12,2) NOT NULL CHECK (subtotal > 0),
    shipping_amount NUMERIC(12,2) NOT NULL CHECK (shipping_amount >= 0),
    total           NUMERIC(12,2) NOT NULL,
    currency        CHAR(3)       NOT NULL DEFAULT 'BOB' CHECK (currency = 'BOB'),
    -- Mensaje del vendedor para el cliente.
    message         VARCHAR(500),
    -- El QR con el que se pagará, aunque después cambie el de los ajustes.
    qr_asset_id     UUID          NOT NULL REFERENCES media_assets (id),
    expires_at      TIMESTAMPTZ   NOT NULL,
    created_by      UUID          NOT NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    accepted_at     TIMESTAMPTZ,
    -- Se reemplazó por otra revisión.
    replaced_at     TIMESTAMPTZ,
    CONSTRAINT order_quotes_revision_uk UNIQUE (order_id, revision),
    CONSTRAINT order_quotes_total_ck CHECK (total = subtotal + shipping_amount)
);
CREATE UNIQUE INDEX order_quotes_current_uk ON order_quotes (order_id) WHERE replaced_at IS NULL;
CREATE INDEX order_quotes_qr_ix ON order_quotes (qr_asset_id);

CREATE TABLE order_quote_items (
    quote_id      UUID          NOT NULL REFERENCES order_quotes (id),
    position      INTEGER       NOT NULL CHECK (position >= 0),
    product_id    UUID          NOT NULL REFERENCES products (id),
    brand_id      UUID          NOT NULL REFERENCES brands (id),
    sku           VARCHAR(40)   NOT NULL,
    product_name  VARCHAR(120)  NOT NULL,
    brand_name    VARCHAR(80)   NOT NULL,
    net_content   VARCHAR(80),
    availability  VARCHAR(12)   NOT NULL CHECK (availability IN ('AVAILABLE', 'ON_REQUEST')),
    quantity      INTEGER       NOT NULL CHECK (quantity BETWEEN 1 AND 999),
    unit_price    NUMERIC(12,2) NOT NULL CHECK (unit_price > 0),
    line_total    NUMERIC(12,2) NOT NULL,
    PRIMARY KEY (quote_id, position),
    CONSTRAINT order_quote_items_product_uk UNIQUE (quote_id, product_id),
    CONSTRAINT order_quote_items_total_ck CHECK (line_total = quantity * unit_price)
);
CREATE INDEX order_quote_items_product_ix ON order_quote_items (product_id);

-- Movimientos verificados a mano en el banco: un abono completo y, si hace falta, una devolución completa.
CREATE TABLE payments (
    id             UUID          PRIMARY KEY,
    order_id       UUID          NOT NULL REFERENCES orders (id),
    kind           VARCHAR(8)    NOT NULL CHECK (kind IN ('PAYMENT', 'REFUND')),
    amount         NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    currency       CHAR(3)       NOT NULL DEFAULT 'BOB' CHECK (currency = 'BOB'),
    bank_reference VARCHAR(80),
    note           VARCHAR(300),
    recorded_by    UUID          NOT NULL REFERENCES users (id),
    recorded_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT payments_one_of_each_uk UNIQUE (order_id, kind),
    CONSTRAINT payments_refund_note_ck CHECK (kind = 'PAYMENT' OR note IS NOT NULL)
);

DROP INDEX orders_expiry_ix;
CREATE INDEX orders_expiry_ix ON orders (expires_at)
    WHERE status IN ('PENDING_CONFIRMATION', 'PENDING_ACCEPTANCE');

-- El usuario runtime no reescribe cotizaciones ni pagos: solo marca una revisión como aceptada o reemplazada.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saludplena_app') THEN
        REVOKE UPDATE, DELETE ON order_quotes, order_quote_items, payments FROM saludplena_app;
        GRANT UPDATE (accepted_at, replaced_at) ON order_quotes TO saludplena_app;
        REVOKE INSERT, DELETE ON order_settings FROM saludplena_app;
    END IF;
END
$$;
