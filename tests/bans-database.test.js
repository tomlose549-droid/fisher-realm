import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cloudDatabase} from './helpers/cloud-db.js';

test('bans: real SQL authorization, reversal, overlapping events and unchanged saves',async t=>{
 const {db,call}=await cloudDatabase();t.after(()=>db.close());
 const device=randomUUID(),otherDevice=randomUUID();
 const login=(name,d=randomUUID())=>call('auth',{name,password:'001234',device:d});
 const a=await login('操作玩家'),b=await login('目标账号',device),sibling=await login('同设备账号',device),c=await login('另外玩家',otherDevice);
 const mod=(op,p={},who=a)=>call('moderation',{op,token:who.token,...p});
 const ban=(kind,p={})=>mod('ban',{target:b.profile.id,kind,request:randomUUID(),...p});
 const unban=id=>mod('unban',{ban:id,request:randomUUID()});
 const state=who=>call('state',{token:who.token,client:randomUUID()});
 await db.query('update fr_private.accounts set name_changed_at=now() where id=$1',[b.profile.id]);
 const before=(await db.query('select * from fr_private.documents order by account_id')).rows;
 const meta=(await db.query('select id,registered_device,name_changed_at from fr_private.accounts order by id')).rows;
 await t.test('independent login only accepts existing accounts, retains leading zeroes and never takes a save lease',async()=>{
  const oldQuota=(await db.query('select created_count from fr_private.devices where id=$1',[device])).rows[0].created_count;
  for(const action of ['auth','searcher_auth'])for(const p of [{},{password:null},{password:123456},{password:''}]){
   assert.equal((await call(action,{name:'目标账号',device,...p})).error,'INVALID_CREDENTIALS');
  }
  assert.equal((await call('searcher_auth',{name:'不存在',password:'001234',device})).error,'ACCOUNT_NOT_FOUND');
  assert.equal((await call('searcher_auth',{name:'目标账号',password:'123400',device})).error,'WRONG_PASSWORD');
  const website=await call('searcher_auth',{name:'目标账号',password:'001234',device});assert.equal(website.ok,true);assert.equal(website.profile.id,b.profile.id);
  assert.equal((await call('moderation',{op:'list',token:website.token})).ok,true);
  assert.equal((await call('searcher_logout',{token:website.token})).ok,true);
  assert.equal((await call('moderation',{op:'list',token:website.token})).error,'SESSION_EXPIRED');
  assert.equal((await call('moderation',{op:'list',token:b.token})).ok,true);
  assert.equal((await db.query('select created_count from fr_private.devices where id=$1',[device])).rows[0].created_count,oldQuota);
  assert.deepEqual((await db.query('select * from fr_private.documents order by account_id')).rows,before);
 });
 await t.test('guest, expired and directly accessed private functions rejected; ordinary player allowed',async()=>{
  assert.equal((await call('moderation',{op:'list'})).error,'SESSION_EXPIRED');
  assert.equal((await call('moderation',{op:'list',token:'bad'})).error,'SESSION_EXPIRED');
  await db.exec('set role anon');try{
   assert.equal((await mod('list')).ok,true);
   for(const table of ['bans','ban_members','ban_requests','ban_account_base','ban_device_base'])await assert.rejects(db.query('select * from fr_private.'+table));
   await assert.rejects(db.query('select fr_private.moderation($1::jsonb)',['{}']));
  }finally{await db.exec('reset role');}
  assert.equal((await mod('list',{},c)).ok,true);
 });
 await t.test('durations validated by server, not just UI',async()=>{
  for(const p of [{duration:9,unit:'minutes'},{duration:11,unit:'years'},{duration:0,unit:'days'},{duration:1.5,unit:'hours'},{duration:1000,unit:'unknown'},{duration:null,unit:'hours'}])assert.equal((await ban('temporary',p)).error,'INVALID_BAN_DURATION');
  assert.equal((await ban('other')).error,'INVALID_REQUEST');
  assert.equal((await mod('ban',{target:b.profile.id,kind:'temporary',duration:10,unit:'minutes'})).error,'INVALID_REQUEST');
 });
 let temporary,permanent;
 await t.test('temporary ban blocks login, saving, chatting and moderation; sibling unaffected',async()=>{
  temporary=await ban('temporary',{duration:10,unit:'minutes'});assert.equal(temporary.ok,true);assert.equal(temporary.affected,1);
  assert.equal((await login('目标账号')).error,'ACCOUNT_BLOCKED');
  assert.equal((await state(b)).error,'ACCOUNT_BLOCKED');
  assert.equal((await call('save',{token:b.token,client:randomUUID()})).error,'ACCOUNT_BLOCKED');
  assert.equal((await call('social',{token:b.token,op:'pulse'})).error,'ACCOUNT_BLOCKED');
  assert.equal((await mod('list',{},b)).error,'ACCOUNT_BLOCKED');
  assert.equal((await login('同设备账号')).ok,true);
 });
 await t.test('permanent ban follows registered browser, not all browsers ever logged in',async()=>{
  const visitor=await login('另外玩家',device);assert.equal(visitor.ok,true);
  permanent=await ban('permanent');assert.equal(permanent.ok,true);assert.equal(permanent.affected,2);
  assert.equal((await login('目标账号')).error,'ACCOUNT_BLOCKED');assert.equal((await login('同设备账号')).error,'ACCOUNT_BLOCKED');
  assert.equal((await login('新注册',device)).error,'BROWSER_BLOCKED');
  assert.equal((await state(visitor)).error,'ACCOUNT_BLOCKED');
  assert.equal((await login('另外玩家',otherDevice)).ok,true);
  const detail=await mod('detail',{target:b.profile.id});assert.equal(detail.person.disabled,true);assert.equal(detail.bans.length,2);
  assert.ok(!/password|registered_device|token|data|device_id/.test(JSON.stringify(detail)));
 });
 await t.test('revoking one permanent event restores only its accounts, preserving temporary restrictions',async()=>{
  const second=await ban('permanent');assert.equal(second.ok,true);
  assert.equal((await unban(permanent.ban)).ok,true);assert.equal((await login('同设备账号')).error,'ACCOUNT_BLOCKED');
  assert.equal((await unban(second.ban)).ok,true);assert.equal((await login('同设备账号')).ok,true);
  assert.equal((await login('目标账号')).error,'ACCOUNT_BLOCKED');
  assert.equal((await unban(temporary.ban)).ok,true);assert.equal((await login('目标账号')).ok,true);
  assert.equal((await unban(temporary.ban)).ok,true);
  assert.equal((await login('第三个账号',device)).error,'DEVICE_QUOTA');
 });
 await t.test('idempotent request after lost acknowledgement, cannot change payload on retry',async()=>{
  const p={target:b.profile.id,kind:'temporary',duration:10,unit:'years',request:randomUUID()};
  const first=await mod('ban',p),retry=await mod('ban',p);assert.equal(first.ok,true);assert.deepEqual(retry,first);
  assert.equal((await mod('ban',{...p,duration:1})).error,'INVALID_REQUEST');
  const r={ban:first.ban,request:randomUUID()};assert.deepEqual(await mod('unban',r),await mod('unban',r));
  const audit=(await db.query('select actor,revoked_by from fr_private.bans where id=$1',[first.ban])).rows[0];assert.equal(audit.actor,a.profile.id);assert.equal(audit.revoked_by,a.profile.id);
 });
 await t.test('expired temporary ban automatically permits login; literal search and bounded pages',async()=>{
  const event=await ban('temporary',{duration:10,unit:'minutes'});
  await db.query("update fr_private.bans set until_at=now()-interval '1 second' where id=$1",[event.ban]);
  await db.query('select fr_private.ban_refresh($1::uuid[],null)',[[b.profile.id]]);
  assert.equal((await login('目标账号')).ok,true);
  assert.equal((await mod('list',{query:'目标'})).people[0].id,b.profile.id);
  assert.equal((await mod('list',{query:'%'})).people.length,0);
  const seed=(await db.query('select password_hash from fr_private.accounts where id=$1',[c.profile.id])).rows[0];
  for(let i=0;i<28;i++)await db.query('insert into fr_private.accounts(name,name_key,password_hash,registered_device) values($1,$1,$2,$3)',['分页'+i,seed.password_hash,otherDevice]);
  const first=await mod('list',{query:'分页'}),last=await mod('list',{query:'分页',offset:25});assert.equal(first.people.length,25);assert.equal(first.hasMore,true);assert.equal(last.people.length,3);assert.equal(last.hasMore,false);
 });
 await t.test('multiple live temp bans, pre-existing bans, and unrelated account restrictions survive reversal',async()=>{
  const old=(await db.query("update fr_private.accounts set banned_until=now()+interval '2 hours' where id=$1 returning banned_until",[c.profile.id])).rows[0].banned_until;
  const p={target:c.profile.id,kind:'temporary',duration:1,unit:'days',request:randomUUID()};
  const r=await mod('ban',p);assert.equal(r.ok,true);await unban(r.ban);
  assert.deepEqual((await db.query('select banned_until from fr_private.accounts where id=$1',[c.profile.id])).rows[0].banned_until,old);
  const r1=await ban('temporary',{duration:1,unit:'hours'}),r2=await ban('temporary',{duration:2,unit:'hours'});await unban(r2.ban);assert.equal((await login('目标账号')).error,'ACCOUNT_BLOCKED');await unban(r1.ban);assert.equal((await login('目标账号')).ok,true);
  await db.query('update fr_private.accounts set banned_until=null where id=$1',[c.profile.id]);
 });
 await t.test('ban/unban never alters saved documents, quotas or name cooldown',async()=>{
  // Login obtains leases only through state(), and the blocked state request above never acquired one.
  assert.deepEqual((await db.query('select * from fr_private.documents order by account_id')).rows,before);
  assert.deepEqual((await db.query('select id,registered_device,name_changed_at from fr_private.accounts where id=any($1::uuid[]) order by id',[meta.map(x=>x.id)])).rows,meta);
  assert.equal((await db.query('select created_count from fr_private.devices where id=$1',[device])).rows[0].created_count,2);
 });
});
