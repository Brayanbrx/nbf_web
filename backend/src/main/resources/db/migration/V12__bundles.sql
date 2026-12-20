-- F12: combos de productos, de una o varias marcas (ADR-0012).
-- Todo se añade o se relaja: la versión anterior del backend sigue leyendo y registrando pedidos.

CREATE TABLE bundles (
    id                 UUID          PRIMARY KEY,
    sku                VARCHAR(40)   NOT NULL CHECK (sku ~ '^[A-Z0-9][A-Z0-9._/-]*$'),
    slug               VARCHAR(80)   NOT NULL,
    name               VARCHAR(120)  NOT NULL,
    description        VARCHAR(4000),
    publication_status VARCHAR(12)   NOT NULL CHECK (publication_status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    pricing_mode       VARCHAR(12)   NOT NULL CHECK (pricing_mode IN ('SUM_OF_ITEMS', 'FIXED_PRICE')),
    -- En bolivianos. Con SUM_OF_ITEMS el precio se calcula al consultarlo y no se guarda.
    fixed_price        NUMERIC(12,2) CHECK (fixed_price > 0),
    first_published_at TIMESTAMPTZ,
    version            INTEGER       NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT bundles_price_ck CHECK ((pricing_mode = 'FIXED_PRICE') = (fixed_price IS NOT NULL)),
    CONSTRAINT bundles_published_ck CHECK (publication_status <> 'PUBLISHED' OR first_published_at IS NOT NULL)
);
CREATE UNIQUE INDEX bundles_slug_uk ON bundles (slug);
CREATE UNIQUE INDEX bundles_sku_uk ON bundles (sku);
CREATE INDEX bundles_newest_ix ON bundles (publication_status, first_published_at DESC NULLS LAST, id);

CREATE TABLE bundle_items (
    bundle_id  UUID    NOT NULL REFERENCES bundles (id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
    product_id UUID    NOT NULL REFERENCES products (id),
    quantity   INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    PRIMARY KEY (bundle_id, sort_order),
    -- Se comprueba al confirmar: al reordenar, dos filas intercambian su producto.
    CONSTRAINT bundle_items_product_uk UNIQUE (bundle_id, product_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX bundle_items_product_ix ON bundle_items (product_id);

CREATE TABLE bundle_images (
    bundle_id  UUID         NOT NULL REFERENCES bundles (id) ON DELETE CASCADE,
    sort_order INTEGER      NOT NULL CHECK (sort_order >= 0),
    asset_id   UUID         NOT NULL REFERENCES media_assets (id),
    alt_text   VARCHAR(200),
    PRIMARY KEY (bundle_id, sort_order),
    CONSTRAINT bundle_images_asset_uk UNIQUE (bundle_id, asset_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX bundle_images_asset_ix ON bundle_images (asset_id);

-- Una línea es de un producto o de un combo. El combo no tiene marca propia: está en cada componente.
ALTER TABLE order_items
    ALTER COLUMN product_id DROP NOT NULL,
    ALTER COLUMN brand_id DROP NOT NULL,
    ALTER COLUMN brand_name DROP NOT NULL,
    ADD COLUMN bundle_id UUID REFERENCES bundles (id),
    ADD CONSTRAINT order_items_bundle_uk UNIQUE (order_id, bundle_id),
    ADD CONSTRAINT order_items_kind_ck CHECK (num_nonnulls(product_id, bundle_id) = 1
        AND num_nonnulls(product_id, brand_id, brand_name) IN (0, 3));
CREATE INDEX order_items_bundle_ix ON order_items (bundle_id) WHERE bundle_id IS NOT NULL;

ALTER TABLE order_quote_items
    ALTER COLUMN product_id DROP NOT NULL,
    ALTER COLUMN brand_id DROP NOT NULL,
    ALTER COLUMN brand_name DROP NOT NULL,
    ADD COLUMN bundle_id UUID REFERENCES bundles (id),
    ADD CONSTRAINT order_quote_items_bundle_uk UNIQUE (quote_id, bundle_id),
    ADD CONSTRAINT order_quote_items_kind_ck CHECK (num_nonnulls(product_id, bundle_id) = 1
        AND num_nonnulls(product_id, brand_id, brand_name) IN (0, 3));
CREATE INDEX order_quote_items_bundle_ix ON order_quote_items (bundle_id) WHERE bundle_id IS NOT NULL;

-- Lo que llevaba el combo el día del pedido. `quantity` es por cada combo, no por el total de la línea.
CREATE TABLE order_item_components (
    order_id     UUID         NOT NULL,
    position     INTEGER      NOT NULL,
    sort_order   INTEGER      NOT NULL CHECK (sort_order >= 0),
    product_id   UUID         NOT NULL REFERENCES products (id),
    brand_id     UUID         NOT NULL REFERENCES brands (id),
    sku          VARCHAR(40)  NOT NULL,
    product_name VARCHAR(120) NOT NULL,
    brand_name   VARCHAR(80)  NOT NULL,
    net_content  VARCHAR(80),
    quantity     INTEGER      NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    PRIMARY KEY (order_id, position, sort_order),
    FOREIGN KEY (order_id, position) REFERENCES order_items (order_id, position)
);
CREATE INDEX order_item_components_product_ix ON order_item_components (product_id);
CREATE INDEX order_item_components_brand_ix ON order_item_components (brand_id);

INSERT INTO permissions (code, module, description, sort_order) VALUES
    ('bundles.read',         'Combos', 'Ver combos',                  250),
    ('bundles.create',       'Combos', 'Crear combos',                251),
    ('bundles.update',       'Combos', 'Editar combos y su contenido', 252),
    ('bundles.publish',      'Combos', 'Publicar combos',             253),
    ('bundles.archive',      'Combos', 'Archivar combos',             254),
    ('bundles.price.update', 'Combos', 'Cambiar el precio de combos', 255);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saludplena_app') THEN
        REVOKE UPDATE, DELETE ON order_item_components FROM saludplena_app;
        REVOKE DELETE ON bundles FROM saludplena_app;
    END IF;
END
$$;
