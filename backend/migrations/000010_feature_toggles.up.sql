ALTER TABLE site_settings
    ADD COLUMN IF NOT EXISTS show_customer_portal boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS show_online_ordering boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS show_appointments boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS show_wallpaper_switcher boolean NOT NULL DEFAULT false;
