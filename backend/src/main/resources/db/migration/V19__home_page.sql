-- El título y el texto de HERO siguen en store_texts. La versión anterior ignora el diseño.
ALTER TABLE store_texts ADD COLUMN home_theme JSONB;

CREATE TABLE home_sections (
    texts_id SMALLINT NOT NULL REFERENCES store_texts (id),
    sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
    section_type VARCHAR(16) NOT NULL CHECK (section_type IN
        ('HERO','GOALS','BRANDS','FEATURED','NEWEST','BUNDLES','BUY_STEPS','BANNER',
         'STORY','FAQ','STEPS','STATS','HIGHLIGHTS','CONTACT','VIDEO','SPOTLIGHT')),
    title VARCHAR(120),
    body VARCHAR(4000),
    button_label VARCHAR(40),
    image_alt VARCHAR(200),
    desktop_asset_id UUID REFERENCES media_assets (id),
    mobile_asset_id UUID REFERENCES media_assets (id),
    items JSONB NOT NULL DEFAULT '[]',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    video_url VARCHAR(60) CHECK (video_url ~ '^https://www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{11}$'),
    product_slug VARCHAR(160),
    PRIMARY KEY (texts_id, sort_order)
);

INSERT INTO home_sections (texts_id, sort_order, section_type) VALUES
    (1,0,'HERO'), (1,1,'GOALS'), (1,2,'BRANDS'), (1,3,'FEATURED'),
    (1,4,'NEWEST'), (1,5,'BUNDLES'), (1,6,'BUY_STEPS');
