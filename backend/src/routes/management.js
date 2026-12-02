import express from 'express';
import { managementController } from '../controllers/management.js';

export function createManagementRouter(store, access) {
  const router = express.Router();
  const management = managementController(store, access);
  const { authenticate } = access;

  router.patch('/restaurants/:id/settings', authenticate, management.updateSettings);
  router.post('/restaurants/:id/menu', authenticate, management.createProduct);
  router.patch('/restaurants/:id/menu/:itemId', authenticate, management.updateProduct);
  router.get('/restaurants/:id/qr', authenticate, management.getQr);
  router.post('/restaurants/:id/qr/rotate', authenticate, management.rotateQr);
  router.get('/restaurants/:id/reports', authenticate, management.report);

  return router;
}
