import { randomUUID } from 'node:crypto';
import { requireValue } from '../rules.js';
import { passwordHash } from '../store.js';

const staffRoles = ['staff', 'kitchen', 'manager'];
const summary = ({ id, name, email, role, restaurantId, active }) => ({
  id, name, email, role, restaurantId, active: active !== false,
});

export function adminController(store, { restaurantFor }) {
  return {
    list: (req, res) => {
      res.json(store.data.users.filter(user => staffRoles.includes(user.role)).map(summary));
    },
    create: async (req, res) => {
      const { name, email, password, role, restaurantId } = req.body;
      requireValue(staffRoles.includes(role), 'Choose a staff, kitchen or manager role.');
      restaurantFor(restaurantId);
      requireValue(typeof name === 'string' && name.trim().length > 0 && name.length <= 60, 'Enter a name of up to 60 characters.');
      requireValue(typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), 'Enter a valid email address.');
      requireValue(typeof password === 'string' && password.length >= 12 && password.length <= 128, 'Use a password of 12 to 128 characters.');
      const normalized = email.trim().toLowerCase();
      requireValue(!store.data.users.some(user => user.email === normalized), 'An account already uses this email address.', 409);
      const user = { id: randomUUID(), name: name.trim(), email: normalized, passwordHash: passwordHash(password), role, restaurantId, active: true };
      await store.transaction(data => data.users.push(user));
      res.status(201).json(summary(user));
    },
    setAccess: async (req, res) => {
      const user = store.data.users.find(user => user.id === req.params.id && staffRoles.includes(user.role));
      requireValue(user, 'Staff account not found.', 404);
      const { active } = req.body;
      requireValue(typeof active === 'boolean', 'Choose whether the account is active.');
      await store.transaction(data => {
        user.active = active;
        if (!active) data.sessions = data.sessions.filter(session => session.userId !== user.id);
      });
      res.json(summary(user));
    },
  };
}
