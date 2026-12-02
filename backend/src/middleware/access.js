import { Op } from 'sequelize';
import { digest, timestamp } from '../credentials.js';
import { writeLock } from '../models/queries.js';
import { requireValue } from '../rules.js';

export function accessFor(store) {
  const restaurantFor = async (id, transaction) => {
    const r = await (transaction ?? store).find('restaurants', { id }, transaction ? writeLock : undefined);
    requireValue(r, 'Restaurant not found.', 404);
    return r;
  };
  const authenticate = async (req, res, next) => {
    const bearer = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    requireValue(bearer, 'Please sign in again.', 401);
    const token = digest(bearer);
    const session = await store.find('sessions', { token, expiresAt: { [Op.gt]: timestamp() } });
    requireValue(session, 'Please sign in again.', 401);
    const user = await store.find('users', { id: session.userId, active: true }, {
      attributes: ['id', 'role', 'restaurantId'],
    });
    requireValue(user, 'Please sign in again.', 401);
    req.actor = user;
    req.sessionId = token;
    next();
  };
  const customerOnly = (req, res, next) => {
    requireValue(req.actor.role === 'customer', 'Customer access required.', 403);
    next();
  };
  const business = (req, id, manager = false, orderAccess = false) => {
    const roles = orderAccess ? ['staff', 'kitchen', 'manager'] : ['staff', 'manager'];
    requireValue(roles.includes(req.actor.role) && req.actor.restaurantId === id, 'You do not have access to this restaurant.', 403);
    if (manager) requireValue(req.actor.role === 'manager', 'Manager access required.', 403);
  };
  const findOwned = async (source, table, id, req, options) => {
    const item = await source.find(table, { id }, options);
    requireValue(item, 'Record not found.', 404);
    requireValue(req.actor.role === 'customer' ? item.customerId === req.actor.id : item.restaurantId === req.actor.restaurantId, 'Access denied.', 403);
    return item;
  };
  return { restaurantFor, authenticate, customerOnly, business, findOwned };
}
