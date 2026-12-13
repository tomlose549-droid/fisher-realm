import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cloudDatabase} from './helpers/cloud-db.js';
import {FishDiscoveries} from '../fish-discoveries.js';
import {PlayerStorage} from '../storage-rules.js';
import {applyGift,GIFT_COMMANDS} from '../gift-rules.js';

test('friend gifts accept both snacks, sharing the fish quota without unlocking commands or quests',async t=>{
 const {db,call}=await cloudDatabase();t.after(()=>db.close());
 const create=async name=>({...await call('auth',{name,password:'001234',device:randomUUID()}),client:randomUUID()});
 const a=await create('赠礼甲'),b=await create('赠礼乙');
 const state=who=>call('state',{token:who.token,client:who.client});
 const rpc=(who,op,p)=>call('gifts',{token:who.token,op,...p});
 await call('social',{token:a.token,op:'request',peer:b.profile.id});
 await call('social',{token:b.token,op:'accept',peer:a.profile.id});
 const initial=await state(a),model=new PlayerStorage();
 assert.ok(model.redeemCode('67电竞不成').ok);
 const token=model.boxes[0].items[0],names=['桶装乐事','袋装乐事'];
 for(const name of names)assert.ok(model.receiveCatch(name).ok);
 for(let i=0;i<2;i++)assert.ok(model.giveFish('罗非鱼').ok);
 initial.data.slots[0].data.inventory=model.serialize();
 const auth=(who,s)=>({token:who.token,client:who.client,epoch:s.epoch,revision:s.revision,request:randomUUID()});
 assert.ok((await call('save',{...auth(a,initial),data:initial.data})).ok);
 const send=async item=>rpc(a,'send',{...auth(a,await state(a)),peer:b.profile.id,slot:'1',box:0,item:item.id});
 assert.equal((await send(token)).error,'GIFT_FISH_GONE');
 for(const name of names){
   const sent=await send(model.boxes[0].items.find(i=>i.name===name));
   assert.ok(sent.ok,JSON.stringify(sent));
   assert.equal(sent.gift.payload.fish,name);
   const s=await state(b),full=structuredClone(s.data),packed=new PlayerStorage();
   for(let n=0;n<100;n++)assert.ok(packed.giveFish('孔雀鱼').ok);
   full.slots[0].data.inventory=packed.serialize();
   assert.throws(()=>applyGift(full,sent.gift),/空格/);
   const receipt={...auth(b,s),gift:sent.gift.id,data:applyGift(s.data,sent.gift)};
   assert.ok((await rpc(b,'claim',receipt)).ok);
   assert.ok((await rpc(b,'claim',receipt)).ok);
   const slot=(await state(b)).data.slots[0].data,restored=new PlayerStorage(slot.inventory);
   const received=restored.boxes[0].items.filter(i=>i.name===name);
   assert.equal(received.length,1);
   assert.equal(received[0].giftOrigin,sent.gift.id);
   assert.deepEqual(slot.discoveries.fishIds,[]);
   assert.equal(restored.submitQuestFish('main-1',0,received[0].id).ok,false);
   for(const command of ['give','realm owner']){
     const result=await rpc(a,'issue',{peer:b.profile.id,request:randomUUID(),payload:{command,slot:'1',fish:name}});
     assert.equal(result.ok,false);
   }
 }
 const [third,fourth]=model.boxes[0].items.filter(i=>i.name==='罗非鱼');
 assert.ok((await send(third)).ok);
 assert.equal((await send(fourth)).error,'GIFT_DAILY_LIMIT');
 assert.deepEqual((await state(a)).data.slots[0].data.inventory.storage.boxes[0].items.map(i=>i.name),[token.name,'罗非鱼']);
});

