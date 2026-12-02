import express from 'express';
import { apiKeysController } from '../controllers/apiKeys.js';

export function createApiKeysRouter(store, access) {
  const router = express.Router();
  const keys = apiKeysController(store, access);
  const { authenticate } = access;

  router.route('/restaurants/:id/api-keys')
    .get(authenticate, keys.list)
    .post(authenticate, keys.create);
  router.delete('/restaurants/:id/api-keys/:keyId', authenticate, keys.revoke);
  router.get('/integrations/restaurants/:id', keys.readRestaurant);

  return router;
}
