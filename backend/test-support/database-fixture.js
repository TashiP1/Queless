import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { passwordHash } from '../src/credentials.js';
import { seed } from './seed.js';

export async function initializeTestDatabase(db, transaction, { adminEmail, adminPassword }) {
  const { restaurants, users, menus, entries } = db.models;
  await db.query("SELECT set_config('search_path', $1, true)", {
    bind: [restaurants.options.schema], transaction,
  });
  const directory = new URL('../migrations/', import.meta.url);
  const migrations = readdirSync(directory).filter(file => /^\d+-.+\.sql$/.test(file)).sort();
  for (const file of migrations) {
    await db.query(readFileSync(new URL(file, directory), 'utf8'), { transaction });
  }

  const data = seed();
  const menuRows = Object.entries(data.menus).flatMap(([restaurantId, items]) =>
    items.map(item => ({ ...item, restaurantId })),
  );
  await restaurants.bulkCreate(data.restaurants, { transaction });
  await users.bulkCreate(data.users, { transaction });
  await menus.bulkCreate(menuRows, { transaction });
  await entries.bulkCreate(data.entries, { transaction });
  await users.create({
    id: randomUUID(),
    email: adminEmail,
    passwordHash: passwordHash(adminPassword),
    name: 'QueueLess Administrator',
    role: 'admin',
  }, { transaction });
}
