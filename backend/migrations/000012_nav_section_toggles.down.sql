ALTER TABLE site_settings
    DROP COLUMN IF EXISTS show_medicines_tab,
    DROP COLUMN IF EXISTS show_gallery_tab,
    DROP COLUMN IF EXISTS show_lenses_tab;
