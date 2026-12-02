import express from 'express';
import cors from 'cors';
import { HttpError } from './rules.js';
import { accessFor } from './middleware/access.js';
import { createAdminRouter } from './routes/admin.js';
import { createApiKeysRouter } from './routes/apiKeys.js';
import { createAuthRouter } from './routes/auth.js';
import { createManagementRouter } from './routes/management.js';
import { createOperationsRouter } from './routes/operations.js';
import { createOrdersRouter } from './routes/orders.js';
import { createQueueRouter } from './routes/queue.js';
import { createRestaurantsRouter } from './routes/restaurants.js';

export function createApp(store) {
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
  api.use(createRestaurantsRouter(store, access));
  api.use(createAuthRouter(store, access));
  api.use(createQueueRouter(store, access));
  api.use(createOrdersRouter(store, access));
  api.use(createOperationsRouter(store, access));
  api.use(createManagementRouter(store, access));
  api.use(createApiKeysRouter(store, access));
  api.use('/admin', createAdminRouter(store, access));
  api.use((req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use('/api', api);

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.original?.code === '23505' && err.original.constraint === 'users_email_key') {
      return res.status(409).json({ error: 'An account already uses this email address.' });
    }
    const malformed = err.type === 'entity.parse.failed';
    const status = err instanceof HttpError ? err.status : malformed ? 400 : err.type === 'entity.too.large' ? 413 : 500;
    if (status === 500) console.error('QueueLess request failed', err.cause?.code ?? err.code ?? err.name);
    const error = status === 500 ? 'Unable to save your request. Please retry.' : malformed ? 'Invalid JSON request.' : err.message;
    res.status(status).json({ error });
  });
  return app;
}
