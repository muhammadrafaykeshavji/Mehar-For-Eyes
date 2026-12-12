ALTER TABLE products
    ADD COLUMN IF NOT EXISTS stock_quantity INTEGER NULL CHECK (stock_quantity >= 0);
