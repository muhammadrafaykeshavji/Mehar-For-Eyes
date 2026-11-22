-- AI-generated 3D models (GLB) used by the virtual try-on. One row per product.
CREATE TABLE product_models (
    product_id uuid PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
    status     text NOT NULL CHECK (status IN ('pending', 'ready', 'failed')),
    path       text NOT NULL DEFAULT '',
    error      text NOT NULL DEFAULT '',
    provider   text NOT NULL DEFAULT '',
    -- Quarter turns (0-3) the admin applies so the model's front faces the camera.
    yaw        smallint NOT NULL DEFAULT 0 CHECK (yaw BETWEEN 0 AND 3),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
