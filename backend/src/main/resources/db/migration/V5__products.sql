-- F4: productos, fotos, objetivos, destacados por marca y búsqueda sin tildes.

-- unaccent() no es IMMUTABLE porque depende de un diccionario. Aquí se nombra el diccionario y su esquema,
-- así el resultado es estable y se puede usar en columnas generadas e índices (también al restaurar).
CREATE FUNCTION search_normalize(value TEXT) RETURNS TEXT
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    AS $$ SELECT lower(public.unaccent('public.unaccent'::regdictionary, value)) $$;

CREATE TABLE products (
    id                 UUID          PRIMARY KEY,
    brand_id           UUID          NOT NULL REFERENCES brands (id),
    category_id        UUID          REFERENCES categories (id),
    sku                VARCHAR(40)   NOT NULL CHECK (sku ~ '^[A-Z0-9][A-Z0-9._/-]*$'),
    slug               VARCHAR(80)   NOT NULL,
    name               VARCHAR(120)  NOT NULL,
    -- ADR-0007: base_price en la moneda de la marca; price, en Bs, lo calcula solo el servidor.
    base_price         NUMERIC(12,2) CHECK (base_price > 0),
    price              NUMERIC(12,2) CHECK (price > 0),
    currency           CHAR(3)       NOT NULL DEFAULT 'BOB' CHECK (currency = 'BOB'),
    presentation       VARCHAR(12)   NOT NULL CHECK (presentation IN ('CAPSULES', 'POWDER', 'DRINK', 'CREAM', 'OTHER')),
    net_content        VARCHAR(80),
    description        VARCHAR(4000),
    ingredients        VARCHAR(4000),
    directions         VARCHAR(2000),
    warnings           VARCHAR(2000),
    allergens          VARCHAR(1000),
    publication_status VARCHAR(12)   NOT NULL CHECK (publication_status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    availability       VARCHAR(12)   NOT NULL CHECK (availability IN ('AVAILABLE', 'ON_REQUEST', 'OUT_OF_STOCK')),
    first_published_at TIMESTAMPTZ,
    version            INTEGER       NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    search_text        TEXT          NOT NULL GENERATED ALWAYS AS (
        search_normalize(name || ' ' || sku || ' ' || coalesce(description, '') || ' ' || coalesce(ingredients, ''))
    ) STORED,
    CONSTRAINT products_price_pair_ck CHECK ((base_price IS NULL) = (price IS NULL)),
    CONSTRAINT products_published_ck CHECK (publication_status <> 'PUBLISHED'
        OR (category_id IS NOT NULL AND price IS NOT NULL AND first_published_at IS NOT NULL)),
    -- Permite que los destacados exijan, con una clave foránea, que el producto sea de la marca.
    CONSTRAINT products_id_brand_uk UNIQUE (id, brand_id)
);
CREATE UNIQUE INDEX products_slug_uk ON products (slug);
CREATE UNIQUE INDEX products_brand_sku_uk ON products (brand_id, sku);
CREATE INDEX products_category_ix ON products (category_id);
CREATE INDEX products_newest_ix ON products (publication_status, first_published_at DESC NULLS LAST, id);
CREATE INDEX products_price_ix ON products (publication_status, price, id);
CREATE INDEX products_search_ix ON products USING gin (search_text gin_trgm_ops);

-- La foto principal es la de la posición 0: nunca puede haber dos.
CREATE TABLE product_images (
    product_id UUID         NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    sort_order INTEGER      NOT NULL CHECK (sort_order >= 0),
    asset_id   UUID         NOT NULL REFERENCES media_assets (id),
    alt_text   VARCHAR(200),
    PRIMARY KEY (product_id, sort_order),
    -- Se comprueba al confirmar: al reordenar, dos filas intercambian su foto.
    CONSTRAINT product_images_asset_uk UNIQUE (product_id, asset_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX product_images_asset_ix ON product_images (asset_id);

CREATE TABLE product_wellness_goals (
    product_id       UUID NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    wellness_goal_id UUID NOT NULL REFERENCES wellness_goals (id),
    PRIMARY KEY (product_id, wellness_goal_id)
);
CREATE INDEX product_wellness_goals_goal_ix ON product_wellness_goals (wellness_goal_id);

CREATE TABLE brand_featured_products (
    brand_id   UUID    NOT NULL REFERENCES brands (id) ON DELETE CASCADE,
    product_id UUID    NOT NULL,
    sort_order INTEGER NOT NULL,
    PRIMARY KEY (brand_id, product_id),
    FOREIGN KEY (product_id, brand_id) REFERENCES products (id, brand_id) ON DELETE CASCADE
);
CREATE INDEX brand_featured_products_product_ix ON brand_featured_products (product_id);
