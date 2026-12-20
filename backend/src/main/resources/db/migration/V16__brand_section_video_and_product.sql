-- Video de YouTube y producto elegido en una sección. El backend anterior a V15 ignora las columnas nuevas.
ALTER TABLE brand_sections DROP CONSTRAINT brand_sections_variant_check;
ALTER TABLE brand_sections ADD CONSTRAINT brand_sections_variant_check
    CHECK (variant IN ('BANNER', 'HIGHLIGHTS', 'STEPS', 'STATS', 'CONTACT', 'BUNDLES', 'SPOTLIGHT', 'NEWEST',
        'VIDEO'));
ALTER TABLE brand_sections ADD COLUMN video_url VARCHAR(60)
    CHECK (video_url ~ '^https://www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{11}$');
-- Sin clave foránea: si el producto se retira o cambia de dirección, la tienda lo resuelve al mostrar la página.
ALTER TABLE brand_sections ADD COLUMN product_slug VARCHAR(80);
