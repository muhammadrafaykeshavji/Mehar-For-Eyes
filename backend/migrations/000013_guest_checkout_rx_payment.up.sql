ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS rx_image_path text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS payment_receipt_url text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'cod';

UPDATE orders
SET payment_status = CASE WHEN payment_method = 'cod' THEN 'cod' ELSE 'pending' END
WHERE payment_status = 'cod' AND payment_method <> 'cod';

ALTER TABLE site_settings
    ADD COLUMN IF NOT EXISTS bank_name text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS bank_account_title text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS bank_account_number text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS wallet_provider text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS wallet_account_title text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS wallet_number text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS rx_advance_note text NOT NULL DEFAULT '';
