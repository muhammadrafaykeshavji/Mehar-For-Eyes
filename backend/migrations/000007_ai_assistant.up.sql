ALTER TABLE site_settings
    ADD COLUMN IF NOT EXISTS show_ai_assistant boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS ai_business_notes text NOT NULL DEFAULT '';
