-- El backend anterior sigue leyendo section_type. Las filas existentes conservan su diseño.
ALTER TABLE brand_sections ADD COLUMN variant VARCHAR(12)
    CHECK (variant IN ('BANNER', 'HIGHLIGHTS', 'STEPS', 'STATS', 'CONTACT', 'BUNDLES', 'SPOTLIGHT', 'NEWEST'));
