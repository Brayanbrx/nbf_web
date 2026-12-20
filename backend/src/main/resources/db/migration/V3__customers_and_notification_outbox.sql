-- F2.06: cuentas voluntarias de clientes y correo transaccional con reintentos.
-- Ningún visitante está obligado a tener una fila aquí: comprar como invitado no usa estas tablas.

CREATE TABLE customers (
    id                UUID         PRIMARY KEY,
    name              VARCHAR(120) NOT NULL,
    email             VARCHAR(254) NOT NULL,
    password_hash     VARCHAR(255) NOT NULL,
    phone             VARCHAR(20),
    status            VARCHAR(24)  NOT NULL
        CHECK (status IN ('PENDING_VERIFICATION', 'ACTIVE', 'DISABLED')),
    email_verified_at TIMESTAMPTZ,
    auth_version      INTEGER      NOT NULL DEFAULT 0,
    version           INTEGER      NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT customers_email_ck CHECK (email = lower(email)),
    CONSTRAINT customers_active_verified_ck CHECK (status <> 'ACTIVE' OR email_verified_at IS NOT NULL)
);
CREATE UNIQUE INDEX customers_email_uk ON customers (email);

CREATE TABLE customer_addresses (
    id           UUID         PRIMARY KEY,
    customer_id  UUID         NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
    label        VARCHAR(40)  NOT NULL,
    recipient    VARCHAR(120) NOT NULL,
    city         VARCHAR(80)  NOT NULL,
    address_line VARCHAR(250) NOT NULL,
    reference    VARCHAR(250),
    phone        VARCHAR(20),
    is_default   BOOLEAN      NOT NULL DEFAULT FALSE,
    version      INTEGER      NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX customer_addresses_customer_ix ON customer_addresses (customer_id, created_at);
-- Máximo una dirección predeterminada por cliente.
CREATE UNIQUE INDEX customer_addresses_default_uk ON customer_addresses (customer_id) WHERE is_default;

-- Tokens de un solo uso: solo se guarda el hash SHA-256.
CREATE TABLE customer_action_tokens (
    id          UUID        PRIMARY KEY,
    customer_id UUID        NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
    purpose     VARCHAR(20) NOT NULL CHECK (purpose IN ('VERIFY_EMAIL', 'RESET_PASSWORD')),
    token_hash  CHAR(64)    NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX customer_action_tokens_hash_uk ON customer_action_tokens (token_hash);
CREATE INDEX customer_action_tokens_customer_ix ON customer_action_tokens (customer_id, purpose);

-- Outbox: el correo se registra en la misma transacción y un trabajador lo envía después.
-- El contenido (destinatario y enlace) va cifrado y se borra al enviar, fallar o vencer.
CREATE TABLE notification_outbox (
    id                 UUID        PRIMARY KEY,
    event_key          VARCHAR(120) NOT NULL,
    customer_id        UUID        REFERENCES customers (id) ON DELETE CASCADE,
    template           VARCHAR(40) NOT NULL,
    payload_ciphertext BYTEA,
    status             VARCHAR(12) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'EXPIRED')),
    attempt_count      INTEGER     NOT NULL DEFAULT 0,
    next_attempt_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at         TIMESTAMPTZ NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at       TIMESTAMPTZ,
    CONSTRAINT notification_outbox_purged_ck CHECK (status = 'PENDING' OR payload_ciphertext IS NULL)
);
CREATE UNIQUE INDEX notification_outbox_event_uk ON notification_outbox (event_key);
CREATE INDEX notification_outbox_pending_ix ON notification_outbox (next_attempt_at) WHERE status = 'PENDING';
CREATE INDEX notification_outbox_customer_ix ON notification_outbox (customer_id);
