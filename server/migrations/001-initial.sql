CREATE TABLE IF NOT EXISTS restaurants (
  id text PRIMARY KEY, name text NOT NULL, tagline text NOT NULL,
  cuisine text NOT NULL, city text NOT NULL, distance text NOT NULL, image text NOT NULL,
  opens_at text NOT NULL, closes_at text NOT NULL, timezone text NOT NULL,
  capacity integer NOT NULL CHECK (capacity >= 0), default_service_minutes double precision NOT NULL,
  accepting boolean NOT NULL, qr_digest text NOT NULL, qr_expires text NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL, role text NOT NULL,
  password_hash text NOT NULL, restaurant_id text REFERENCES restaurants, active boolean NOT NULL DEFAULT true,
  CHECK (role IN ('customer', 'staff', 'kitchen', 'manager', 'admin'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token text PRIMARY KEY, user_id text NOT NULL REFERENCES users, expires_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS menu_items (
  restaurant_id text NOT NULL REFERENCES restaurants, id text NOT NULL,
  name text NOT NULL, description text NOT NULL, category text NOT NULL, image text NOT NULL,
  price double precision NOT NULL CHECK (price >= 0), available boolean NOT NULL,
  PRIMARY KEY (restaurant_id, id)
);
CREATE TABLE IF NOT EXISTS queue_entries (
  id text PRIMARY KEY, restaurant_id text NOT NULL REFERENCES restaurants,
  customer_id text, request_id text, name text NOT NULL, party_size integer NOT NULL,
  status text NOT NULL CHECK (status IN ('Waiting', 'Served', 'Absent')),
  joined_at text NOT NULL, completed_at text, rank integer, sample boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_entry
  ON queue_entries (restaurant_id, customer_id) WHERE status = 'Waiting';
CREATE UNIQUE INDEX IF NOT EXISTS queue_request ON queue_entries (restaurant_id, customer_id, request_id);
CREATE TABLE IF NOT EXISTS pre_orders (
  id text PRIMARY KEY, request_id text, customer_id text, restaurant_id text NOT NULL REFERENCES restaurants,
  queue_entry_id text REFERENCES queue_entries, total double precision NOT NULL,
  collection_time text NOT NULL, status text NOT NULL CHECK (status IN ('Pending', 'Preparing', 'Ready', 'Completed')),
  created_at text NOT NULL, updated_at text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS order_request ON pre_orders (customer_id, request_id);
CREATE TABLE IF NOT EXISTS order_items (
  order_id text NOT NULL REFERENCES pre_orders, item_id text NOT NULL, name text NOT NULL,
  price double precision NOT NULL, quantity integer NOT NULL CHECK (quantity > 0),
  image text NOT NULL, line integer NOT NULL, PRIMARY KEY (order_id, item_id)
);
CREATE TABLE IF NOT EXISTS service_records (
  id text PRIMARY KEY, restaurant_id text NOT NULL REFERENCES restaurants, entry_id text UNIQUE REFERENCES queue_entries,
  staff_id text REFERENCES users, minutes double precision NOT NULL, completed_at text
);
CREATE TABLE IF NOT EXISTS qr_receipts (
  id text PRIMARY KEY, customer_id text NOT NULL REFERENCES users,
  restaurant_id text NOT NULL REFERENCES restaurants, expires_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS api_keys (
  id text PRIMARY KEY, restaurant_id text NOT NULL REFERENCES restaurants,
  name text NOT NULL, digest text NOT NULL UNIQUE, created_at text NOT NULL,
  expires_at text NOT NULL, revoked_at text
);
