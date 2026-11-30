import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cloudDatabase} from './helpers/cloud-db.js';

test('cloud: real PostgreSQL registration, migration, isolation, leases and atomic save transactions',async t=>{
  const {db,call}=await cloudDatabase();t.after(()=>db.close());
  const device=randomUUID(),client=randomUUID();
  const auth=(name,password='001234',extra={})=>call('auth',{name,password,device,...extra});
  const first=await auth('小鱼');assert.equal(first.ok,true);assert.equal(first.created,true);
  const token=first.token;assert.match(token,/^[a-f0-9]{64}$/);assert.equal(JSON.stringify(first).includes('password'),false);
  await t.test('names are unique, wrong password cannot create, leading zeros preserved',async()=>{
    assert.equal((await auth('小鱼','111111')).error,'WRONG_PASSWORD');
    assert.equal((await auth('小鱼','1234')).error,'INVALID_CREDENTIALS');
    assert.equal((await auth('小鱼')).profile.id,first.profile.id);
    assert.equal((await auth('十一个字的名字超过十个字')).error,'INVALID_CREDENTIALS');
    assert.equal((await auth('number',123456)).error,'INVALID_CREDENTIALS');
    assert.equal((await db.query('select count(*)::int n from fr_private.accounts')).rows[0].n,1);
    const hashes=(await db.query('select password_hash from fr_private.accounts')).rows;
    assert.match(hashes[0].password_hash,/^\$2[ab]\$12\$/);assert.notEqual(hashes[0].password_hash,'001234');
  });
  const second=await auth('other');assert.equal(second.ok,true);
  await t.test('cumulative browser quota, foreign login and salted equal passwords',async()=>{
    assert.equal((await auth('third')).error,'DEVICE_QUOTA');
    assert.equal((await auth('小鱼','001234',{device:randomUUID()})).ok,true);
    const rows=(await db.query('select password_hash from fr_private.accounts')).rows;
    assert.notEqual(rows[0].password_hash,rows[1].password_hash);
  });
  let state=await call('state',{token,client});assert.equal(state.writable,true);
  const save=structuredClone(state.data);save.slots[0].data.inventory.items.push({name:'罗非鱼',id:'test'});save.revision++;
  const write={token,client,epoch:state.epoch,revision:state.revision,request:randomUUID(),data:save};
  await t.test('CAS and request replay never overwrite a different save',async()=>{
    assert.equal((await call('save',write)).revision,1);
    const heartbeat=await call('state',{token,client,revision:1});assert.equal(heartbeat.unchanged,true);assert.equal(Object.hasOwn(heartbeat,'data'),false);
    assert.equal((await call('save',write)).revision,1);
    assert.equal((await call('save',{...write,data:{...save,revision:2}})).error,'INVALID_REQUEST');
    assert.equal((await call('save',{...write,request:randomUUID()})).error,'SAVE_CONFLICT');
    const other=await call('state',{token:second.token,client:randomUUID()});assert.equal(other.data.slots[0].data.inventory.items.length,0);
  });
  await t.test('lease takeover fences the old device, preserves server progress',async()=>{
    const nextClient=randomUUID();assert.equal((await call('state',{token,client:nextClient})).writable,false);
    const takeover=await call('state',{token,client:nextClient,takeover:true});assert.equal(takeover.writable,true);assert.ok(takeover.epoch>state.epoch);
    assert.deepEqual(takeover.data,save);
    assert.equal((await call('save',{...write,revision:1,request:randomUUID()})).error,'WRITER_CHANGED');
    state=await call('state',{token,client,takeover:true});
  });
  await t.test('malformed canonical saves rejected without changing cloud state',async()=>{
    const invalid=[{}, {...save,slots:[]},{...save,revision:null},{...save,revision:-1},{...save,activeId:'2'},
      {...save,slots:[save.slots[0],save.slots[0]]}, {...save,slots:[{id:'1',data:{}}]}, {...save,revision:9007199254740992}];
    for(const data of invalid)assert.equal((await call('save',{...write,epoch:state.epoch,revision:1,request:randomUUID(),data})).error,'INVALID_SAVE',JSON.stringify(data));
    assert.equal((await call('state',{token,client})).revision,1);
  });
  await t.test('legacy import binds only once and failed import rolls back new account and quota',async()=>{
    const source=randomUUID(),importDevice=randomUUID(),legacy=structuredClone(save);
    const imported=await auth('old player','001234',{device:importDevice,legacy,source});assert.equal(imported.imported,true);
    assert.equal((await call('state',{token:imported.token,client:randomUUID()})).data.slots[0].data.inventory.items.length,1);
    const denied=await auth('copy','001234',{device:importDevice,legacy,source});assert.equal(denied.error,'LEGACY_ALREADY_BOUND');
    assert.equal((await db.query('select created_count from fr_private.devices where id=$1',[importDevice])).rows[0].created_count,1);
    legacy.revision=99;legacy.slots[0].createdAt='different';
    assert.equal((await auth('copy','001234',{device:importDevice,legacy,source:randomUUID()})).error,'LEGACY_ALREADY_BOUND');
    assert.equal((await auth('old player','001234',{device:importDevice,legacy,source})).imported,true);
  });
  await t.test('auth throttle persists across failed RPCs',async()=>{
    for(let i=0;i<8;i++)assert.equal((await auth('other','000000')).error,'WRONG_PASSWORD');
    assert.equal((await auth('other')).error,'RATE_LIMIT');
    await db.exec("update fr_private.attempts set until_at=now()-interval '1 minute'");
    assert.equal((await auth('other')).ok,true);
  });
  await t.test('anonymous callers can only use guarded RPC; expiry/logout and bans enforced',async()=>{
    await db.exec('set role anon');
    try{
      await assert.rejects(db.query('select * from fr_private.accounts'));
      await assert.rejects(db.query('select fr_private.empty_save()'));
      assert.equal((await call('state',{token:'made-up',client})).error,'SESSION_EXPIRED');
      assert.equal((await call('state',{token,client})).ok,true);
    }finally{await db.exec('reset role');}
    await db.query('update fr_private.accounts set disabled=true where id=$1',[first.profile.id]);
    assert.equal((await call('state',{token,client})).error,'ACCOUNT_BLOCKED');
    await db.query('update fr_private.accounts set disabled=false where id=$1',[first.profile.id]);
    assert.equal((await call('logout',{token,client})).ok,true);
    assert.equal((await call('state',{token,client})).error,'SESSION_EXPIRED');
  });
});
