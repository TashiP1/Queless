import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { MemoryStore } from './memory-store.js';

export const credentials = role => ({
  email: `${role}@queueless.demo`,
  password: 'QueueLess123!',
});

export async function startTestApi(t) {
  const store = new MemoryStore();
  const server = createApp(store).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function call(path, { method = 'GET', body, token } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  }

  async function login(role) {
    const result = await call('/auth/login', { method: 'POST', body: credentials(role) });
    assert.equal(result.status, 200, `Expected the ${role} fixture account to sign in`);
    return result.data;
  }

  return { store, call, login };
}
