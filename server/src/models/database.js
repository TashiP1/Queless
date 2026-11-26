import { PGlite } from '@electric-sql/pglite';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle as embeddedDrizzle } from 'drizzle-orm/pglite';
import { drizzle as postgresDrizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { digest } from '../credentials.js';
import { HttpError } from '../rules.js';
import { catalog, passwordHash, Store } from '../store.js';
import * as schema from './schema.js';

const localPath = fileURLToPath(new URL('../../data/postgres', import.meta.url));
const legacyPath = fileURLToPath(new URL('../../data/store.json', import.meta.url));
const tables = Object.entries(schema).map(([name, table]) => {
  const keys = { menus: ['restaurantId', 'id'], orderItems: ['orderId', 'itemId'], sessions: ['token'] }[name] ?? ['id'];
  return { name, table, keys, key: row => JSON.stringify(keys.map(key => row[key])) };
});
const writeOrder = ['restaurants', 'users', 'menus', 'entries', 'orders', 'orderItems', 'services', 'sessions', 'qrReceipts', 'apiKeys'];
const models = writeOrder.map(name => tables.find(table => table.name === name));

function toRows(data) {
  return {
    ...data,
    menus: Object.entries(data.menus).flatMap(([restaurantId, items]) => items.map(item => ({ ...item, restaurantId }))),
    orders: data.orders.map(({ items, ...order }) => order),
    orderItems: data.orders.flatMap(order => order.items.map((item, line) => ({ ...item, orderId: order.id, line }))),
  };
}

async function persist(db, previous, next) {
  const changes = models.map(model => {
    const before = new Map(previous[model.name].map(row => [model.key(row), row]));
    const after = new Map(next[model.name].map(row => [model.key(row), row]));
    return {
      ...model,
      added: [...after].filter(([id]) => !before.has(id)).map(([, row]) => row),
      updated: [...after].filter(([id, row]) => before.has(id) && !isDeepStrictEqual(before.get(id), row)).map(([, row]) => row),
      removed: [...before].filter(([id]) => !after.has(id)).map(([, row]) => row),
    };
  });
  const where = (change, row) => and(...change.keys.map(key => eq(change.table[key], row[key])));
  for (const change of changes.toReversed()) {
    for (const row of change.removed) await db.delete(change.table).where(where(change, row));
  }
  for (const change of changes) {
    for (let offset = 0; offset < change.added.length; offset += 500) {
      await db.insert(change.table).values(change.added.slice(offset, offset + 500));
    }
    for (const row of change.updated) await db.update(change.table).set(row).where(where(change, row));
  }
}

async function load(db) {
  const rows = Object.fromEntries(await Promise.all(models.map(async ({ name, table }) => [name, await db.select().from(table)])));
  rows.restaurants.sort((a, b) => a.id.localeCompare(b.id));
  const menus = Map.groupBy(rows.menus, item => item.restaurantId);
  rows.menus = Object.fromEntries(rows.restaurants.map(restaurant => [
    restaurant.id,
    (menus.get(restaurant.id) ?? []).map(({ restaurantId, ...item }) => item),
  ]));
  const orderItems = Map.groupBy(rows.orderItems.sort((a, b) => a.line - b.line), item => item.orderId);
  rows.orders = rows.orders.map(order => ({
    ...order,
    items: (orderItems.get(order.id) ?? []).map(({ orderId, line, ...item }) => item),
  }));
  delete rows.orderItems;
  return rows;
}

export async function openDatabase({
  connectionString = process.env.DATABASE_URL,
  dataPath = process.env.PGLITE_PATH || localPath,
  importPath = legacyPath,
  demoMode = process.env.DEMO_MODE !== 'false',
  adminEmail = process.env.ADMIN_EMAIL,
  adminPassword = process.env.ADMIN_PASSWORD,
} = {}) {
  const isExternal = Boolean(connectionString);
  if (!isExternal && dataPath !== 'memory://') mkdirSync(dirname(dataPath), { recursive: true });
  const client = isExternal ? new pg.Pool({ connectionString }) : new PGlite(dataPath);
  const db = isExternal ? postgresDrizzle(client) : embeddedDrizzle(client);
  let lock;
  const close = async () => {
    if (lock) lock.release(true);
    await (isExternal ? client.end() : client.close());
  };
  try {
    if (isExternal) {
      lock = await client.connect();
      const { rows: [result] } = await lock.query('SELECT pg_try_advisory_lock(514402) AS acquired');
      if (!result.acquired) throw new Error('Another QueueLess server is already using this database.');
    }
    const data = await db.transaction(async tx => {
      const migration = readFileSync(new URL('../../migrations/001-initial.sql', import.meta.url), 'utf8');
      for (const statement of migration.split(';').filter(part => part.trim())) await tx.execute(sql.raw(statement));
      if (!(await tx.select({ id: schema.restaurants.id }).from(schema.restaurants).limit(1)).length) {
        const importing = importPath && existsSync(importPath);
        const initial = new Store(importing ? importPath : null, { readOnly: true }).data;
        const demoEmails = new Set(catalog.demoAccounts.map(account => account.email));
        if (!demoMode) {
          initial.users = initial.users.filter(user => !demoEmails.has(user.email));
          if (!importing) initial.entries = initial.entries.filter(entry => !entry.sample);
          const userIds = new Set(initial.users.map(user => user.id));
          initial.services.forEach(service => { if (!userIds.has(service.staffId)) service.staffId = null; });
        }
        initial.restaurants = initial.restaurants.map(({ qrCode, ...restaurant }) => ({
          ...restaurant, qrDigest: digest(demoMode ? qrCode : randomUUID()),
          qrExpires: demoMode ? restaurant.qrExpires : new Date().toISOString(),
        }));
        initial.services.forEach(service => { service.id ??= randomUUID(); });
        initial.qrReceipts = [];
        initial.sessions = [];
        await persist(tx, Object.fromEntries(writeOrder.map(name => [name, []])), toRows(initial));
      }
      if (!demoMode) {
        for (const account of catalog.demoAccounts) {
          await tx.update(schema.users).set({ active: false }).where(eq(schema.users.email, account.email));
        }
      }
      if (adminEmail || adminPassword) {
        const email = adminEmail?.trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || adminPassword?.length < 12 || !adminPassword) {
          throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD together. Use a password of at least 12 characters.');
        }
        const [existing] = await tx.select().from(schema.users).where(eq(schema.users.email, email));
        if (existing && existing.role !== 'admin') throw new Error('ADMIN_EMAIL already belongs to another role.');
        if (!existing) await tx.insert(schema.users).values({
          id: randomUUID(), email, passwordHash: passwordHash(adminPassword), name: 'QueueLess Administrator', role: 'admin',
        });
      }
      return load(tx);
    });
    return new DatabaseStore(db, data, close);
  } catch (error) {
    await close();
    throw error;
  }
}

class DatabaseStore {
  sessionId = digest;

  constructor(db, data, close) {
    this.db = db;
    this.data = data;
    this.close = close;
    this.pending = Promise.resolve();
  }

  // Controllers share a committed view. Finish each mutation before another request can observe it.
  run(work) {
    const result = this.pending.then(work);
    this.pending = result.catch(() => {});
    return result;
  }

  async transaction(change) {
    const previous = structuredClone(this.data);
    try {
      const result = change(this.data);
      await this.db.transaction(tx => persist(tx, toRows(previous), toRows(this.data)));
      return result;
    } catch (error) {
      this.data = previous;
      console.error('QueueLess database change failed', error.cause?.code ?? error.code ?? error.name);
      throw new HttpError(503, 'Unable to save your request. Please retry.');
    }
  }
}
