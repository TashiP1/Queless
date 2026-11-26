import express from 'express';
import cors from 'cors';
import { Store } from './store.js';
import { HttpError, requireValue } from './rules.js';
import { accessFor } from './middleware/access.js';
import { restaurantsController } from './controllers/restaurants.js';
import { authController } from './controllers/auth.js';
import { queueController } from './controllers/queue.js';
import { ordersController } from './controllers/orders.js';
import { operationsController } from './controllers/operations.js';
import { managementController } from './controllers/management.js';
import { apiKeysController } from './controllers/apiKeys.js';
import { adminController } from './controllers/admin.js';

export function createApp(store = new Store(null)) {
  const app = express();
  const api = express.Router();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map(origin => origin.trim()).filter(Boolean);
  api.use(cors({ origin: origins }));
  api.use(express.json({ limit: '32kb' }));
  api.use((req, res, next) => {
    req.body ??= {};
    res.set('Cache-Control', 'no-store');
    next();
  });

  const access = accessFor(store);
  const { authenticate, customerOnly } = access;
  const restaurants = restaurantsController(store, access);
  const auth = authController(store);
  const queue = queueController(store, access);
  const orders = ordersController(store, access);
  const operations = operationsController(store, access);
  const management = managementController(store, access);
  const keys = apiKeysController(store, access);
  const admin = adminController(store, access);
  const adminOnly = req => requireValue(req.actor.role === 'admin', 'Administrator access required.', 403);

  const handle = (controller, ...checks) => (req, res) => {
    const work = () => {
      for (const check of checks) check(req);
      return controller(req, res);
    };
    return store.run ? store.run(work) : work();
  };
  api.get('/health', handle(restaurants.health));
  api.get('/restaurants', handle(restaurants.listRestaurants));
  api.get('/restaurants/:id/menu', handle(restaurants.listMenu));
  api.post('/auth/register', handle(auth.register));
  api.post('/auth/login', handle(auth.login));
  api.post('/auth/logout', handle(auth.logout, authenticate));
  api.get('/me', handle(auth.myActivity, authenticate));
  api.post('/restaurants/:id/verify-qr', handle(queue.verifyQr, authenticate, customerOnly));
  api.post('/restaurants/:id/queue', handle(queue.joinQueue, authenticate, customerOnly));
  api.post('/restaurants/:id/orders', handle(orders.placeOrder, authenticate, customerOnly));
  api.get('/restaurants/:id/dashboard', handle(operations.dashboard, authenticate));
  api.patch('/entries/:id', handle(operations.updateEntry, authenticate));
  api.patch('/entries/:id/position', handle(operations.moveEntry, authenticate));
  api.patch('/orders/:id', handle(orders.updateOrder, authenticate));
  api.patch('/restaurants/:id/settings', handle(management.updateSettings, authenticate));
  api.patch('/restaurants/:id/menu/:itemId', handle(management.updateProduct, authenticate));
  api.get('/restaurants/:id/qr', handle(management.getQr, authenticate));
  api.post('/restaurants/:id/qr/rotate', handle(management.rotateQr, authenticate));
  api.get('/restaurants/:id/reports', handle(management.report, authenticate));
  api.get('/restaurants/:id/api-keys', handle(keys.list, authenticate));
  api.post('/restaurants/:id/api-keys', handle(keys.create, authenticate));
  api.delete('/restaurants/:id/api-keys/:keyId', handle(keys.revoke, authenticate));
  api.get('/integrations/restaurants/:id', handle(keys.readRestaurant));
  api.get('/admin/staff', handle(admin.list, authenticate, adminOnly));
  api.post('/admin/staff', handle(admin.create, authenticate, adminOnly));
  api.patch('/admin/staff/:id', handle(admin.setAccess, authenticate, adminOnly));
  api.use((req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use('/api', api);

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const malformed = err.type === 'entity.parse.failed';
    const status = err instanceof HttpError ? err.status : malformed ? 400 : err.type === 'entity.too.large' ? 413 : 500;
    if (status === 500) console.error('QueueLess request failed', err.cause?.code ?? err.code ?? err.name);
    const error = status === 500 ? 'Unable to save your request. Please retry.' : malformed ? 'Invalid JSON request.' : err.message;
    res.status(status).json({ error });
  });
  return app;
}
