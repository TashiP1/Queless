import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { timestamp } from '../credentials.js';
import { withOrderItems, writeLock } from '../models/queries.js';
import { requireValue, validateCollection } from '../rules.js';

export function ordersController(store, { restaurantFor, business, findOwned }) {
  return {
    placeOrder: async (req, res) => {
      const result = await store.transaction(async tx => {
        // The submission key is unique across restaurants for this customer.
        await tx.find('users', { id: req.actor.id }, { ...writeLock, attributes: ['id'] });
        const r = await restaurantFor(req.params.id, tx);
        const { items, collectionTime, idempotencyKey } = req.body;
        requireValue(typeof idempotencyKey === 'string' && idempotencyKey.length >= 8 && idempotencyKey.length <= 128, 'A submission reference is required.');
        const customerId = req.actor.id;
        const previous = await tx.find('orders', { customerId, idempotencyKey });
        if (previous) {
          requireValue(previous.restaurantId === r.id, 'Submission reference belongs to another restaurant.', 409);
          const [order] = await withOrderItems(tx, [previous]);
          return { status: 200, order };
        }

        requireValue(Array.isArray(items) && items.length > 0 && items.length <= 50, 'Choose at least one item.');
        validateCollection(r, collectionTime);
        const requestedIds = items.flatMap(line => typeof line?.itemId === 'string' ? [line.itemId] : []);
        const products = await tx.list('menus', { restaurantId: r.id, id: { [Op.in]: requestedIds } });
        const menu = new Map(products.map(product => [product.id, product]));
        const ids = new Set();
        const lines = items.map(line => {
          requireValue(line && typeof line === 'object', 'Enter valid order items.');
          const { itemId, quantity } = line;
          const item = menu.get(itemId);
          requireValue(item?.available, 'An item is unavailable. Refresh the menu.');
          requireValue(!ids.has(itemId), 'Duplicate menu items are not allowed.');
          ids.add(itemId);
          requireValue(Number.isInteger(quantity) && quantity > 0 && quantity <= 99, 'Quantities must be whole numbers between 1 and 99.');
          return { itemId, name: item.name, price: item.price, quantity, image: item.image };
        });

        const entry = await tx.find('entries', { restaurantId: r.id, customerId, status: 'Waiting' });
        const total = Math.round(lines.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
        const now = timestamp();
        const order = {
          id: randomUUID(), idempotencyKey, customerId, restaurantId: r.id, queueEntryId: entry?.id ?? null,
          total, collectionTime, status: 'Pending', createdAt: now, updatedAt: now,
        };
        await tx.insert('orders', order);
        await tx.insertMany('orderItems', lines.map((item, line) => ({ ...item, line, orderId: order.id })));
        return { status: 201, order: { ...order, items: lines } };
      });
      res.status(result.status).json(result.order);
    },
    updateOrder: async (req, res) => {
      const order = await store.transaction(async tx => {
        const current = await findOwned(tx, 'orders', req.params.id, req, writeLock);
        business(req, current.restaurantId, false, true);
        const { status } = req.body;
        requireValue(req.actor.role !== 'kitchen' || status !== 'Completed', 'Front-of-house staff complete collections.', 403);
        const next = { Pending: 'Preparing', Preparing: 'Ready', Ready: 'Completed' };
        requireValue(Boolean(next[current.status]) && next[current.status] === status, 'Orders must progress Pending → Preparing → Ready → Completed.', 422);
        const change = { status, updatedAt: timestamp() };
        await tx.update('orders', { id: current.id }, change);
        const [updated] = await withOrderItems(tx, [{ ...current, ...change }]);
        return updated;
      });
      res.json(order);
    },
  };
}
