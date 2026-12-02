import { Op } from 'sequelize';
import { seed } from './seed.js';

function matches(row, where) {
  if (where[Op.or] && !where[Op.or].some(branch => matches(row, branch))) return false;
  return Object.entries(where).every(([key, value]) => {
    const actual = row[key];
    if (value === null) return actual == null;
    if (typeof value !== 'object') return actual === value;
    return Object.getOwnPropertySymbols(value).every(operator => {
      const operand = value[operator];
      switch (operator) {
        case Op.in: return operand.includes(actual);
        case Op.ne: return operand === null ? actual != null : actual != null && actual !== operand;
        case Op.gt: return actual != null && actual > operand;
        case Op.gte: return actual != null && actual >= operand;
        case Op.lt: return actual != null && actual < operand;
        case Op.lte: return actual != null && actual <= operand;
        default: throw new Error('Unsupported test query operator');
      }
    });
  });
}

function compare(a, b, order) {
  for (const [key, direction] of order) {
    if (a[key] === b[key]) continue;
    if (a[key] == null) return 1;
    if (b[key] == null) return -1;
    return (a[key] < b[key] ? -1 : 1) * (direction.startsWith('DESC') ? -1 : 1);
  }
  return 0;
}

export class MemoryStore {
  data = { ...seed(), loginAttempts: [] };
  pending = Promise.resolve();

  rows(table, where) {
    if (table === 'menus') {
      return Object.entries(this.data.menus).flatMap(([restaurantId, items]) =>
        items.map(item => ({ ...item, restaurantId }))).filter(row => matches(row, where));
    }
    if (table === 'orderItems') {
      return this.data.orders.flatMap(order => order.items.map((item, line) =>
        ({ ...item, orderId: order.id, line }))).filter(row => matches(row, where));
    }
    if (table === 'users') {
      return this.data.users.filter(user => matches({ active: true, ...user }, where));
    }
    return this.data[table].filter(row => matches(row, where));
  }

  list(table, where, { attributes, order, limit } = {}) {
    let rows = this.rows(table, where);
    if (order) rows.sort((a, b) => compare(a, b, order));
    if (limit !== undefined) rows = rows.slice(0, limit);
    return rows.map(row => {
      const copy = { ...row };
      if (table === 'users') copy.active ??= true;
      if (table === 'orders') delete copy.items;
      if (Array.isArray(attributes)) return Object.fromEntries(attributes.map(key => [key, copy[key]]));
      for (const key of attributes?.exclude ?? []) delete copy[key];
      return copy;
    });
  }

  find(table, where, options) {
    return this.list(table, where, { ...options, limit: 1 })[0] ?? null;
  }

  count(table, where) {
    return this.rows(table, where).length;
  }

  insert(table, row) {
    if (table === 'menus') {
      const { restaurantId, ...item } = row;
      (this.data.menus[restaurantId] ??= []).push(item);
      return;
    }
    this.data[table].push(table === 'orders' ? { ...row, items: [] } : { ...row });
  }

  insertMany(table, rows) {
    if (table !== 'orderItems') throw new Error('Unsupported test insert table');
    for (const { orderId, line, ...item } of rows) {
      this.data.orders.find(order => order.id === orderId).items[line] = item;
    }
  }

  update(table, where, values) {
    if (table === 'menus') {
      for (const item of this.data.menus[where.restaurantId].filter(item => item.id === where.id)) Object.assign(item, values);
      return;
    }
    for (const row of this.rows(table, where)) Object.assign(row, values);
  }

  remove(table, where) {
    this.data[table] = this.data[table].filter(row => !matches(row, where));
  }

  reserveLoginAttempt(key, attemptId, limit, windowSeconds) {
    return this.transaction(tx => {
      const now = Date.now();
      const bucket = tx.find('loginAttempts', { key });
      const expires = bucket && Date.parse(bucket.expiresAt);
      const deadline = expires > now ? expires : now + windowSeconds * 1000;
      const attempts = expires > now ? Math.min(bucket.attempts + 1, limit + 1) : 1;
      const values = { attemptId, attempts, expiresAt: new Date(deadline).toISOString() };
      if (bucket) tx.update('loginAttempts', { key }, values);
      else tx.insert('loginAttempts', { key, ...values });
      return { allowed: attempts <= limit, retryAfter: Math.ceil((deadline - now) / 1000) };
    });
  }

  transaction(work) {
    const result = this.pending.then(async () => {
      const transaction = Object.create(MemoryStore.prototype);
      transaction.data = structuredClone(this.data);
      const value = await work(transaction);
      this.data = transaction.data;
      return value;
    });
    this.pending = result.catch(() => {});
    return result;
  }
}
