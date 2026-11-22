ALTER TABLE site_settings
    ADD COLUMN IF NOT EXISTS hero_slides_json text NOT NULL DEFAULT '[]';
