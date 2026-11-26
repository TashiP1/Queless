import { randomUUID } from 'node:crypto';
import { checkPassword, passwordHash } from '../store.js';
import { newToken, timestamp } from '../credentials.js';
import { entryView, requireValue } from '../rules.js';

export function authController(store) {
  const attempts = new Map();
  return {
    register: async (req, res) => {
      const { name, email, password } = req.body;
      requireValue(typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 60, 'Enter a name of up to 60 characters.');
      requireValue(typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), 'Enter a valid email address.');
      requireValue(typeof password === 'string' && password.length >= 12 && password.length <= 128, 'Use a password of 12 to 128 characters.');
      const normalized = email.toLowerCase().trim();
      requireValue(!store.data.users.some(user => user.email === normalized), 'An account already uses this email address.', 409);
      await store.transaction(data => data.users.push({
        id: randomUUID(), name: name.trim(), email: normalized, passwordHash: passwordHash(password), role: 'customer', active: true,
      }));
      res.status(201).json({ ok: true });
    },
    login: async (req,res) => {
      const key = req.ip;
      const now = Date.now();
      const count = attempts.get(key);
      requireValue(!count || now > count.until || count.value < 10,'Too many attempts. Try again in a minute.',429);
      if (attempts.size > 10000) attempts.clear();
      attempts.set(key,{value: count && now < count.until ? count.value + 1 : 1,until: now + 60000});
      const {email,password} = req.body;
      requireValue(typeof email === 'string' && typeof password === 'string' && password.length < 256,'Enter your email and password.');
      const user = store.data.users.find(u => u.email === email.toLowerCase().trim());
      requireValue(user && user.active !== false && checkPassword(password,user.passwordHash),'Incorrect email or password.',401);
      attempts.delete(key);
      const session = {token:newToken(),userId:user.id,expiresAt:new Date(now + 8*3600000).toISOString()};
      await store.transaction(d => {
        d.sessions = d.sessions.filter(s => Date.parse(s.expiresAt) > now);
        d.sessions.push({ ...session, token: store.sessionId ? store.sessionId(session.token) : session.token });
      });
      const {passwordHash,...safeUser} = user;
      res.json({...session,user:safeUser});
    },
    logout: async (req,res) => {await store.transaction(d => {d.sessions=d.sessions.filter(s=>s.token!==req.sessionId);}); res.json({ok:true});},
    myActivity: (req,res) => {
      const d = store.data;
      res.json({entries:d.entries.filter(e => e.customerId === req.actor.id).map(e=>entryView(d,e)),orders:d.orders.filter(o=>o.customerId===req.actor.id),serverTime:timestamp()});
    },
  };
}
