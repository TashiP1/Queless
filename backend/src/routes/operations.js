import express from 'express';
import { operationsController } from '../controllers/operations.js';

export function createOperationsRouter(store, access) {
  const router = express.Router();
  const operations = operationsController(store, access);
  const { authenticate } = access;

  router.get('/restaurants/:id/dashboard', authenticate, operations.dashboard);
  router.patch('/entries/:id', authenticate, operations.updateEntry);
  router.patch('/entries/:id/position', authenticate, operations.moveEntry);

  return router;
}
