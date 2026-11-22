ALTER TABLE site_settings
    ADD COLUMN IF NOT EXISTS show_virtual_try_on boolean NOT NULL DEFAULT false;
