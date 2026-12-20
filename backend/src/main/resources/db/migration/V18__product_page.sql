-- Página de cada producto: frase destacada y secciones propias. El backend anterior las ignora.
ALTER TABLE products ADD COLUMN summary VARCHAR(200);

CREATE TABLE product_sections (
    product_id   UUID          NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    sort_order   INTEGER       NOT NULL CHECK (sort_order >= 0),
    section_type VARCHAR(12)   NOT NULL
        CHECK (section_type IN ('STORY', 'HIGHLIGHTS', 'STEPS', 'STATS', 'VIDEO', 'CONTACT', 'FAQ')),
    title        VARCHAR(120),
    body         VARCHAR(4000),
    button_label VARCHAR(40),
    asset_id     UUID          REFERENCES media_assets (id),
    image_alt    VARCHAR(200),
    image_right  BOOLEAN       NOT NULL DEFAULT FALSE,
    items        JSONB         NOT NULL DEFAULT '[]',
    video_url    VARCHAR(60)
        CHECK (video_url ~ '^https://www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{11}$'),
    -- Sin valor, el fondo propio de cada tipo de sección.
    background   VARCHAR(8)    CHECK (background IN ('PLAIN', 'SOFT', 'BRAND')),
    enabled      BOOLEAN       NOT NULL,
    PRIMARY KEY (product_id, sort_order)
);
CREATE INDEX product_sections_asset_ix ON product_sections (asset_id);
