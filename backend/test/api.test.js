import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { passwordHash } from '../src/credentials.js';
import { MemoryStore } from '../test-support/memory-store.js';
import { randomUUID } from 'node:crypto';
import { waitFor } from '../src/rules.js';

let server,base;
const store=new MemoryStore();
before(async()=>{server=createApp(store).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));base=`http://127.0.0.1:${server.address().port}/api`;});
after(()=>new Promise(resolve=>server.close(resolve)));
async function call(path,{method='GET',body,token}={}){
  const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
}
async function customer(){
  const id=randomUUID();const email=`${id}@queueless.demo`;
  store.data.users.push({id,email,name:'Test customer',role:'customer',passwordHash:passwordHash('QueueLess123!')});
  return (await call('/auth/login',{method:'POST',body:{email,password:'QueueLess123!'}})).data.token;
}
async function login(role){return (await call('/auth/login',{method:'POST',body:{email:`${role}@queueless.demo`,password:'QueueLess123!'}})).data.token;}
async function proof(token,code='GARDEN-2026',id='garden-bistro'){return (await call(`/restaurants/${id}/verify-qr`,{method:'POST',token,body:{code}})).data.receipt;}

test('restaurant previews expose wait but never expose QR secrets',async()=>{
  const r=await call('/restaurants');assert.equal(r.status,200);assert.equal(r.data[0].estimatedWait,12);assert.equal(r.data[0].qrDigest,undefined);
});
test('UC-01 validates on-site QR, registers once, calculates position, and isolates customer records',async()=>{
  const token=await customer();
  const bad=await call('/restaurants/garden-bistro/verify-qr',{method:'POST',token,body:{code:'MOUNTAIN-2026'}});assert.equal(bad.status,403);
  const receipt=await proof(token);
  const body={receipt,name:'Tashi',partySize:2};
  const a=await call('/restaurants/garden-bistro/queue',{method:'POST',token,body});
  assert.equal(a.status,201);assert.equal(a.data.position,5);assert.equal(a.data.estimatedWait,12);
  const b=await call('/restaurants/garden-bistro/queue',{method:'POST',token,body});assert.equal(b.data.id,a.data.id);assert.equal(b.status,200);
  const stranger=await customer();const me=await call('/me',{token:stranger});assert.equal(me.data.entries.length,0);
  const denied=await call(`/entries/${a.data.id}`,{method:'PATCH',token:stranger,body:{status:'Absent'}});assert.equal(denied.status,403);
});
test('closed queue and expired QR cannot create registrations',async()=>{
  const token=await customer();const receipt=await proof(token);const r=store.data.restaurants[0];const before=store.data.entries.length;
  r.accepting=false;
  const response=await call('/restaurants/garden-bistro/queue',{method:'POST',token,body:{receipt,name:'Guest',partySize:1}});
  assert.equal(response.status,409);assert.equal(store.data.entries.length,before);r.accepting=true;
  const expiry=r.qrExpires;r.qrExpires='2000-01-01T00:00:00Z';assert.equal((await call('/restaurants/garden-bistro/verify-qr',{method:'POST',token,body:{code:'GARDEN-2026'}})).status,403);r.qrExpires=expiry;
});
test('pre-orders validate quantities and hours, preserve prices, retry once and link after QR registration',async()=>{
  const token=await customer();const baseBody={items:[{itemId:'chicken-burger',quantity:2}],collectionTime:'12:30',idempotencyKey:'order-retry-test'};
  for(const body of [{...baseBody,collectionTime:'25:00'},{...baseBody,collectionTime:'23:00'},{...baseBody,items:[{itemId:'chicken-burger',quantity:0}]},{...baseBody,items:[{itemId:'chicken-burger',quantity:1.5}]}])assert.equal((await call('/restaurants/garden-bistro/orders',{method:'POST',token,body})).status,400);
  const a=await call('/restaurants/garden-bistro/orders',{method:'POST',token,body:baseBody});assert.equal(a.status,201);assert.equal(a.data.total,24);assert.equal(a.data.queueEntryId,null);
  const b=await call('/restaurants/garden-bistro/orders',{method:'POST',token,body:baseBody});assert.equal(b.data.id,a.data.id);
  const receipt=await proof(token);const entry=await call('/restaurants/garden-bistro/queue',{method:'POST',token,body:{receipt,name:'Sonam',partySize:1}});
  const me=(await call('/me',{token})).data;assert.equal(me.orders[0].queueEntryId,entry.data.id);assert.equal(me.orders[0].items[0].price,12);
});
test('RBAC rejects unauthenticated, customer, staff-setting and cross-business requests',async()=>{
  const ct=await customer(),st=await login('staff'),mt=await login('manager');
  assert.equal((await call('/restaurants/garden-bistro/dashboard')).status,401);
  assert.equal((await call('/restaurants/garden-bistro/dashboard',{token:ct})).status,403);
  assert.equal((await call('/restaurants/garden-bistro/settings',{method:'PATCH',token:st,body:{capacity:3}})).status,403);
  assert.equal((await call('/restaurants/mountain-cafe/settings',{method:'PATCH',token:mt,body:{capacity:3}})).status,403);
  assert.equal((await call('/restaurants/garden-bistro/settings',{method:'PATCH',token:mt,body:{capacity:-1}})).status,400);
  assert.equal((await call('/restaurants/garden-bistro/settings',{method:'PATCH',token:mt,body:{capacity:0}})).status,200);
  assert.equal((await call('/restaurants')).data[0].estimatedWait,null);
  await call('/restaurants/garden-bistro/settings',{method:'PATCH',token:mt,body:{capacity:2}});
});
test('staff order transitions cannot skip steps',async()=>{
  const token=await login('staff');const order=store.data.orders[0];
  assert.equal((await call(`/orders/${order.id}`,{method:'PATCH',token,body:{status:'Ready'}})).status,422);
  for(const status of ['Preparing','Ready','Completed'])assert.equal((await call(`/orders/${order.id}`,{method:'PATCH',token,body:{status}})).status,200);
  assert.equal((await call(`/orders/${order.id}`,{method:'PATCH',token,body:{status:'Preparing'}})).status,422);
});
test('wait uses configurable default until five service measurements exist',()=>{
  const r=store.data.restaurants[0];const saved=store.data.services;
  store.data.services=Array.from({length:4},()=>({restaurantId:r.id,minutes:2}));assert.equal(waitFor(store.data,r,4),12);
  store.data.services.push({restaurantId:r.id,minutes:2});assert.equal(waitFor(store.data,r,4),4);assert.equal(waitFor(store.data,r,0),0);store.data.services=saved;
});
test('reports reject reversed ranges and return No data for an empty period',async()=>{
  const token=await login('manager');assert.equal((await call('/restaurants/garden-bistro/reports?start=2026-11-05&end=2026-11-01',{token})).status,422);
  assert.equal((await call('/restaurants/garden-bistro/reports?start=2001-01-01&end=2001-01-02',{token})).data.empty,true);
});
test('QR rotation invalidates previous code and pending receipts',async()=>{
  const ct=await customer(),mt=await login('manager');const receipt=await proof(ct);
  const rotated=await call('/restaurants/garden-bistro/qr/rotate',{method:'POST',token:mt,body:{}});assert.equal(rotated.status,200);
  assert.match(rotated.data.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.match(rotated.data.image, /^data:image\/png;base64,/);
  const current = await call('/restaurants/garden-bistro/verify-qr', {
    method:'POST', token:ct, body:{code:` ${rotated.data.code.toLowerCase()} `},
  });
  assert.equal(current.status, 200);
  assert.ok(current.data.receipt);
  assert.equal((await call('/restaurants/garden-bistro/verify-qr',{method:'POST',token:ct,body:{code:'GARDEN-2026'}})).status,403);
  assert.equal((await call('/restaurants/garden-bistro/queue',{method:'POST',token:ct,body:{receipt,name:'Guest',partySize:1}})).status,403);
});
test('100 concurrent queue preview requests with 500 active entries complete correctly',async()=>{
  const saved=store.data.entries;
  store.data.entries=Array.from({length:500},(_,i)=>({id:`load-${i}`,restaurantId:'garden-bistro',status:'Waiting',joinedAt:new Date().toISOString()}));
  const times=await Promise.all(Array.from({length:100},async()=>{const start=performance.now();const r=await call('/restaurants');assert.equal(r.status,200);assert.equal(r.data[0].queueLength,500);return performance.now()-start;}));
  store.data.entries=saved;
  times.sort((a,b)=>a-b);console.log(`Queue previews: 100 concurrent / 500 entries, p95 ${Math.round(times[94])} ms (memory adapter).`);
  assert.ok(times[94]<2000,'95% of normal requests should complete within 2 seconds locally');
});

test('managers can add orderable menu items only at their own restaurant', async () => {
  const manager = await login('manager');
  const staff = await login('staff');
  const customerToken = await customer();
  const menuPath = '/restaurants/garden-bistro/menu';
  const details = { name: '  Honey Cake ', description: 'With local honey', category: 'Desserts', price: 6.5, requestId: 'new-menu-item-1' };
  const submit = (token, body = details, path = menuPath) => call(path, { method: 'POST', token, body });
  assert.equal((await submit(staff)).status, 403);
  assert.equal((await submit(customerToken)).status, 403);
  assert.equal((await submit(manager, details, '/restaurants/mountain-cafe/menu')).status, 403);
  assert.equal((await submit(manager, { ...details, price: -1 })).status, 400);

  const results = await Promise.all([submit(manager), submit(manager)]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 201]);
  const item = results.find(result => result.status === 201).data;
  assert.equal(item.id, results.find(result => result.status === 200).data.id);
  assert.equal(item.name, 'Honey Cake');
  assert.equal(item.available, true);
  const menu = await call(menuPath);
  assert.equal(menu.data.filter(product => product.id === item.id).length, 1);
  assert.equal((await call('/restaurants/mountain-cafe/menu')).data.some(product => product.id === item.id), false);
  const order = await call('/restaurants/garden-bistro/orders', {
    method: 'POST', token: customerToken,
    body: { items: [{ itemId: item.id, quantity: 2 }], collectionTime: '12:30', idempotencyKey: 'new-menu-item-order' },
  });
  assert.equal(order.status, 201);
  assert.equal(order.data.total, 13);
});
