import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { openPostgresStore } from '../src/models/database.js';
import { createSequelize } from '../src/models/sequelize.js';
import { initializeTestDatabase } from '../test-support/database-fixture.js';

const testUrl = process.env.TEST_DATABASE_URL;
const appUrl = process.env.TEST_DATABASE_APP_URL;
test('PostgreSQL models coordinate API instances and preserve changes through restart', {
  skip: !testUrl && 'Set TEST_DATABASE_URL to a PostgreSQL test login with schema creation privileges.',
}, async () => {
  const schema = `queueless_test_${randomUUID().replaceAll('-', '')}`;
  const administrator = createSequelize(testUrl, schema);
  let created = false;
  const options = {
    adminEmail: 'administrator@example.test', adminPassword: 'local-test-password',
  };
  let store, server, base, secondStore, secondServer, secondBase;
  async function start() {
    const connection = appUrl ?? testUrl;
    const options = { schema, expectedRole: appUrl ? 'queueless_app' : undefined };
    store = await openPostgresStore(connection, options);
    server = createApp(store).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
    secondStore = await openPostgresStore(connection, options);
    secondServer = createApp(secondStore).listen(0, '127.0.0.1');
    await once(secondServer, 'listening');
    secondBase = `http://127.0.0.1:${secondServer.address().port}/api`;
  }
  async function stop() {
    if (secondServer) {
      await new Promise(resolve => secondServer.close(resolve));
      secondServer = null;
    }
    if (secondStore) {
      await secondStore.close();
      secondStore = null;
    }
    if (server) {
      await new Promise(resolve => server.close(resolve));
      server = null;
    }
    if (store) {
      await store.close();
      store = null;
    }
  }
  async function call(path, { token, method = 'GET', body, secret, origin = base, signal } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (secret) headers['X-API-Key'] = secret;
    const response = await fetch(origin + path, { method, headers, body: JSON.stringify(body), signal });
    return { status: response.status, data: await response.json(), headers: response.headers };
  }
  async function login(email, password = 'QueueLess123!') {
    const response = await call('/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(response.status, 200);
    return response.data.token;
  }
  const restaurant = '/restaurants/garden-bistro';
  const integration = '/integrations/restaurants/garden-bistro';

  try {
    await administrator.query(`CREATE SCHEMA ${schema}`);
    created = true;
    await administrator.transaction(tx => initializeTestDatabase(administrator, tx, options));
    if (appUrl) {
      const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
      const grants = readme.match(/### Database administrator grants\r?\n\s*```sql\r?\n([\s\S]+?)```/)?.[1];
      assert.ok(grants, 'The README must include the database administrator grants.');
      await administrator.query(grants.replace(/\bqueueless\b/g, schema));
    }
    await start();
    assert.equal((await call('/restaurants')).data.length, 2);
    const admin = await login(options.adminEmail, options.adminPassword);
    const manager = await login('manager@queueless.demo');
    const kitchen = await login('kitchen@queueless.demo');
    const newRestaurant = {
      method: 'POST', token: admin, body: {
        name: 'Test Café', cuisine: 'Bhutanese', city: 'Thimphu', address: 'Main Street',
        latitude: 27.47, longitude: 89.63, requestId: 'test-restaurant-1',
      },
    };
    assert.equal((await call('/admin/restaurants', { ...newRestaurant, token: manager })).status, 403);
    assert.equal((await call('/admin/restaurants', {
      ...newRestaurant, body: { ...newRestaurant.body, latitude: 100 },
    })).status, 400);
    const createdRestaurant = await call('/admin/restaurants', newRestaurant);
    assert.equal(createdRestaurant.status, 201);
    assert.equal(createdRestaurant.data.accepting, false);
    assert.equal(createdRestaurant.data.qrDigest, undefined);
    const retry = await call('/admin/restaurants', { ...newRestaurant, origin: secondBase });
    assert.equal(retry.status, 200);
    assert.equal(retry.data.id, createdRestaurant.data.id);
    const published = (await call('/restaurants', { origin: secondBase })).data
      .find(item => item.id === createdRestaurant.data.id);
    assert.deepEqual([published.address, published.latitude, published.longitude], ['Main Street', 27.47, 89.63]);
    assert.deepEqual((await call(`/restaurants/${published.id}/menu`)).data, []);
    const createdProduct = await call(restaurant + '/menu', {
      token: manager, method: 'POST',
      body: { name: 'Honey Cake', category: 'Desserts', price: 6.5, available: false, requestId: 'pg-menu-item' },
    });
    assert.equal(createdProduct.status, 201);
    const persistedMenu = await call(restaurant + '/menu', { origin: secondBase });
    assert.ok(persistedMenu.data.some(product => product.id === createdProduct.data.id && product.available === false));
    assert.equal((await call('/admin/staff', { token: manager })).status, 403);
    const staff = await call('/admin/staff', {
      token: admin, method: 'POST',
      body: { name: 'New Manager', email: 'new-manager@example.test', password: 'Manager1!', role: 'manager', restaurantId: 'mountain-cafe' },
    });
    assert.equal(staff.status, 201);
    assert.equal(staff.data.passwordHash, undefined);
    const mountainManager = await login('new-manager@example.test', 'Manager1!');
    await administrator.transaction(async transaction => {
      await administrator.models.restaurants.findByPk('garden-bistro', { transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
      const updated = await call('/restaurants/mountain-cafe/settings', {
        token: mountainManager, method: 'PATCH', body: { capacity: 4 }, signal: AbortSignal.timeout(5000),
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.data.capacity, 4);
      assert.equal((await call('/restaurants', { signal: AbortSignal.timeout(5000) })).status, 200);
    });
    assert.equal((await call('/auth/register', {
      method: 'POST', body: { name: 'Test Customer', email: 'guest@example.test', password: 'Guest12!', role: 'manager' },
    })).status, 201);
    const customer = await login('guest@example.test', 'Guest12!');

    const orderRequest = { token: customer, method: 'POST', body: {
      idempotencyKey: 'test-order-1', items: [{ itemId: 'chicken-burger', quantity: 2 }], collectionTime: '12:30',
    } };
    const orders = await Promise.all([
      call(restaurant + '/orders', orderRequest),
      call(restaurant + '/orders', { ...orderRequest, origin: secondBase }),
    ]);
    assert.deepEqual(orders.map(order => order.status).sort(), [200, 201]);
    const order = orders[0].data;
    assert.equal(orders[1].data.id, order.id);
    const qr = await call(restaurant + '/qr/rotate', { token: manager, method: 'POST', body: {} });
    assert.equal(qr.status, 200);
    assert.match(qr.data.image, /^data:image\/png;base64,/);
    const proof = await call(restaurant + '/verify-qr', { token: customer, method: 'POST', body: { code: qr.data.code } });
    assert.equal(proof.status, 200);
    const join = { token: customer, method: 'POST', body: { receipt: proof.data.receipt, name: 'Test Customer', partySize: 2, requestId: 'test-queue-1' } };
    const registrations = await Promise.all([
      call(restaurant + '/queue', join),
      call(restaurant + '/queue', { ...join, origin: secondBase }),
    ]);
    assert.deepEqual(registrations.map(entry => entry.status).sort(), [200, 201]);
    assert.equal(registrations[0].data.id, registrations[1].data.id);
    const entry = registrations[0].data;
    assert.equal((await call(restaurant + '/dashboard', { token: kitchen })).data.entries.length, 0);
    assert.equal((await call(`/entries/${entry.id}`, { token: kitchen, method: 'PATCH', body: { status: 'Absent' } })).status, 403);
    const move = position => call(`/entries/${entry.id}/position`, { token: manager, method: 'PATCH', body: { position } });
    assert.equal((await move(1)).data.position, 1);
    assert.equal((await move(5)).data.position, 5);
    for (const status of ['Preparing', 'Ready', 'Completed']) {
      const update = await call(`/orders/${order.id}`, { token: kitchen, method: 'PATCH', body: { status } });
      assert.equal(update.status, status === 'Completed' ? 403 : 200);
    }
    const key = await call(restaurant + '/api-keys', { token: manager, method: 'POST', body: { name: 'Counter display' } });
    assert.equal(key.status, 201);
    assert.equal((await call(integration)).status, 401);
    assert.equal((await call('/integrations/restaurants/mountain-cafe', { secret: key.data.secret })).status, 403);
    assert.equal((await call(integration, { secret: key.data.secret })).status, 200);
    assert.equal((await call('/me', { token: customer, origin: secondBase })).data.orders[0].queueEntryId, entry.id);
    const report = await call(restaurant + '/reports', { token: manager });
    assert.equal(report.status, 200);
    assert.equal(report.data.orderCount, 1);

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

    const history = ['history-a', 'history-b', 'history-c'];
    await administrator.models.orders.bulkCreate(history.map(id => ({
      id, restaurantId: 'garden-bistro', total: 0, collectionTime: '12:30', status: 'Completed',
      createdAt: '2025-01-01T12:00:00.000Z', updatedAt: '2025-01-01T12:00:00.000Z',
    })));
    const dashboard = (query, token = manager) => call(restaurant + '/dashboard?' + query, { token });
    const page = await dashboard('orderStatus=completed&limit=2');
    assert.equal(page.status, 200);
    assert.deepEqual(page.data.orders.map(o => o.id), ['history-c', 'history-b']);
    assert.ok(page.data.nextCursor);
    assert.equal(page.data.queueOrders[0].id, order.id);
    assert.equal(page.data.queueOrders[0].customerId, undefined);
    const next = await dashboard('orderStatus=completed&limit=2&cursor=' + page.data.nextCursor);
    assert.deepEqual(next.data.orders.map(o => o.id), ['history-a']);
    assert.equal(next.data.nextCursor, null);
    const active = await dashboard('orderStatus=active&limit=2', kitchen);
    assert.deepEqual(active.data.orders.map(o => o.id), [order.id]);
    assert.deepEqual(active.data.queueOrders, []);
    assert.equal((await dashboard('limit=51')).status, 400);
    assert.equal((await dashboard('cursor=invalid')).status, 400);

    const denied = await Promise.all(Array.from({ length: 12 }, (_, i) => call('/auth/login', {
      method: 'POST', origin: i % 2 ? base : secondBase,
      body: { email: 'missing@example.test', password: 'incorrect-password' },
    })));
    assert.equal(denied.filter(result => result.status === 401).length, 10);
    const throttled = denied.filter(result => result.status === 429);
    assert.equal(throttled.length, 2);
    assert.ok(throttled.every(result => Number(result.headers.get('Retry-After')) > 0));
    await administrator.models.loginAttempts.update({ expiresAt: new Date(0) }, { where: {} });
    assert.ok(await login('manager@queueless.demo'));
  } finally {
    try {
      await stop();
      if (created) await administrator.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await administrator.close();
    }
  }
});
