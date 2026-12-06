import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cloudDatabase} from './helpers/cloud-db.js';

test('public name directory is read-only, bounded, literal and never grants moderation',async t=>{
 const {db,call}=await cloudDatabase();t.after(()=>db.close());
 const a=await call('auth',{name:'目录玩家',password:'001234',device:randomUUID()});
 const b=await call('auth',{name:'目录封禁',password:'001234',device:randomUUID()});
 await db.query('update fr_private.accounts set disabled=true where id=$1',[b.profile.id]);
 const docs=(await db.query('select * from fr_private.documents order by account_id')).rows;
 const devices=(await db.query('select * from fr_private.devices order by id')).rows;
 const sessions=(await db.query('select count(*)::int n from fr_private.sessions')).rows[0].n;
 await db.exec('set role anon');try{
  const r=await call('directory');assert.equal(r.ok,true);assert.equal(r.total,2);assert.equal(r.people.length,2);assert.equal(r.hasMore,false);
  for(const p of r.people)assert.deepEqual(Object.keys(p).sort(),['id','name']);assert.ok(r.people.some(p=>p.id===b.profile.id));
  for(const op of ['list','detail','ban','unban'])assert.equal((await call('moderation',{op,target:b.profile.id,kind:'permanent',request:randomUUID()})).error,'SESSION_EXPIRED');
  await assert.rejects(db.query('select fr_private.searcher_directory($1::jsonb)',['{}']));
  await assert.rejects(db.query('select * from fr_private.accounts'));
 }finally{await db.exec('reset role');}
 for(const query of ['%','_','不存在'])assert.equal((await call('directory',{query})).people.length,0);
 assert.equal((await call('directory',{query:'目录玩'})).people[0].id,a.profile.id);
 assert.equal((await call('directory',{query:'x'.repeat(41)})).error,'INVALID_REQUEST');
 for(const offset of [-1,1000001,'bad'])assert.equal((await call('directory',{offset})).error,'INVALID_REQUEST');
 const seed=(await db.query('select password_hash,registered_device from fr_private.accounts where id=$1',[a.profile.id])).rows[0];
 for(let i=0;i<53;i++)await db.query('insert into fr_private.accounts(name,name_key,password_hash,registered_device) values($1,$1,$2,$3)',['目录分页'+i,seed.password_hash,seed.registered_device]);
 const first=await call('directory',{query:'目录分页'}),second=await call('directory',{query:'目录分页',offset:50});assert.equal(first.total,53);assert.equal(first.people.length,50);assert.equal(first.hasMore,true);assert.equal(second.people.length,3);assert.equal(second.hasMore,false);
 assert.equal(new Set([...first.people,...second.people].map(p=>p.id)).size,53);
 assert.deepEqual((await db.query('select * from fr_private.documents order by account_id')).rows,docs);
 assert.deepEqual((await db.query('select * from fr_private.devices order by id')).rows,devices);
 assert.equal((await db.query('select count(*)::int n from fr_private.sessions')).rows[0].n,sessions);
});
