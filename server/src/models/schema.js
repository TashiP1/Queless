import { sql } from 'drizzle-orm';
import { boolean, doublePrecision, integer, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';

export const restaurants = pgTable('restaurants', {
  id: text().primaryKey(),
  name: text().notNull(),
  tagline: text().notNull(),
  cuisine: text().notNull(),
  city: text().notNull(),
  distance: text().notNull(),
  image: text().notNull(),
  open: text('opens_at').notNull(),
  close: text('closes_at').notNull(),
  timezone: text().notNull(),
  capacity: integer().notNull(),
  defaultServiceMinutes: doublePrecision('default_service_minutes').notNull(),
  accepting: boolean().notNull(),
  qrDigest: text('qr_digest').notNull(),
  qrExpires: text('qr_expires').notNull(),
});

export const users = pgTable('users', {
  id: text().primaryKey(),
  email: text().notNull().unique(),
  name: text().notNull(),
  role: text().notNull(),
  passwordHash: text('password_hash').notNull(),
  restaurantId: text('restaurant_id').references(() => restaurants.id),
  active: boolean().notNull().default(true),
});

export const sessions = pgTable('sessions', {
  token: text().primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  expiresAt: text('expires_at').notNull(),
});

export const menus = pgTable('menu_items', {
  restaurantId: text('restaurant_id').notNull().references(() => restaurants.id),
  id: text().notNull(),
  name: text().notNull(),
  description: text().notNull(),
  category: text().notNull(),
  image: text().notNull(),
  price: doublePrecision().notNull(),
  available: boolean().notNull(),
}, t => [primaryKey({ columns: [t.restaurantId, t.id] })]);

export const entries = pgTable('queue_entries', {
  id: text().primaryKey(),
  restaurantId: text('restaurant_id').notNull().references(() => restaurants.id),
  customerId: text('customer_id'),
  requestId: text('request_id'),
  name: text().notNull(),
  partySize: integer('party_size').notNull(),
  status: text().notNull(),
  joinedAt: text('joined_at').notNull(),
  completedAt: text('completed_at'),
  rank: integer(),
  sample: boolean().notNull().default(false),
}, t => [
  uniqueIndex('one_active_entry').on(t.restaurantId, t.customerId).where(sql`${t.status} = 'Waiting'`),
  uniqueIndex('queue_request').on(t.restaurantId, t.customerId, t.requestId),
]);

export const orders = pgTable('pre_orders', {
  id: text().primaryKey(),
  idempotencyKey: text('request_id'),
  customerId: text('customer_id'),
  restaurantId: text('restaurant_id').notNull().references(() => restaurants.id),
  queueEntryId: text('queue_entry_id').references(() => entries.id),
  total: doublePrecision().notNull(),
  collectionTime: text('collection_time').notNull(),
  status: text().notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, t => [uniqueIndex('order_request').on(t.customerId, t.idempotencyKey)]);

export const orderItems = pgTable('order_items', {
  orderId: text('order_id').notNull().references(() => orders.id),
  itemId: text('item_id').notNull(),
  name: text().notNull(),
  price: doublePrecision().notNull(),
  quantity: integer().notNull(),
  image: text().notNull(),
  line: integer().notNull(),
}, t => [primaryKey({ columns: [t.orderId, t.itemId] })]);

export const services = pgTable('service_records', {
  id: text().primaryKey(),
  restaurantId: text('restaurant_id').notNull().references(() => restaurants.id),
  entryId: text('entry_id').unique().references(() => entries.id),
  staffId: text('staff_id').references(() => users.id),
  minutes: doublePrecision().notNull(),
  completedAt: text('completed_at'),
});

export const qrReceipts = pgTable('qr_receipts', {
  id: text().primaryKey(),
  customerId: text('customer_id').notNull().references(() => users.id),
  restaurantId: text('restaurant_id').notNull().references(() => restaurants.id),
  expiresAt: text('expires_at').notNull(),
});

export const apiKeys = pgTable('api_keys', {
  id: text().primaryKey(),
  restaurantId: text('restaurant_id').notNull().references(() => restaurants.id),
  name: text().notNull(),
  digest: text().notNull().unique(),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  revokedAt: text('revoked_at'),
});
