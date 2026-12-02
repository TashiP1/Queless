import express from 'express';
import { authController } from '../controllers/auth.js';

export function createAuthRouter(store, { authenticate }) {
  const router = express.Router();
  const auth = authController(store);

  router.post('/auth/register', auth.register);
  router.post('/auth/login', auth.login);
  router.post('/auth/logout', authenticate, auth.logout);
  router.get('/me', authenticate, auth.myActivity);

  return router;
}
