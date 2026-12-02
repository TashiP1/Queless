import express from 'express';
import { ordersController } from '../controllers/orders.js';

export function createOrdersRouter(store, access) {
  const router = express.Router();
  const orders = ordersController(store, access);
  const { authenticate, customerOnly } = access;

  router.post('/restaurants/:id/orders', authenticate, customerOnly, orders.placeOrder);
  router.patch('/orders/:id', authenticate, orders.updateOrder);

  return router;
}
