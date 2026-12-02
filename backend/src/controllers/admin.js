import { randomUUID } from 'node:crypto';
import { Op, UniqueConstraintError } from 'sequelize';
import { publicRestaurant, requireValue } from '../rules.js';
import { digest, hashPassword, newToken, timestamp } from '../credentials.js';
import { writeLock } from '../models/queries.js';
import passwordPolicy from '../../../shared/passwordPolicy.js';

const staffRoles = ['staff', 'kitchen', 'manager'];
const staffFilter = { [Op.in]: staffRoles };
const summary = ({ id, name, email, role, restaurantId, active }) => ({
  id, name, email, role, restaurantId, active: active !== false,
});
const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const requiredText = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;

export function adminController(store, { restaurantFor }) {
  return {
    createRestaurant: async (req, res) => {
      const { name, cuisine, city, address, latitude, longitude, open = '08:00', close = '22:00',
        timezone = 'Asia/Thimphu', requestId } = req.body;
      requireValue(requiredText(name, 80) && requiredText(cuisine, 60) && requiredText(city, 60) && requiredText(address, 180),
        'Enter a restaurant name, cuisine, city and address.');
      requireValue(Number.isFinite(latitude) && Math.abs(latitude) <= 85 && Number.isFinite(longitude) && Math.abs(longitude) <= 180,
        'Enter valid latitude and longitude for the map.');
      requireValue(validTime(open) && validTime(close) && open < close, 'Enter valid opening and closing hours.');
      requireValue(requiredText(timezone, 80), 'Enter a valid time zone.');
      try {
        new Intl.DateTimeFormat('en', { timeZone: timezone.trim() });
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        requireValue(false, 'Enter a valid time zone, such as Asia/Thimphu.');
      }
      requireValue(requestId === undefined || (typeof requestId === 'string' && /^[a-zA-Z0-9-]{8,128}$/.test(requestId)),
        'Invalid submission reference.');
      const id = requestId === undefined ? randomUUID() : `restaurant-${digest(requestId).slice(0, 32)}`;
      const restaurant = {
        id, name: name.trim(), cuisine: cuisine.trim(), city: city.trim(), address: address.trim(), latitude, longitude,
        tagline: '', distance: '', image: 'restaurant', open, close, timezone: timezone.trim(), capacity: 2,
        defaultServiceMinutes: 6, accepting: false, qrDigest: digest(newToken()), qrExpires: timestamp(),
      };
      let result;
      try {
        result = await store.transaction(async tx => {
          const existing = await tx.find('restaurants', { id });
          if (existing) return { status: 200, restaurant: existing };
          await tx.insert('restaurants', restaurant);
          return { status: 201, restaurant };
        });
      } catch (error) {
        if (!(error instanceof UniqueConstraintError) || requestId === undefined) throw error;
        const existing = await store.find('restaurants', { id });
        if (!existing) throw error;
        result = { status: 200, restaurant: existing };
      }
      res.status(result.status).json(publicRestaurant({ entries: [], services: [] }, result.restaurant, 0));
    },
    list: async (req, res) => {
      const staff = await store.list('users', { role: staffFilter }, { attributes: { exclude: ['passwordHash'] } });
      res.json(staff.map(summary));
    },
    create: async (req, res) => {
      const { name, email, password, role, restaurantId } = req.body;
      requireValue(staffRoles.includes(role), 'Choose a staff, kitchen or manager role.');
      requireValue(typeof restaurantId === 'string', 'Restaurant not found.', 404);
      await restaurantFor(restaurantId);
      requireValue(typeof name === 'string' && name.trim().length > 0 && name.length <= 60, 'Enter a name of up to 60 characters.');
      requireValue(typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), 'Enter a valid email address.');
      requireValue(passwordPolicy.isValidPassword(password), passwordPolicy.passwordRequirement);
      const normalized = email.trim().toLowerCase();
      const user = { id: randomUUID(), email: normalized, passwordHash: await hashPassword(password), name: name.trim(), role, restaurantId, active: true };
      await store.transaction(async tx => {
        requireValue(!await tx.find('users', { email: normalized }), 'An account already uses this email address.', 409);
        await tx.insert('users', user);
      });
      res.status(201).json(summary(user));
    },
    setAccess: async (req, res) => {
      const { active } = req.body;
      const user = await store.transaction(async tx => {
        const account = await tx.find('users', { id: req.params.id, role: staffFilter }, writeLock);
        requireValue(account, 'Staff account not found.', 404);
        requireValue(typeof active === 'boolean', 'Choose whether the account is active.');
        await tx.update('users', { id: account.id }, { active });
        if (!active) await tx.remove('sessions', { userId: account.id });
        return { ...account, active };
      });
      res.json(summary(user));
    },
  };
}
