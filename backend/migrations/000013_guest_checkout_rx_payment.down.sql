ALTER TABLE site_settings
    DROP COLUMN IF EXISTS rx_advance_note,
    DROP COLUMN IF EXISTS wallet_number,
    DROP COLUMN IF EXISTS wallet_account_title,
    DROP COLUMN IF EXISTS wallet_provider,
    DROP COLUMN IF EXISTS bank_account_number,
    DROP COLUMN IF EXISTS bank_account_title,
    DROP COLUMN IF EXISTS bank_name;

ALTER TABLE orders
    DROP COLUMN IF EXISTS payment_status,
    DROP COLUMN IF EXISTS payment_receipt_url,
    DROP COLUMN IF EXISTS rx_image_path;
