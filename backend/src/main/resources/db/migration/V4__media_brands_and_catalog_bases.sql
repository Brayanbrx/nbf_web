-- F3: imágenes, marcas (tema, secciones y tipo de cambio), categorías y objetivos de bienestar.

-- Archivos subidos. Los originales y los QR viven en el árbol privado; las variantes públicas, en el público.
CREATE TABLE media_assets (
    id            UUID         PRIMARY KEY,
    storage_key   CHAR(32)     NOT NULL,
    purpose       VARCHAR(20)  NOT NULL
        CHECK (purpose IN ('LOGO', 'FAVICON', 'BANNER_DESKTOP', 'BANNER_MOBILE', 'PRODUCT', 'QR')),
    original_name VARCHAR(150) NOT NULL,
    mime_type     VARCHAR(40)  NOT NULL,
    width         INTEGER      NOT NULL CHECK (width > 0),
    height        INTEGER      NOT NULL CHECK (height > 0),
    size_bytes    BIGINT       NOT NULL CHECK (size_bytes > 0),
    checksum      CHAR(64)     NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX media_assets_storage_key_uk ON media_assets (storage_key);
-- El mismo archivo con el mismo uso se guarda una sola vez.
CREATE UNIQUE INDEX media_assets_checksum_uk ON media_assets (checksum, purpose);
CREATE INDEX media_assets_created_ix ON media_assets (purpose, created_at DESC);

CREATE TABLE media_variants (
    id          UUID         PRIMARY KEY,
    asset_id    UUID         NOT NULL REFERENCES media_assets (id) ON DELETE CASCADE,
    format      VARCHAR(8)   NOT NULL CHECK (format IN ('AVIF', 'WEBP', 'PNG')),
    width       INTEGER      NOT NULL CHECK (width > 0),
    height      INTEGER      NOT NULL CHECK (height > 0),
    storage_key VARCHAR(100) NOT NULL,
    size_bytes  BIGINT       NOT NULL CHECK (size_bytes > 0)
);
CREATE UNIQUE INDEX media_variants_storage_key_uk ON media_variants (storage_key);
CREATE UNIQUE INDEX media_variants_size_uk ON media_variants (asset_id, format, width, height);

-- Las claves foráneas a media_assets impiden borrar una imagen en uso.
CREATE TABLE brands (
    id                       UUID          PRIMARY KEY,
    name                     VARCHAR(80)   NOT NULL,
    slug                     VARCHAR(80)   NOT NULL,
    tagline                  VARCHAR(160),
    description              VARCHAR(2000),
    logo_asset_id            UUID          REFERENCES media_assets (id),
    status                   VARCHAR(12)   NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    sort_order               INTEGER       NOT NULL,
    -- ADR-0007: precio base en la moneda de la marca y tipo de cambio a bolivianos.
    price_currency           CHAR(3)       NOT NULL CHECK (price_currency IN ('BOB', 'USD')),
    exchange_rate            NUMERIC(12,4) NOT NULL CHECK (exchange_rate > 0),
    exchange_rate_updated_at TIMESTAMPTZ   NOT NULL DEFAULT now(),
    first_published_at       TIMESTAMPTZ,
    version                  INTEGER       NOT NULL DEFAULT 0,
    created_at               TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT brands_bob_rate_ck CHECK (price_currency <> 'BOB' OR exchange_rate = 1)
);
CREATE UNIQUE INDEX brands_slug_uk ON brands (slug);
CREATE UNIQUE INDEX brands_name_uk ON brands (lower(name));
CREATE INDEX brands_logo_ix ON brands (logo_asset_id);

-- Valores validados, nunca CSS libre.
CREATE TABLE brand_themes (
    brand_id         UUID        PRIMARY KEY REFERENCES brands (id) ON DELETE CASCADE,
    primary_color    VARCHAR(7)  NOT NULL CHECK (primary_color ~ '^#[0-9a-f]{6}$'),
    secondary_color  VARCHAR(7)  NOT NULL CHECK (secondary_color ~ '^#[0-9a-f]{6}$'),
    accent_color     VARCHAR(7)  NOT NULL CHECK (accent_color ~ '^#[0-9a-f]{6}$'),
    background_color VARCHAR(7)  NOT NULL CHECK (background_color ~ '^#[0-9a-f]{6}$'),
    text_color       VARCHAR(7)  NOT NULL CHECK (text_color ~ '^#[0-9a-f]{6}$'),
    font             VARCHAR(12) NOT NULL CHECK (font IN ('SANS', 'SERIF', 'ROUNDED')),
    radius           VARCHAR(12) NOT NULL CHECK (radius IN ('NONE', 'SMALL', 'MEDIUM', 'LARGE')),
    favicon_asset_id UUID        REFERENCES media_assets (id)
);
CREATE INDEX brand_themes_favicon_ix ON brand_themes (favicon_asset_id);

CREATE TABLE brand_sections (
    brand_id         UUID         NOT NULL REFERENCES brands (id) ON DELETE CASCADE,
    sort_order       INTEGER      NOT NULL,
    section_type     VARCHAR(12)  NOT NULL CHECK (section_type IN ('HERO', 'STORY', 'FEATURED', 'FAQ')),
    title            VARCHAR(120),
    body             VARCHAR(4000),
    button_label     VARCHAR(40),
    image_alt        VARCHAR(200),
    desktop_asset_id UUID         REFERENCES media_assets (id),
    mobile_asset_id  UUID         REFERENCES media_assets (id),
    -- Preguntas frecuentes: [{"question": "...", "answer": "..."}]
    items            JSONB        NOT NULL DEFAULT '[]',
    enabled          BOOLEAN      NOT NULL,
    PRIMARY KEY (brand_id, sort_order)
);
CREATE INDEX brand_sections_desktop_ix ON brand_sections (desktop_asset_id);
CREATE INDEX brand_sections_mobile_ix ON brand_sections (mobile_asset_id);

CREATE TABLE brand_exchange_rate_history (
    id                BIGINT        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    brand_id          UUID          NOT NULL REFERENCES brands (id),
    old_rate          NUMERIC(12,4) NOT NULL,
    new_rate          NUMERIC(12,4) NOT NULL,
    reason            VARCHAR(200),
    products_affected INTEGER       NOT NULL,
    changed_by        UUID          NOT NULL REFERENCES users (id),
    changed_by_label  VARCHAR(80)   NOT NULL,
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX brand_exchange_rate_history_ix ON brand_exchange_rate_history (brand_id, id DESC);

-- Rutas antiguas de elementos que ya fueron públicos. Un slug redirigido no se vuelve a usar.
CREATE TABLE slug_redirects (
    entity_type VARCHAR(20) NOT NULL,
    old_slug    VARCHAR(120) NOT NULL,
    entity_id   UUID        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (entity_type, old_slug)
);

-- Compartidas entre marcas.
CREATE TABLE categories (
    id         UUID        PRIMARY KEY,
    name       VARCHAR(80) NOT NULL,
    slug       VARCHAR(80) NOT NULL,
    parent_id  UUID        REFERENCES categories (id) CHECK (parent_id <> id),
    sort_order INTEGER     NOT NULL,
    active     BOOLEAN     NOT NULL,
    version    INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_slug_uk ON categories (slug);
CREATE UNIQUE INDEX categories_name_uk ON categories (parent_id, lower(name)) NULLS NOT DISTINCT;

CREATE TABLE wellness_goals (
    id         UUID        PRIMARY KEY,
    name       VARCHAR(80) NOT NULL,
    slug       VARCHAR(80) NOT NULL,
    icon       VARCHAR(20) NOT NULL,
    sort_order INTEGER     NOT NULL,
    active     BOOLEAN     NOT NULL,
    version    INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX wellness_goals_slug_uk ON wellness_goals (slug);
CREATE UNIQUE INDEX wellness_goals_name_uk ON wellness_goals (lower(name));

-- El historial del tipo de cambio solo crece, como la auditoría.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saludplena_app') THEN
        REVOKE UPDATE, DELETE ON brand_exchange_rate_history FROM saludplena_app;
    END IF;
END
$$;
