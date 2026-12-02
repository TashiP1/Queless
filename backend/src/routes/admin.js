import express from 'express';
import { adminController } from '../controllers/admin.js';
import { requireValue } from '../rules.js';

export function createAdminRouter(store, access) {
  const router = express.Router();
  const admin = adminController(store, access);

  const requireAdmin = (req, res, next) => {
    requireValue(req.actor.role === 'admin', 'Administrator access required.', 403);
    next();
  };

  router.route('/staff')
    .get(access.authenticate, requireAdmin, admin.list)
    .post(access.authenticate, requireAdmin, admin.create);
  router.patch('/staff/:id', access.authenticate, requireAdmin, admin.setAccess);
  router.post('/restaurants', access.authenticate, requireAdmin, admin.createRestaurant);

  return router;
}
