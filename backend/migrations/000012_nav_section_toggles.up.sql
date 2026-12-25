ALTER TABLE site_settings
    ADD COLUMN IF NOT EXISTS show_lenses_tab boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS show_gallery_tab boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS show_medicines_tab boolean NOT NULL DEFAULT false;
