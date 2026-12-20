-- F6: solicitudes de compra, con su historial y la protección contra envíos repetidos.
-- Las cotizaciones del vendedor, el QR y los pagos llegan en F7.

CREATE TABLE orders (
    id                  UUID          PRIMARY KEY,
    -- Visible para el cliente y el vendedor. No da acceso al pedido.
    reference           VARCHAR(12)   NOT NULL CHECK (reference ~ '^SP-[2-9A-HJ-NP-Z]{5}$'),
    -- NULL: comprado como invitado. Sin borrado en cascada: el pedido sobrevive a la cuenta.
    customer_id         UUID          REFERENCES customers (id),
    -- SHA-256 del enlace privado; NULL si se revocó.
    access_token_hash   CHAR(64),
    access_expires_at   TIMESTAMPTZ   NOT NULL,
    status              VARCHAR(24)   NOT NULL CHECK (status IN ('PENDING_CONFIRMATION', 'PENDING_ACCEPTANCE',
        'CONFIRMED', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED', 'REFUNDED')),
    -- Cuándo vence si nadie avanza el pedido.
    expires_at          TIMESTAMPTZ,
    city                VARCHAR(80)   NOT NULL,
    contact_name        VARCHAR(120),
    contact_phone       VARCHAR(20),
    note                VARCHAR(500),
    -- Copia de la dirección elegida: editarla o borrarla en la cuenta no cambia el pedido.
    delivery_recipient  VARCHAR(120),
    delivery_address    VARCHAR(250),
    delivery_reference  VARCHAR(250),
    delivery_phone      VARCHAR(20),
    subtotal            NUMERIC(12,2) NOT NULL CHECK (subtotal > 0),
    -- Se acuerdan con el vendedor.
    shipping_amount     NUMERIC(12,2) CHECK (shipping_amount >= 0),
    total               NUMERIC(12,2),
    currency            CHAR(3)       NOT NULL DEFAULT 'BOB' CHECK (currency = 'BOB'),
    version             INTEGER       NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT orders_total_ck CHECK ((shipping_amount IS NULL AND total IS NULL)
        OR (shipping_amount IS NOT NULL AND total IS NOT NULL AND total = subtotal + shipping_amount)),
    CONSTRAINT orders_delivery_ck CHECK ((delivery_recipient IS NULL) = (delivery_address IS NULL))
);
CREATE UNIQUE INDEX orders_reference_uk ON orders (reference);
CREATE UNIQUE INDEX orders_access_token_uk ON orders (access_token_hash);
CREATE INDEX orders_customer_ix ON orders (customer_id, created_at DESC, id);
CREATE INDEX orders_status_ix ON orders (status, created_at DESC, id);
CREATE INDEX orders_expiry_ix ON orders (expires_at) WHERE status = 'PENDING_CONFIRMATION';

-- Lo que se pidió, tal como era ese día. Cambiar el producto o su precio no toca estas filas.
CREATE TABLE order_items (
    order_id      UUID          NOT NULL REFERENCES orders (id),
    position      INTEGER       NOT NULL CHECK (position >= 0),
    product_id    UUID          NOT NULL REFERENCES products (id),
    brand_id      UUID          NOT NULL REFERENCES brands (id),
    sku           VARCHAR(40)   NOT NULL,
    product_name  VARCHAR(120)  NOT NULL,
    brand_name    VARCHAR(80)   NOT NULL,
    net_content   VARCHAR(80),
    availability  VARCHAR(12)   NOT NULL CHECK (availability IN ('AVAILABLE', 'ON_REQUEST')),
    quantity      INTEGER       NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    unit_price    NUMERIC(12,2) NOT NULL CHECK (unit_price > 0),
    line_total    NUMERIC(12,2) NOT NULL,
    PRIMARY KEY (order_id, position),
    CONSTRAINT order_items_product_uk UNIQUE (order_id, product_id),
    CONSTRAINT order_items_total_ck CHECK (line_total = quantity * unit_price)
);
CREATE INDEX order_items_product_ix ON order_items (product_id);
CREATE INDEX order_items_brand_ix ON order_items (brand_id);

CREATE TABLE order_status_history (
    id          BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    UUID        NOT NULL REFERENCES orders (id),
    from_status VARCHAR(24),
    to_status   VARCHAR(24) NOT NULL,
    actor_type  VARCHAR(10) NOT NULL CHECK (actor_type IN ('ADMIN', 'CUSTOMER', 'GUEST', 'SYSTEM')),
    actor_id    UUID,
    reason      VARCHAR(300),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT order_status_history_actor_ck CHECK ((actor_id IS NOT NULL) = (actor_type IN ('ADMIN', 'CUSTOMER')))
);
CREATE INDEX order_status_history_order_ix ON order_status_history (order_id, id);

-- Un mismo intento de envío crea un solo pedido. La respuesta se guarda cifrada un tiempo corto, para poder
-- repetirla; la fila queda después, y así una clave usada nunca crea otro pedido.
CREATE TABLE order_idempotency (
    key_hash            CHAR(64)    PRIMARY KEY,
    request_hash        CHAR(64)    NOT NULL,
    -- Se comprueba al confirmar: la clave se reserva antes de crear el pedido.
    order_id            UUID        NOT NULL REFERENCES orders (id) DEFERRABLE INITIALLY DEFERRED,
    response_ciphertext BYTEA,
    expires_at          TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX order_idempotency_expiry_ix ON order_idempotency (expires_at) WHERE response_ciphertext IS NOT NULL;
CREATE INDEX order_idempotency_order_ix ON order_idempotency (order_id);

-- El usuario runtime no reescribe lo pedido ni su historial.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saludplena_app') THEN
        REVOKE UPDATE, DELETE ON order_items, order_status_history FROM saludplena_app;
        REVOKE DELETE ON orders, order_idempotency FROM saludplena_app;
    END IF;
END
$$;
