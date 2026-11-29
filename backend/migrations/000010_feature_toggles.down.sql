ALTER TABLE site_settings
    DROP COLUMN IF EXISTS show_wallpaper_switcher,
    DROP COLUMN IF EXISTS show_appointments,
    DROP COLUMN IF EXISTS show_online_ordering,
    DROP COLUMN IF EXISTS show_customer_portal;
