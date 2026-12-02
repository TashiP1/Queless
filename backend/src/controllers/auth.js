import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { checkPassword, digest, newToken, hashPassword, timestamp } from '../credentials.js';
import { viewEntry, withOrderItems, writeLock } from '../models/queries.js';
import { requireValue } from '../rules.js';
import passwordPolicy from '../../../shared/passwordPolicy.js';

export function authController(store) {
  return {
    register: async (req, res) => {
      const { name, email, password } = req.body;
      requireValue(typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 60, 'Enter a name of up to 60 characters.');
      requireValue(typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), 'Enter a valid email address.');
      requireValue(passwordPolicy.isValidPassword(password), passwordPolicy.passwordRequirement);
      const normalized = email.toLowerCase().trim();
      const passwordHash = await hashPassword(password);
      await store.transaction(async tx => {
        requireValue(!await tx.find('users', { email: normalized }), 'An account already uses this email address.', 409);
        await tx.insert('users', {
          id: randomUUID(), name: name.trim(), email: normalized, passwordHash, role: 'customer', active: true,
        });
      });
      res.status(201).json({ ok: true });
    },
    login: async (req, res) => {
      const key = digest(req.ip);
      const attemptId = randomUUID();
      const { allowed, retryAfter } = await store.reserveLoginAttempt(key, attemptId, 10, 60);
      if (!allowed) res.set('Retry-After', String(retryAfter));
      requireValue(allowed, 'Too many attempts. Try again in a minute.', 429);
      const { email, password } = req.body;
      requireValue(typeof email === 'string' && typeof password === 'string' && password.length < 256, 'Enter your email and password.');
      const candidate = await store.find('users', { email: email.toLowerCase().trim(), active: true });
      requireValue(candidate && await checkPassword(password, candidate.passwordHash), 'Incorrect email or password.', 401);

      const session = { token: newToken(), userId: candidate.id, expiresAt: new Date(Date.now() + 8 * 3600000).toISOString() };
      const user = await store.transaction(async tx => {
        const current = await tx.find('users', { id: candidate.id, active: true }, writeLock);
        requireValue(current && current.passwordHash === candidate.passwordHash, 'Incorrect email or password.', 401);
        await tx.remove('sessions', { userId: current.id, expiresAt: { [Op.lte]: timestamp() } });
        await tx.insert('sessions', { ...session, token: digest(session.token) });
        // A later request may have reserved another attempt while this password was checked.
        await tx.remove('loginAttempts', { key, attemptId });
        return current;
      });
      const { passwordHash, ...safeUser } = user;
      res.json({ ...session, user: safeUser });
    },
    logout: async (req, res) => {
      await store.transaction(tx => tx.remove('sessions', { token: req.sessionId }));
      res.json({ ok: true });
    },
    myActivity: async (req, res) => {
      const where = { customerId: req.actor.id };
      const [entries, orders] = await Promise.all([store.list('entries', where), store.list('orders', where)]);
      const restaurants = new Map();
      for (const id of new Set(entries.map(entry => entry.restaurantId))) {
        restaurants.set(id, await store.find('restaurants', { id }));
      }
      const [views, orderViews] = await Promise.all([
        Promise.all(entries.map(entry => viewEntry(store, restaurants.get(entry.restaurantId), entry))),
        withOrderItems(store, orders),
      ]);
      res.json({ entries: views, orders: orderViews, serverTime: timestamp() });
    },
  };
}
