import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { Op } from 'sequelize';
import { digest, newRestaurantCode } from '../credentials.js';
import { restaurantPreview, withOrderItems } from '../models/queries.js';
import { requireValue } from '../rules.js';

const day = 86400000;
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function validateProduct({ name, price, available }) {
  requireValue(typeof name === 'string' && name.trim().length > 0 && name.length <= 80 &&
    Number.isFinite(price) && price >= 0 && price <= 10000 && typeof available === 'boolean',
  'Enter a valid product name, price and availability.');
}

export function managementController(store, { restaurantFor, business }) {
  return {
    updateSettings: async (req, res) => {
      business(req, req.params.id, true);
      const preview = await store.transaction(async tx => {
        const r = await restaurantFor(req.params.id, tx);
        const allowed = ['capacity', 'accepting', 'open', 'close', 'defaultServiceMinutes'];
        requireValue(Object.keys(req.body).length > 0 && Object.keys(req.body).every(key => allowed.includes(key)), 'Unknown setting.');
        const v = { ...r, ...req.body };
        requireValue(Number.isInteger(v.capacity) && v.capacity >= 0 && v.capacity <= 100, 'Capacity must be a whole number from 0 to 100.');
        requireValue(typeof v.accepting === 'boolean', 'Queue availability must be true or false.');
        requireValue(Number.isFinite(v.defaultServiceMinutes) && v.defaultServiceMinutes > 0 && v.defaultServiceMinutes <= 240, 'Default service time must be between 0 and 240 minutes.');
        requireValue([v.open, v.close].every(time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) && v.open < v.close,
          'Enter valid opening and closing hours.');
        await tx.update('restaurants', { id: r.id }, req.body);
        return restaurantPreview(tx, v);
      });
      res.json(preview);
    },
    createProduct: async (req, res) => {
      business(req, req.params.id, true);
      const { name, description = '', category, price, available = true, requestId } = req.body;
      validateProduct({ name, price, available });
      requireValue(typeof description === 'string' && description.length <= 300, 'Use a description with up to 300 characters.');
      requireValue(typeof category === 'string' && category.trim().length > 0 && category.length <= 40 &&
        category.trim().toLowerCase() !== 'all items', 'Enter a menu category of up to 40 characters.');
      requireValue(requestId === undefined || (typeof requestId === 'string' && /^[a-zA-Z0-9-]{8,128}$/.test(requestId)),
        'Invalid submission reference.');
      const id = requestId === undefined ? randomUUID() : `item-${digest(requestId).slice(0, 32)}`;
      const item = { id, name: name.trim(), description: description.trim(), category: category.trim(), price, image: '', available };
      const result = await store.transaction(async tx => {
        const r = await restaurantFor(req.params.id, tx);
        const where = { restaurantId: r.id, id };
        const existing = await tx.find('menus', where, { attributes: { exclude: ['restaurantId'] } });
        if (existing) return { status: 200, item: existing };
        await tx.insert('menus', { restaurantId: r.id, ...item });
        return { status: 201, item };
      });
      res.status(result.status).json(result.item);
    },
    updateProduct: async (req, res) => {
      business(req, req.params.id, true);
      const product = await store.transaction(async tx => {
        const r = await restaurantFor(req.params.id, tx);
        const where = { restaurantId: r.id, id: req.params.itemId };
        const item = await tx.find('menus', where, { attributes: { exclude: ['restaurantId'] } });
        requireValue(item, 'Item not found.', 404);
        requireValue(Object.keys(req.body).length > 0 && Object.keys(req.body).every(key => ['name', 'price', 'available'].includes(key)),
          'Unknown product property.');
        const v = { ...item, ...req.body };
        validateProduct(v);
        await tx.update('menus', where, req.body);
        return v;
      });
      res.json(product);
    },
    getQr: async (req, res) => {
      business(req, req.params.id, true);
      const r = await restaurantFor(req.params.id);
      res.json({ expiresAt: r.qrExpires });
    },
    rotateQr: async (req, res) => {
      business(req, req.params.id, true);
      const result = await store.transaction(async tx => {
        const r = await restaurantFor(req.params.id, tx);
        let code, qrDigest;
        do {
          code = newRestaurantCode();
          qrDigest = digest(code);
        } while (qrDigest === r.qrDigest);
        const image = await QRCode.toDataURL(code, { width: 370, margin: 4 });
        const expiresAt = new Date(Date.now() + 24 * 3600000).toISOString();
        await tx.update('restaurants', { id: r.id }, { qrDigest, qrExpires: expiresAt });
        await tx.remove('qrReceipts', { restaurantId: r.id });
        return { code, image, expiresAt };
      });
      res.json(result);
    },
    report: async (req, res) => {
      business(req, req.params.id, true);
      const r = await restaurantFor(req.params.id);
      const { start = '2000-01-01', end = '2099-12-31' } = req.query;
      requireValue(validDate(start) && validDate(end) && start <= end,
        'Choose a valid date range with the start before the end.', 422);

      // Narrow the SQL query to possible UTC dates, then compare exact local days.
      const dates = {};
      if (start > '0000-01-01') dates[Op.gte] = new Date(Date.parse(start) - day).toISOString();
      if (end < '9999-12-30') dates[Op.lt] = new Date(Date.parse(end) + 2 * day).toISOString();
      const where = { restaurantId: r.id };
      const [entryRows, orderRows, upcoming] = await Promise.all([
        store.list('entries', { ...where, joinedAt: dates }),
        store.list('orders', { ...where, createdAt: dates }),
        store.count('orders', { ...where, status: { [Op.ne]: 'Completed' } }),
      ]);
      const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: r.timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
      const inRange = value => {
        const date = localDate.format(new Date(value));
        return date >= start && date <= end;
      };
      const entries = entryRows.filter(entry => inRange(entry.joinedAt));
      const orders = await withOrderItems(store, orderRows.filter(order => inRange(order.createdAt)));
      const served = entries.filter(entry => entry.status === 'Served');
      const popular = Object.create(null);
      for (const order of orders) {
        for (const item of order.items) popular[item.name] = (popular[item.name] ?? 0) + item.quantity;
      }
      const localHour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', timeZone: r.timezone });
      const hours = {};
      for (const entry of entries) {
        const hour = localHour.format(new Date(entry.joinedAt));
        hours[hour] = (hours[hour] ?? 0) + 1;
      }
      const historical = entries.length / Math.max(1, (Date.parse(end) - Date.parse(start)) / day + 1);
      res.json({
        empty: !entries.length && !orders.length,
        customerCount: entries.length,
        orderCount: orders.length,
        averageWait: served.length ? Math.round(served.reduce((sum, entry) => sum + (Date.parse(entry.completedAt) - Date.parse(entry.joinedAt)) / 60000, 0) / served.length) : null,
        popularItems: Object.entries(popular).map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity),
        peakPeriods: Object.entries(hours).map(([hour, count]) => ({ hour, count })),
        demand: { label: 'Estimated daily demand', value: Math.ceil(Math.max(historical, upcoming)), method: 'Greater of historical daily average or outstanding pre-orders.' },
      });
    },
  };
}
