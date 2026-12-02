import { DataTypes } from 'sequelize';

const { TEXT, BOOLEAN, INTEGER, DOUBLE, DATE, UUID } = DataTypes;
const text = (field, options = {}) => ({ type: TEXT, field, ...options });
const key = field => text(field, { primaryKey: true });

export function defineModels(sequelize, schema) {
  const define = (name, tableName, attributes) => sequelize.define(name, attributes, {
    schema, tableName, timestamps: false,
  });

  define('restaurants', 'restaurants', {
    id: key('id'),
    name: TEXT,
    tagline: TEXT,
    cuisine: TEXT,
    city: TEXT,
    address: TEXT,
    latitude: DOUBLE,
    longitude: DOUBLE,
    distance: TEXT,
    image: TEXT,
    open: text('opens_at'),
    close: text('closes_at'),
    timezone: TEXT,
    capacity: INTEGER,
    defaultServiceMinutes: { type: DOUBLE, field: 'default_service_minutes' },
    accepting: BOOLEAN,
    qrDigest: text('qr_digest'),
    qrExpires: text('qr_expires'),
  });
  define('users', 'users', {
    id: key('id'),
    email: TEXT,
    name: TEXT,
    role: TEXT,
    passwordHash: text('password_hash'),
    restaurantId: text('restaurant_id'),
    active: { type: BOOLEAN, defaultValue: true },
  });
  define('sessions', 'sessions', {
    token: key('token'),
    userId: text('user_id'),
    expiresAt: text('expires_at'),
  });
  define('loginAttempts', 'login_attempts', {
    key: key('key'),
    attemptId: { type: UUID, field: 'attempt_id' },
    attempts: INTEGER,
    expiresAt: { type: DATE, field: 'expires_at' },
  });
  define('menus', 'menu_items', {
    restaurantId: key('restaurant_id'),
    id: key('id'),
    name: TEXT,
    description: TEXT,
    category: TEXT,
    image: TEXT,
    price: DOUBLE,
    available: BOOLEAN,
  });
  define('entries', 'queue_entries', {
    id: key('id'),
    restaurantId: text('restaurant_id'),
    customerId: text('customer_id'),
    requestId: text('request_id'),
    name: TEXT,
    partySize: { type: INTEGER, field: 'party_size' },
    status: TEXT,
    joinedAt: text('joined_at'),
    completedAt: text('completed_at'),
    rank: INTEGER,
    sample: { type: BOOLEAN, defaultValue: false },
  });
  define('orders', 'pre_orders', {
    id: key('id'),
    idempotencyKey: text('request_id'),
    customerId: text('customer_id'),
    restaurantId: text('restaurant_id'),
    queueEntryId: text('queue_entry_id'),
    total: DOUBLE,
    collectionTime: text('collection_time'),
    status: TEXT,
    createdAt: text('created_at'),
    updatedAt: text('updated_at'),
  });
  define('orderItems', 'order_items', {
    orderId: key('order_id'),
    itemId: key('item_id'),
    name: TEXT,
    price: DOUBLE,
    quantity: INTEGER,
    image: TEXT,
    line: INTEGER,
  });
  define('services', 'service_records', {
    id: key('id'),
    restaurantId: text('restaurant_id'),
    entryId: text('entry_id'),
    staffId: text('staff_id'),
    minutes: DOUBLE,
    completedAt: text('completed_at'),
  });
  define('qrReceipts', 'qr_receipts', {
    id: key('id'),
    customerId: text('customer_id'),
    restaurantId: text('restaurant_id'),
    expiresAt: text('expires_at'),
  });
  define('apiKeys', 'api_keys', {
    id: key('id'),
    restaurantId: text('restaurant_id'),
    name: TEXT,
    digest: TEXT,
    createdAt: text('created_at'),
    expiresAt: text('expires_at'),
    revokedAt: text('revoked_at'),
  });
}
