import { Op } from 'sequelize';
import { entryView, publicRestaurant } from '../rules.js';

// This lock coordinates related mutations across API processes without blocking reads
// or foreign-key checks against the locked row.
export const writeLock = { lock: 'NO KEY UPDATE' };

export function listWaiting(store, restaurantId) {
  return store.list('entries', { restaurantId, status: 'Waiting' });
}

function listRecentServices(store, restaurantId) {
  return store.list('services', { restaurantId }, {
    order: [['completedAt', 'DESC NULLS LAST'], ['id', 'ASC']],
    limit: 50,
  });
}

export async function queueData(store, restaurant, entries) {
  const [waiting, services] = await Promise.all([
    entries ?? listWaiting(store, restaurant.id),
    listRecentServices(store, restaurant.id),
  ]);
  return { restaurants: [restaurant], entries: waiting, services };
}

export async function restaurantPreview(store, restaurant) {
  const [queueLength, services] = await Promise.all([
    store.count('entries', { restaurantId: restaurant.id, status: 'Waiting' }),
    listRecentServices(store, restaurant.id),
  ]);
  return publicRestaurant({ services }, restaurant, queueLength);
}

export async function viewEntry(store, restaurant, entry, waiting) {
  if (entry.status !== 'Waiting') return entryView({ restaurants: [restaurant], entries: [] }, entry);
  return entryView(await queueData(store, restaurant, waiting), entry);
}

export async function withOrderItems(store, orders) {
  if (!orders.length) return [];
  const lines = await store.list('orderItems', { orderId: { [Op.in]: orders.map(order => order.id) } }, {
    order: [['line', 'ASC']],
  });
  const itemsByOrder = Map.groupBy(lines, line => line.orderId);
  return orders.map(order => ({
    ...order,
    items: (itemsByOrder.get(order.id) ?? []).map(({ orderId, line, ...item }) => item),
  }));
}
