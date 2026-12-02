CREATE INDEX IF NOT EXISTS queue_entries_restaurant_joined ON queue_entries (restaurant_id, joined_at);
CREATE INDEX IF NOT EXISTS queue_entries_customer ON queue_entries (customer_id);
CREATE INDEX IF NOT EXISTS pre_orders_restaurant_created ON pre_orders (restaurant_id, created_at);
CREATE INDEX IF NOT EXISTS service_records_recent ON service_records (restaurant_id, completed_at DESC NULLS LAST, id);
CREATE INDEX IF NOT EXISTS sessions_user_expiry ON sessions (user_id, expires_at);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS qr_receipts_restaurant ON qr_receipts (restaurant_id);
CREATE INDEX IF NOT EXISTS qr_receipts_expiry ON qr_receipts (expires_at);
