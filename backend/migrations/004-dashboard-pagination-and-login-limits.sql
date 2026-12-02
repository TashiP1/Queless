CREATE INDEX IF NOT EXISTS pre_orders_dashboard_all
  ON pre_orders (restaurant_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS pre_orders_dashboard_active
  ON pre_orders (restaurant_id, created_at DESC, id DESC) WHERE status <> 'Completed';
CREATE INDEX IF NOT EXISTS pre_orders_dashboard_completed
  ON pre_orders (restaurant_id, created_at DESC, id DESC) WHERE status = 'Completed';
CREATE INDEX IF NOT EXISTS pre_orders_queue_entry ON pre_orders (queue_entry_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  key text PRIMARY KEY,
  attempt_id uuid NOT NULL,
  attempts integer NOT NULL CHECK (attempts > 0),
  expires_at timestamptz NOT NULL
);
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS login_attempts_expiry ON login_attempts (expires_at);
