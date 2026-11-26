import { requireValue } from '../rules.js';

export function accessFor(store) {
  const restaurantFor = id => {
    const r = store.data.restaurants.find(r => r.id === id);
    requireValue(r, 'Restaurant not found.', 404); return r;
  };
  const authenticate = req => {
    const bearer = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const token = bearer && (store.sessionId ? store.sessionId(bearer) : bearer);
    const session = store.data.sessions.find(s => s.token === token && Date.parse(s.expiresAt) > Date.now());
    const user = session && store.data.users.find(u => u.id === session.userId);
    requireValue(user && user.active !== false, 'Please sign in again.', 401);
    req.actor = user;
    req.sessionId = token;
  };
  const customerOnly = req => requireValue(req.actor.role === 'customer','Customer access required.',403);
  const business = (req,id,manager = false,orderAccess = false) => {
    const roles = orderAccess ? ['staff', 'kitchen', 'manager'] : ['staff', 'manager'];
    requireValue(roles.includes(req.actor.role) && req.actor.restaurantId === id, 'You do not have access to this restaurant.',403);
    if (manager) requireValue(req.actor.role === 'manager','Manager access required.',403);
  };
  const findOwned = (list,id,req) => {
    const item = list.find(x => x.id === id);
    requireValue(item,'Record not found.',404);
    requireValue(req.actor.role === 'customer' ? item.customerId === req.actor.id : item.restaurantId === req.actor.restaurantId,'Access denied.',403);
    return item;
  };
  return { restaurantFor, authenticate, customerOnly, business, findOwned };
}
