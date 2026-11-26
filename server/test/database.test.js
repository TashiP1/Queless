import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/models/database.js';
import { seed } from '../src/store.js';

test('PostgreSQL models preserve queue, order, role and API key changes through restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'queueless-db-'));
  const dataPath = join(directory, 'postgres');
  const importPath = join(directory, 'store.json');
  const legacy = seed();
  legacy.restaurants[0].capacity = 7;
  const original = JSON.stringify(legacy);
  await writeFile(importPath, original);
  const options = {
    connectionString: '', dataPath, importPath, demoMode: true,
    adminEmail: 'administrator@example.test', adminPassword: 'local-test-password',
  };
  let store, server, base;
  async function start() {
    store = await openDatabase(options);
    server = createApp(store).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
  }
  async function stop() {
    if (server) {
      await new Promise(resolve => server.close(resolve));
      server = null;
    }
    if (store) {
      await store.close();
      store = null;
    }
  }
  async function call(path, { token, method = 'GET', body, secret } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (secret) headers['X-API-Key'] = secret;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  }
  async function login(email, password = 'QueueLess123!') {
    const response = await call('/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(response.status, 200);
    return response.data.token;
  }
  const restaurant = '/restaurants/garden-bistro';
  const integration = '/integrations/restaurants/garden-bistro';

  try {
    await start();
    assert.equal((await call('/restaurants')).data[0].capacity, 7);
    assert.equal(await readFile(importPath, 'utf8'), original);
    const admin = await login(options.adminEmail, options.adminPassword);
    const manager = await login('manager@queueless.demo');
    const kitchen = await login('kitchen@queueless.demo');
    assert.equal((await call('/admin/staff', { token: manager })).status, 403);
    const staff = await call('/admin/staff', {
      token: admin, method: 'POST',
      body: { name: 'New Manager', email: 'new-manager@example.test', password: 'demo-test-password', role: 'manager', restaurantId: 'mountain-cafe' },
    });
    assert.equal(staff.status, 201);
    assert.equal(staff.data.passwordHash, undefined);
    assert.equal((await call('/auth/register', {
      method: 'POST', body: { name: 'Test Customer', email: 'guest@example.test', password: 'local-test-password', role: 'manager' },
    })).status, 201);
    const customer = await login('guest@example.test', 'local-test-password');

    const orderRequest = { token: customer, method: 'POST', body: {
      idempotencyKey: 'test-order-1', items: [{ itemId: 'chicken-burger', quantity: 2 }], collectionTime: '12:30',
    } };
    const orders = await Promise.all([call(restaurant + '/orders', orderRequest), call(restaurant + '/orders', orderRequest)]);
    assert.deepEqual(orders.map(order => order.status).sort(), [200, 201]);
    const order = orders[0].data;
    assert.equal(orders[1].data.id, order.id);
    const qr = await call(restaurant + '/qr/rotate', { token: manager, method: 'POST', body: {} });
    assert.equal(qr.status, 200);
    assert.match(qr.data.image, /^data:image\/png;base64,/);
    const proof = await call(restaurant + '/verify-qr', { token: customer, method: 'POST', body: { code: qr.data.code } });
    assert.equal(proof.status, 200);
    const join = { token: customer, method: 'POST', body: { receipt: proof.data.receipt, name: 'Test Customer', partySize: 2, requestId: 'test-queue-1' } };
    const registrations = await Promise.all([call(restaurant + '/queue', join), call(restaurant + '/queue', join)]);
    assert.deepEqual(registrations.map(entry => entry.status).sort(), [200, 201]);
    assert.equal(registrations[0].data.id, registrations[1].data.id);
    const entry = registrations[0].data;
    assert.equal((await call(restaurant + '/dashboard', { token: kitchen })).data.entries.length, 0);
    assert.equal((await call(`/entries/${entry.id}`, { token: kitchen, method: 'PATCH', body: { status: 'Absent' } })).status, 403);
    for (const status of ['Preparing', 'Ready', 'Completed']) {
      const update = await call(`/orders/${order.id}`, { token: kitchen, method: 'PATCH', body: { status } });
      assert.equal(update.status, status === 'Completed' ? 403 : 200);
    }
    const key = await call(restaurant + '/api-keys', { token: manager, method: 'POST', body: { name: 'Counter display' } });
    assert.equal(key.status, 201);
    assert.equal((await call(integration)).status, 401);
    assert.equal((await call('/integrations/restaurants/mountain-cafe', { secret: key.data.secret })).status, 403);
    assert.equal((await call(integration, { secret: key.data.secret })).status, 200);

    await stop();
    await start();
    const activity = await call('/me', { token: customer });
    assert.equal(activity.data.orders[0].queueEntryId, entry.id);
    assert.equal(activity.data.orders[0].total, 24);
    assert.equal(activity.data.orders[0].status, 'Ready');
    assert.equal(activity.data.entries[0].position, 5);
    assert.equal((await call(restaurant + '/qr', { token: manager })).data.code, undefined);
    const list = await call(restaurant + '/api-keys', { token: manager });
    assert.equal(list.data[0].name, 'Counter display');
    assert.equal(list.data[0].digest, undefined);
    assert.equal(list.data[0].secret, undefined);
    assert.equal((await call(integration, { secret: key.data.secret })).status, 200);
    assert.equal((await call(restaurant + '/api-keys/' + key.data.id, { token: manager, method: 'DELETE' })).status, 200);
    assert.equal((await call(integration, { secret: key.data.secret })).status, 401);
  } finally {
    await stop();
    await rm(directory, { recursive: true, force: true });
  }
});
