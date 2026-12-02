import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { digest, passwordHash } from '../src/credentials.js';
import { MemoryStore } from '../test-support/memory-store.js';

const store=new MemoryStore();
let server,base;
before(async()=>{server=createApp(store).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));base=`http://127.0.0.1:${server.address().port}/api`;});
after(()=>new Promise(resolve=>server.close(resolve)));
async function call(path,{method='GET',body,token}={}) {
  const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
}
const credentials=role=>({email:`${role}@queueless.demo`,password:'QueueLess123!'});
const login=async role=>(await call('/auth/login',{method:'POST',body:credentials(role)})).data;

test('all three account roles sign in and receive their server-assigned role',async()=>{
  for(const role of ['customer','staff','manager']) {
    const result=await call('/auth/login',{method:'POST',body:{...credentials(role),role:'manager'}});
    assert.equal(result.status,200);assert.equal(result.data.user.role,role);
    assert.equal(result.data.user.passwordHash,undefined);assert.equal(result.data.user.password,undefined);
    assert.ok(result.data.token.length>=64);
    if(role==='customer') {
      assert.equal((await call('/restaurants/garden-bistro/dashboard',{token:result.data.token})).status,403);
    } else assert.equal((await call('/restaurants/garden-bistro/dashboard',{token:result.data.token})).status,200);
  }
});
test('invalid credentials cannot sign in and anonymous registration is disabled',async()=>{
  assert.equal((await call('/auth/login',{method:'POST',body:{...credentials('customer'),password:'wrong'}})).status,401);
  assert.equal((await call('/customers',{method:'POST',body:{}})).status,404);
  assert.equal((await call('/me')).status,401);
});
test('customer history stays with the account across sign-out and sign-in',async()=>{
  const first=await login('customer');
  const receipt=(await call('/restaurants/garden-bistro/verify-qr',{method:'POST',token:first.token,body:{code:'GARDEN-2026'}})).data.receipt;
  const entry=await call('/restaurants/garden-bistro/queue',{method:'POST',token:first.token,body:{receipt,name:'Tashi',partySize:2}});
  assert.equal(entry.status,201);
  const logout=await call('/auth/logout',{method:'POST',token:first.token,body:{}});assert.equal(logout.status,200);
  assert.equal((await call('/me',{token:first.token})).status,401);
  const second=await login('customer');
  assert.equal(second.user.id,first.user.id);assert.notEqual(second.token,first.token);
  const me=await call('/me',{token:second.token});assert.equal(me.data.entries[0].id,entry.data.id);
  const staff=await login('staff');assert.equal((await call('/me',{token:staff.token})).data.entries.length,0);
});
test('expired sessions cannot use a customer reference to bypass login',async()=>{
  const customer=await login('customer');
  store.data.sessions.find(s=>s.token===digest(customer.token)).expiresAt='2000-01-01T00:00:00Z';
  assert.equal((await call('/me',{token:customer.token})).status,401);
  assert.equal((await call('/me',{token:'old-anonymous-token'})).status,401);
});

test('customer and staff account creation enforce the same password rules', async () => {
  const admin = { email: 'policy-admin@example.test', password: 'legacy-test-password' };
  store.data.users.push({
    id: 'policy-admin', name: 'Policy Admin', email: admin.email, role: 'admin',
    active: true, passwordHash: passwordHash(admin.password),
  });
  const signedIn = await call('/auth/login', { method: 'POST', body: admin });
  assert.equal(signedIn.status, 200);
  const token = signedIn.data.token;
  const createCustomer = password => call('/auth/register', {
    method: 'POST', body: { name: 'New Customer', email: 'policy-customer@example.test', password },
  });
  const createManager = password => call('/admin/staff', {
    method: 'POST', token,
    body: { name: 'New Manager', email: 'policy-manager@example.test', password, role: 'manager', restaurantId: 'garden-bistro' },
  });

  for (const password of ['Abc1!xy', 'abcd123!', 'Abcdefg!', 'Abcd1234', 'Abcd123 ', 'Aa1!' + 'x'.repeat(125)]) {
    assert.equal((await createCustomer(password)).status, 400);
    assert.equal((await createManager(password)).status, 400);
  }
  assert.equal((await createCustomer('Abcd12!x')).status, 201);
  assert.equal((await createManager('Mnop34!y')).status, 201);
});
