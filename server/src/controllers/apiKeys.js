import { randomUUID } from 'node:crypto';
import { digest, newToken, timestamp } from '../credentials.js';
import { publicRestaurant, requireValue } from '../rules.js';

function metadata({ digest, ...key }) {
  return key;
}

export function apiKeysController(store, { restaurantFor, business }) {
  return {
    list: (req, res) => {
      business(req, req.params.id, true);
      res.json(store.data.apiKeys.filter(key => key.restaurantId === req.params.id).map(metadata));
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
      await store.transaction(data => data.apiKeys.push(key));
      res.status(201).json({ ...metadata(key), secret });
    },
    revoke: async (req, res) => {
      business(req, req.params.id, true);
      const key = store.data.apiKeys.find(key => key.id === req.params.keyId && key.restaurantId === req.params.id);
      requireValue(key, 'API key not found.', 404);
      if (!key.revokedAt) await store.transaction(() => { key.revokedAt = timestamp(); });
      res.json(metadata(key));
    },
    readRestaurant: (req, res) => {
      const secret = req.get('X-API-Key');
      requireValue(typeof secret === 'string' && /^ql_[a-f0-9]{64}$/.test(secret), 'A valid API key is required.', 401);
      const hash = digest(secret);
      const key = store.data.apiKeys.find(key => key.digest === hash);
      requireValue(key && !key.revokedAt && Date.parse(key.expiresAt) > Date.now(), 'A valid API key is required.', 401);
      requireValue(key.restaurantId === req.params.id, 'This key belongs to another restaurant.', 403);
      res.json({
        restaurant: publicRestaurant(store.data, restaurantFor(key.restaurantId)),
        menu: store.data.menus[key.restaurantId].filter(item => item.available),
      });
    },
  };
}