test('gifts: atomic send, offline chat box, daily quota, one-time claim and searcher grants',async t=>{
 const {db,call}=await cloudDatabase();t.after(()=>db.close());
 const create=async name=>{const r=await call('auth',{name,password:'001234',device:randomUUID()});assert.equal(r.ok,true);r.client=randomUUID();return r;};
 const a=await create('赠送者'),b=await create('收件人'),c=await create('陌生人');
 const state=who=>call('state',{token:who.token,client:who.client});
 const rpc=(who,op,p={})=>call('gifts',{token:who.token,op,...p});
 const write=async(who,data)=>{const s=await state(who);assert.equal((await call('save',{token:who.token,client:who.client,revision:s.revision,epoch:s.epoch,request:randomUUID(),data})).ok,true);};
 const social=(who,op,p={})=>call('social',{token:who.token,op,...p});
 assert.equal((await call('gifts',{op:'list'})).error,'SESSION_EXPIRED');
 await social(a,'request',{peer:b.profile.id});await social(b,'accept',{peer:a.profile.id});
 let s=await state(a);const m=new PlayerStorage();for(let i=0;i<4;i++)assert.equal(m.giveFish('罗非鱼').ok,true);s.data.slots[0].data.inventory=m.serialize();await write(a,s.data);
 const send=async(id,request=randomUUID())=>{const s=await state(a);return rpc(a,'send',{peer:b.profile.id,slot:'1',box:0,item:id,client:a.client,epoch:s.epoch,revision:s.revision,request});};
 const req=randomUUID(),first=await send('1',req);assert.equal(first.ok,true,JSON.stringify(first));
 const retry=await send('1',req);assert.equal(retry.ok,true);assert.equal(retry.gift.id,first.gift.id);
 assert.equal((await state(a)).data.slots[0].data.inventory.storage.boxes[0].items.length,3);
 const history=await social(b,'history',{peer:a.profile.id});assert.equal(history.messages.length,1);
 const list=await rpc(b,'list',{peer:a.profile.id,messages:history.messages.map(m=>m.id)});assert.equal(list.ok,true,JSON.stringify(list));assert.equal(list.gifts[0].id,first.gift.id);
 assert.equal((await rpc(c,'list',{peer:a.profile.id,messages:history.messages.map(m=>m.id)})).error,'FRIEND_REQUIRED');
 const bs=await state(b),payload={gift:first.gift.id,client:b.client,epoch:bs.epoch,revision:bs.revision,request:randomUUID(),data:applyGift(bs.data,first.gift)};
 assert.equal((await rpc(c,'claim',{...payload,client:c.client})).ok,false);
 const claimed=await rpc(b,'claim',payload);assert.equal(claimed.ok,true,JSON.stringify(claimed));
 assert.equal((await rpc(b,'claim',payload)).ok,true);
 const received=(await state(b)).data;const restored=new PlayerStorage(received.slots[0].data.inventory);const discovery=new FishDiscoveries();discovery.seed(restored.boxes[0].items);assert.deepEqual(discovery.serialize().fishIds,[]);assert.equal(restored.boxes[0].items[0].giftOrigin,first.gift.id);assert.equal(received.slots[0].data.inventory.storage.boxes[0].items.length,1);assert.deepEqual(received.slots[0].data.discoveries.fishIds,[]);
 assert.equal((await send('2')).ok,true);assert.equal((await send('3')).ok,true);assert.equal((await send('4')).error,'GIFT_DAILY_LIMIT');
 await db.exec("update fr_private.gifts set created_at=now()-interval '1 day'");assert.equal((await send('4')).ok,true);
 const issue=async payload=>rpc(c,'issue',{peer:b.profile.id,request:randomUUID(),payload:{slot:'1',...payload}});
 for(const command of GIFT_COMMANDS){const r=await issue({command,fish:'罗非鱼',amount:67,owner:'starter',quest:'main-1',weather:'dusk'});assert.equal(r.ok,true,command+JSON.stringify(r));}
 assert.equal((await issue({command:'invalid'})).ok,false);assert.equal((await issue({command:'give',fish:'不存在'})).ok,false);
 const inbox=await rpc(b,'list');assert.equal(inbox.gifts.length,GIFT_COMMANDS.length);
 for(const g of inbox.gifts){const s=await state(b),r=await rpc(b,'claim',{gift:g.id,client:b.client,epoch:s.epoch,revision:s.revision,request:randomUUID(),data:applyGift(s.data,g)});assert.equal(r.ok,true,JSON.stringify(r));}
 assert.equal((await rpc(b,'list')).gifts.length,0);
 const final=(await state(b)).data.slots[0].data;assert.equal(final.remoteEffects.length,2);
 const full=new PlayerStorage();full.boxes[0].items=Array.from({length:50},(_,i)=>({id:String(i+1),name:'罗非鱼',x:(i%5)*2,y:Math.floor(i/5)}));const data=structuredClone(received);data.slots[0].data.inventory=full.serialize();assert.throws(()=>applyGift(data,first.gift),/连续空格/);
 await db.exec('set role anon');await assert.rejects(db.query('select * from fr_private.gifts'));await assert.rejects(db.query('select fr_private.gift_rpc($1)',[{}]));await db.exec('reset role');
});
