import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cloudDatabase} from './helpers/cloud-db.js';

test('social: PostgreSQL authorization, friendships, profile cooldown and offline text history',async t=>{
 const {db,call}=await cloudDatabase();t.after(()=>db.close());
 const create=async name=>{const r=await call('auth',{name,password:'001234',device:randomUUID()});assert.equal(r.ok,true);return r;};
 const a=await create('小鱼王'),b=await create('小鱼友'),c=await create('旁观者');
 const social=(who,op,p={})=>call('social',{token:who.token,op,...p});
 const aId=a.profile.id,bId=b.profile.id,cId=c.profile.id;
 const before=(await db.query('select account_id,data,revision,writer,epoch from fr_private.documents order by account_id')).rows;
 await t.test('guest/expired/banned sessions rejected, private tables and functions denied',async()=>{
   assert.equal((await call('social',{op:'contacts'})).error,'SESSION_EXPIRED');
   await db.exec('set role anon');try{
     await assert.rejects(db.query('select * from fr_private.messages'));
     await assert.rejects(db.query('select fr_private.social($1::jsonb)',['{}']));
     assert.equal((await social(a,'pulse')).ok,true);
   }finally{await db.exec('reset role');}
   await db.query('update fr_private.accounts set banned_until=now()+interval \'1 hour\' where id=$1',[cId]);
   assert.equal((await social(c,'pulse')).error,'ACCOUNT_BLOCKED');
   await db.query('update fr_private.accounts set banned_until=null where id=$1',[cId]);
 });
 await t.test('blank search shows online players; substring, literal wildcard, online-first and pagination',async()=>{
   await social(b,'pulse');await social(c,'pulse');
   let r=await social(a,'contacts',{view:'search',query:'小鱼'});assert.deepEqual(r.people.map(p=>p.name),['小鱼友']);
   assert.ok(r.people.every(p=>!JSON.stringify(p).match(/password|registered_device|token|name_key/)));
   r=await social(a,'contacts',{view:'search',query:'%'});assert.equal(r.people.length,0);
   await db.query("update fr_private.accounts set last_seen_at=now()-interval '2 minutes' where id=$1",[bId]);
   r=await social(a,'contacts',{view:'search'});assert.deepEqual(r.people.map(p=>p.id),[cId]);
   r=await social(a,'contacts',{view:'search',query:'小鱼'});assert.equal(r.people[0].online,false);
 });
 await t.test('request replay, crossed requests, rejection and reciprocal friendship',async()=>{
   assert.equal((await social(a,'request',{peer:aId})).error,'INVALID_REQUEST');
   assert.equal((await social(a,'request',{peer:bId})).ok,true);
   assert.equal((await social(a,'request',{peer:bId})).ok,true);
   assert.equal((await social(b,'request',{peer:aId})).error,'REQUEST_INCOMING');
   let r=await social(b,'contacts');assert.equal(r.requestCount,1);assert.equal(r.requests[0].id,aId);
   assert.equal((await social(c,'accept',{peer:aId})).error,'REQUEST_GONE');
   assert.equal((await social(b,'reject',{peer:aId})).ok,true);assert.equal((await social(b,'contacts')).requests.length,0);
   await social(a,'request',{peer:bId});assert.equal((await social(b,'accept',{peer:aId})).ok,true);
   assert.equal((await social(b,'accept',{peer:aId})).ok,true);
   assert.equal((await social(a,'contacts')).people[0].id,bId);
   assert.equal((await social(b,'contacts')).people[0].id,aId);
   assert.equal((await db.query('select count(*)::int n from fr_private.friendships')).rows[0].n,1);
 });
 await t.test('max10 incoming; no registration quota change and paginated search retains all matches',async()=>{
   const seed=(await db.query('select registered_device,password_hash from fr_private.accounts where id=$1',[aId])).rows[0];
   const players=[];
   for(let i=0;i<55;i++){
     const id=randomUUID(),name='分页'+String(i).padStart(2,'0');players.push(id);
     await db.query('insert into fr_private.accounts(id,name,name_key,password_hash,registered_device,last_seen_at) values($1,$2,$2,$3,$4,now())',[id,name,seed.password_hash,seed.registered_device]);
   }
   for(const id of players.slice(0,10))await db.query('insert into fr_private.friend_requests(sender,recipient) values($1,$2)',[id,cId]);
   assert.equal((await social(a,'request',{peer:cId})).error,'INBOX_FULL');
   const r=await social(a,'contacts',{view:'search',query:'分页'});assert.equal(r.people.length,50);assert.equal(r.hasMore,true);
   const next=await social(a,'contacts',{view:'search',query:'分页',after:r.people.at(-1).cursor});assert.equal(next.people.length,5);assert.equal(next.hasMore,false);
   assert.equal(new Set([...r.people,...next.people].map(p=>p.id)).size,55);
   assert.equal((await social(c,'contacts')).requestCount,10);
 });
 let firstMessage;
 await t.test('friend-only send, idempotent retry, validation, offline delivery and unread counts',async()=>{
   const request=randomUUID(),text='<img src=x onerror=alert(1)>\n你好';
   assert.equal((await social(c,'send',{peer:bId,request,text})).error,'FRIEND_REQUIRED');
   let r=await social(a,'send',{peer:bId,request,text});assert.equal(r.ok,true);firstMessage=r.message;
   r=await social(a,'send',{peer:bId,request,text});assert.equal(r.message.id,firstMessage.id);
   assert.equal((await social(a,'send',{peer:bId,request,text:'changed'})).error,'INVALID_REQUEST');
   for(const text of ['', ' '.repeat(5),'x'.repeat(1001),'bad\u0001'])assert.equal((await social(a,'send',{peer:bId,request:randomUUID(),text})).ok,false);
   r=await social(b,'contacts');assert.equal(r.people[0].unread,1);
   r=await social(b,'history',{peer:aId});assert.equal(r.messages[0].text,text);assert.equal((await social(b,'contacts')).people[0].unread,0);
   assert.equal((await social(c,'history',{peer:aId})).error,'FRIEND_REQUIRED');
   for(let i=0;i<4;i++)assert.equal((await social(a,'send',{peer:bId,request:randomUUID(),text:'速率'+i})).ok,true);
   assert.equal((await social(a,'send',{peer:bId,request:randomUUID(),text:'too fast'})).error,'SOCIAL_RATE_LIMIT');
 });
 await t.test('history and incremental catch-up use bounded pages without gaps or backward read cursors',async()=>{
   for(let i=0;i<107;i++)await db.query('insert into fr_private.messages(sender,recipient,request,body) values($1,$2,$3,$4)',[aId,bId,randomUUID(),'离线'+i]);
   const newest=await social(b,'history',{peer:aId});assert.equal(newest.messages.length,50);assert.equal(newest.hasOlder,true);
   const old=await social(b,'history',{peer:aId,before:newest.messages[0].id});assert.equal(old.messages.length,50);
   assert.ok(BigInt(old.messages.at(-1).id)<BigInt(newest.messages[0].id));
   let after=firstMessage.id,count=0,more=true;
   while(more){const r=await social(b,'history',{peer:aId,after});assert.equal(r.ok,true);count+=r.messages.length;after=r.messages.at(-1)?.id??after;more=r.hasNewer;}
   assert.equal(count,111);assert.equal((await social(b,'contacts')).people[0].unread,0);
 });
 await t.test('rename uniqueness, NFKC names, 32-day server cooldown and stable account identity',async()=>{
   assert.equal((await social(a,'rename',{name:'小鱼友'})).error,'NAME_TAKEN');
   assert.equal((await social(a,'rename',{name:'十一个字的名字超过十个字'})).error,'INVALID_NAME');
   let r=await social(a,'rename',{name:'Ａ湖畔'});assert.equal(r.ok,true);assert.equal(r.profile.id,aId);assert.equal(r.profile.nameVersion,1);
   assert.ok(Date.parse(r.profile.renameAvailableAt)>Date.parse(r.serverTime)+31*86400000);
   assert.equal((await social(a,'rename',{name:'Ａ湖畔'})).ok,true);
   assert.equal((await social(a,'rename',{name:'new'})).error,'RENAME_COOLDOWN');
   assert.equal((await call('auth',{name:'a湖畔',password:'001234',device:randomUUID()})).profile.id,aId);
   assert.equal((await social(b,'contacts')).people[0].name,'Ａ湖畔');
   await db.query("update fr_private.accounts set name_changed_at=now()-interval '32 days 1 second' where id=$1",[aId]);
   assert.equal((await social(a,'rename',{name:'又改名'})).ok,true);
   assert.deepEqual((await db.query('select account_id,data,revision,writer,epoch from fr_private.documents order by account_id')).rows.slice().sort((x,y)=>x.account_id.localeCompare(y.account_id)),before.slice().sort((x,y)=>x.account_id.localeCompare(y.account_id)));
 });
});
