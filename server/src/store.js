import { readFileSync, existsSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const catalog = JSON.parse(readFileSync(new URL('../../shared/catalog.json', import.meta.url), 'utf8'));
export function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function checkPassword(password, hash) {
  const [salt, digest] = hash.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, 'hex'));
}
export function seed() {
  const now = Date.now();
  return {
    restaurants: structuredClone(catalog.restaurants),
    menus: Object.fromEntries(catalog.restaurants.map(r => [r.id, structuredClone(catalog.menu)])),
    users: catalog.demoAccounts.map(({ password, ...u }) => ({ ...u, id: randomUUID(), passwordHash: passwordHash(password) })),
    customers: [], sessions: [], orders: [],
    entries: Array.from({length: 4}, (_, i) => ({id: randomUUID(), customerId: `sample-${i}`, restaurantId: 'garden-bistro', name: ['Karma', 'Sonam', 'Dechen', 'Jigme'][i], partySize: 2, status: 'Waiting', joinedAt: new Date(now - (4 - i) * 60000).toISOString(), sample: true})),
    services: [], qrReceipts: [], apiKeys: []
  };
}
export class Store {
  constructor(path = resolve(dirname(fileURLToPath(import.meta.url)), '../data/store.json'), { readOnly = false } = {}) {
    this.path = path;
    this.data = path && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : seed();
    // Add the new customer login to existing demo stores without replacing activity or accounts.
    let migrated = false;
    this.data.apiKeys ??= [];
    for (const {password, ...account} of catalog.demoAccounts.filter(u => ['customer', 'kitchen'].includes(u.role))) {
      if (!this.data.users.some(u => u.email === account.email)) {
        this.data.users.push({...account, id: randomUUID(), passwordHash: passwordHash(password)});
        migrated = true;
      }
    }
    if (!readOnly && path && (!existsSync(path) || migrated)) this.save();
  }
  save() {
    if (!this.path) return;
    mkdirSync(dirname(this.path), {recursive: true});
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    renameSync(tmp, this.path);
  }
  // Synchronous transactions serialize reads/writes in this single-process prototype.
  transaction(fn) {
    const previous = structuredClone(this.data);
    try { const result = fn(this.data); this.save(); return result; }
    catch (error) { this.data = previous; throw error; }
  }
}
