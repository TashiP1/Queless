import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { digest, passwordHash } from '../src/credentials.js';

const catalog = JSON.parse(readFileSync(new URL('../../shared/catalog.json', import.meta.url), 'utf8'));
const testCodes = {
  'garden-bistro': 'GARDEN-2026',
  'mountain-cafe': 'MOUNTAIN-2026',
};
const testUsers = [
  { role: 'customer', name: 'Tashi' },
  { role: 'staff', name: 'Pema • Front of house', restaurantId: 'garden-bistro' },
  { role: 'kitchen', name: 'Mei • Kitchen', restaurantId: 'garden-bistro' },
  { role: 'manager', name: 'Tashi • Manager', restaurantId: 'garden-bistro' },
];

export function seed() {
  const now = Date.now();
  return {
    restaurants: catalog.restaurants.map(restaurant => ({
      ...restaurant,
      qrDigest: digest(testCodes[restaurant.id] ?? randomUUID()),
      qrExpires: new Date(now + 24 * 3600000).toISOString(),
    })),
    menus: Object.fromEntries(catalog.restaurants.map(r => [r.id, structuredClone(catalog.menu)])),
    users: testUsers.map(user => ({
      ...user,
      email: `${user.role}@queueless.demo`,
      id: randomUUID(),
      passwordHash: passwordHash('QueueLess123!'),
    })),
    sessions: [], orders: [],
    entries: ['Karma', 'Sonam', 'Dechen', 'Jigme'].map((name, index) => ({
      id: randomUUID(), customerId: `sample-${index}`, restaurantId: 'garden-bistro', name,
      partySize: 2, status: 'Waiting', joinedAt: new Date(now - (4 - index) * 60000).toISOString(), sample: true,
    })),
    services: [], qrReceipts: [], apiKeys: []
  };
}
