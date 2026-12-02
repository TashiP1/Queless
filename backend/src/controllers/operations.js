import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { timestamp } from '../credentials.js';
import { listWaiting, queueData, restaurantPreview, viewEntry, withOrderItems } from '../models/queries.js';
import { activeEntries, publicRestaurant, queueViews, requireValue } from '../rules.js';

const newestFirst = [['createdAt', 'DESC'], ['id', 'DESC']];
const publicOrderFields = { exclude: ['customerId', 'idempotencyKey'] };

function readOrderCursor(value) {
  if (value === undefined) return null;
  requireValue(typeof value === 'string' && /^[A-Za-z0-9_-]{1,512}$/.test(value), 'Invalid order cursor.');
  let cursor;
  try {
    cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    requireValue(false, 'Invalid order cursor.');
  }
  requireValue(Array.isArray(cursor) && cursor.length === 2 &&
    typeof cursor[0] === 'string' && Number.isFinite(Date.parse(cursor[0])) &&
    typeof cursor[1] === 'string' && cursor[1].length > 0 && cursor[1].length <= 128, 'Invalid order cursor.');
  return cursor;
}

export function operationsController(store, { restaurantFor, business, findOwned }) {
  async function updateQueueEntry(req, change) {
    const entry = await findOwned(store, 'entries', req.params.id, req);
    business(req, entry.restaurantId);
    return store.transaction(async tx => {
      const restaurant = await restaurantFor(entry.restaurantId, tx);
      const current = await findOwned(tx, 'entries', entry.id, req);
      return change(tx, restaurant, current);
    });
  }

  return {
    dashboard: async (req, res) => {
      business(req, req.params.id, false, true);
      const { limit: pageSize = '20', orderStatus = 'all' } = req.query;
      requireValue(typeof pageSize === 'string' && /^(?:[1-9]|[1-4]\d|50)$/.test(pageSize), 'Order limit must be between 1 and 50.');
      requireValue(['all', 'active', 'completed'].includes(orderStatus), 'Invalid order filter.');
      const cursor = readOrderCursor(req.query.cursor);
      const limit = Number(pageSize);
      const r = await restaurantFor(req.params.id);
      const where = { restaurantId: r.id };
      if (orderStatus === 'active') where.status = { [Op.ne]: 'Completed' };
      if (orderStatus === 'completed') where.status = 'Completed';
      if (cursor) {
        const [createdAt, id] = cursor;
        where[Op.or] = [{ createdAt: { [Op.lt]: createdAt } }, { createdAt, id: { [Op.lt]: id } }];
      }
      const kitchen = req.actor.role === 'kitchen';
      const [rows, data] = await Promise.all([
        store.list('orders', where, { attributes: publicOrderFields, order: newestFirst, limit: limit + 1 }),
        kitchen ? null : queueData(store, r),
      ]);
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const nextCursor = rows.length > limit ? Buffer.from(JSON.stringify([last.createdAt, last.id])).toString('base64url') : null;
      const entries = data ? queueViews(data, r) : [];
      const linkedOrders = entries.length ? await store.list('orders', {
        restaurantId: r.id, queueEntryId: { [Op.in]: entries.map(entry => entry.id) },
      }, { attributes: publicOrderFields, order: newestFirst }) : [];
      const [orders, queueOrders] = await Promise.all([
        withOrderItems(store, page),
        withOrderItems(store, linkedOrders),
      ]);
      res.json({
        restaurant: data ? publicRestaurant(data, r) : await restaurantPreview(store, r),
        entries,
        orders,
        queueOrders,
        nextCursor,
        serverTime: timestamp(),
      });
    },
    updateEntry: async (req, res) => {
      const entry = await updateQueueEntry(req, async (tx, restaurant, current) => {
        const { status, serviceMinutes } = req.body;
        requireValue(current.status === 'Waiting' && ['Served', 'Absent'].includes(status), 'Only waiting entries can be marked Served or Absent.');
        if (status === 'Served') {
          requireValue(Number.isFinite(serviceMinutes) && serviceMinutes > 0 && serviceMinutes <= 240, 'Enter a service duration between 0 and 240 minutes.');
        }

        const completedAt = timestamp();
        await tx.update('entries', { id: current.id }, { status, completedAt });
        if (status === 'Served') {
          await tx.insert('services', {
            id: randomUUID(), entryId: current.id, staffId: req.actor.id, restaurantId: restaurant.id,
            minutes: serviceMinutes, completedAt,
          });
        }
        return viewEntry(tx, restaurant, { ...current, status, completedAt });
      });
      res.json(entry);
    },
    moveEntry: async (req, res) => {
      const view = await updateQueueEntry(req, async (tx, restaurant, entry) => {
        const waiting = activeEntries({ entries: await listWaiting(tx, restaurant.id) }, restaurant.id);
        const source = waiting.findIndex(item => item.id === entry.id);
        const { position } = req.body;
        requireValue(source >= 0, 'Only waiting entries can be moved.', 409);
        requireValue(Number.isInteger(position) && position >= 1 && position <= waiting.length, 'Choose an active queue position.');
        waiting.splice(source, 1);
        waiting.splice(position - 1, 0, entry);
        for (const [index, item] of waiting.entries()) {
          const rank = index + 1;
          if (item.rank !== rank) {
            await tx.update('entries', { id: item.id }, { rank });
            item.rank = rank;
          }
        }
        return viewEntry(tx, restaurant, entry, waiting);
      });
      res.json(view);
    },
  };
}
