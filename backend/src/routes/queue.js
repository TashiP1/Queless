import express from 'express';
import { queueController } from '../controllers/queue.js';

export function createQueueRouter(store, access) {
  const router = express.Router();
  const queue = queueController(store, access);
  const { authenticate, customerOnly } = access;

  router.post('/restaurants/:id/verify-qr', authenticate, customerOnly, queue.verifyQr);
  router.post('/restaurants/:id/queue', authenticate, customerOnly, queue.joinQueue);

  return router;
}
