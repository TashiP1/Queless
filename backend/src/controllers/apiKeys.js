import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { digest, newToken, timestamp } from '../credentials.js';
import { restaurantPreview, writeLock } from '../models/queries.js';
import { requireValue } from '../rules.js';

const metadata = ({ digest, ...key }) => key;

export function apiKeysController(store, { restaurantFor, business }) {
  return {
    list: async (req, res) => {
      business(req, req.params.id, true);
      const keys = await store.list('apiKeys', { restaurantId: req.params.id });
      res.json(keys.map(metadata));
    },
    create: async (req, res) => {
      business(req, req.params.id, true);
      const { name, expiresInDays = 30 } = req.body;
      requireValue(typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 60, 'Enter a key name of up to 60 characters.');
      requireValue(Number.isInteger(expiresInDays) && expiresInDays >= 1 && expiresInDays <= 90, 'Set expiration between 1 and 90 days.');
      const secret = `ql_${newToken()}`;
      const key = {
        id: randomUUID(), restaurantId: req.params.id, name: name.trim(), digest: digest(secret),
        createdAt: timestamp(), expiresAt: new Date(Date.now() + expiresInDays * 86400000).toISOString(), revokedAt: null,
      };
      await store.transaction(tx => tx.insert('apiKeys', key));
      res.status(201).json({ ...metadata(key), secret });
    },
    revoke: async (req, res) => {
      business(req, req.params.id, true);
      const where = { id: req.params.keyId, restaurantId: req.params.id };
      const key = await store.transaction(async tx => {
        const current = await tx.find('apiKeys', where, writeLock);
        requireValue(current, 'API key not found.', 404);
        if (current.revokedAt) return current;
        const revokedAt = timestamp();
        await tx.update('apiKeys', where, { revokedAt });
        return { ...current, revokedAt };
      });
      res.json(metadata(key));
    },
    readRestaurant: async (req, res) => {
      const secret = req.get('X-API-Key');
      requireValue(typeof secret === 'string' && /^ql_[a-f0-9]{64}$/.test(secret), 'A valid API key is required.', 401);
      const key = await store.find('apiKeys', { digest: digest(secret), revokedAt: null, expiresAt: { [Op.gt]: timestamp() } });
      requireValue(key, 'A valid API key is required.', 401);
      requireValue(key.restaurantId === req.params.id, 'This key belongs to another restaurant.', 403);
      const restaurant = await restaurantFor(key.restaurantId);
      const [preview, menu] = await Promise.all([
        restaurantPreview(store, restaurant),
        store.list('menus', { restaurantId: restaurant.id, available: true }, { attributes: { exclude: ['restaurantId'] } }),
      ]);
      res.json({ restaurant: preview, menu });
    },
  };
}
