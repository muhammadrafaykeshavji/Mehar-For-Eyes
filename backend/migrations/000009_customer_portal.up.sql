CREATE TABLE customers (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    full_name     text NOT NULL DEFAULT '',
    phone         text NOT NULL DEFAULT '',
    address_line  text NOT NULL DEFAULT '',
    city          text NOT NULL DEFAULT 'Karachi',
    notes         text NOT NULL DEFAULT '',
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer_sessions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
    token_hash  bytea NOT NULL UNIQUE,
    expires_at  timestamptz NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX customer_sessions_customer_idx ON customer_sessions (customer_id);
CREATE INDEX customer_sessions_expires_idx ON customer_sessions (expires_at);

CREATE TABLE customer_wishlist (
    customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
    product_id  uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (customer_id, product_id)
);

CREATE TABLE customer_prescriptions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
    label       text NOT NULL,
    od_sph      text NOT NULL DEFAULT '',
    od_cyl      text NOT NULL DEFAULT '',
    od_axis     text NOT NULL DEFAULT '',
    od_add      text NOT NULL DEFAULT '',
    os_sph      text NOT NULL DEFAULT '',
    os_cyl      text NOT NULL DEFAULT '',
    os_axis     text NOT NULL DEFAULT '',
    os_add      text NOT NULL DEFAULT '',
    pd          text NOT NULL DEFAULT '',
    notes       text NOT NULL DEFAULT '',
    is_default  boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX customer_prescriptions_customer_idx ON customer_prescriptions (customer_id, created_at DESC);

CREATE TABLE orders (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number          text NOT NULL UNIQUE,
    customer_id           uuid REFERENCES customers (id) ON DELETE SET NULL,
    status                text NOT NULL DEFAULT 'pending',
    payment_method        text NOT NULL DEFAULT 'cod',
    customer_name         text NOT NULL,
    customer_phone        text NOT NULL,
    customer_email        text NOT NULL DEFAULT '',
    shipping_address      text NOT NULL DEFAULT '',
    shipping_city         text NOT NULL DEFAULT 'Karachi',
    prescription_id       uuid REFERENCES customer_prescriptions (id) ON DELETE SET NULL,
    prescription_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
    notes                 text NOT NULL DEFAULT '',
    admin_notes           text NOT NULL DEFAULT '',
    subtotal_pkr          integer NOT NULL DEFAULT 0,
    total_pkr             integer NOT NULL DEFAULT 0,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX orders_customer_idx ON orders (customer_id, created_at DESC);
CREATE INDEX orders_status_idx ON orders (status, created_at DESC);

CREATE TABLE order_items (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    product_id      uuid REFERENCES products (id) ON DELETE SET NULL,
    product_slug    text NOT NULL,
    product_name    text NOT NULL,
    product_brand   text NOT NULL DEFAULT '',
    product_image   text NOT NULL DEFAULT '',
    lens_package    text NOT NULL DEFAULT 'Frame Only (Demo Lenses)',
    frame_price_pkr integer NOT NULL DEFAULT 0,
    lens_price_pkr  integer NOT NULL DEFAULT 0,
    unit_price_pkr  integer NOT NULL DEFAULT 0,
    quantity        integer NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 20)
);

CREATE INDEX order_items_order_idx ON order_items (order_id);

CREATE TABLE appointments (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id    uuid REFERENCES customers (id) ON DELETE SET NULL,
    customer_name  text NOT NULL,
    customer_phone text NOT NULL,
    customer_email text NOT NULL DEFAULT '',
    service_type   text NOT NULL DEFAULT 'eye_test',
    preferred_date date NOT NULL,
    preferred_slot text NOT NULL,
    notes          text NOT NULL DEFAULT '',
    status         text NOT NULL DEFAULT 'pending',
    admin_notes    text NOT NULL DEFAULT '',
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX appointments_customer_idx ON appointments (customer_id, preferred_date DESC);
CREATE INDEX appointments_status_idx ON appointments (status, preferred_date ASC);
