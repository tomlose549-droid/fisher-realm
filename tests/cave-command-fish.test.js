import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {FISH_DATA} from '../fish-data.js';
import {createEncounterTable,createEqualEncounterTable} from '../fish-encounters.js';
import {getMapEncounterTable,listMaps} from '../map-registry.js';
import {ROOM_ID} from '../maps/snack-room.js';
import {SHOP_ITEMS} from '../item-data.js';
import {withLure} from '../lure-encounters.js';
import {cloudDatabase} from './helpers/cloud-db.js';
import {PlayerStorage} from '../storage-rules.js';
import {applyGift} from '../gift-rules.js';

const names=["南方洞穴盲螯虾","洞穴天使鱼","梅加拉亚巨型洞穴鱼","犀角金线鲃","洞螈","魔鬼洞鳉鱼"];

test('saved cave catches sell at the current prices and credit coins once',()=>{
  const prices=[4,23,203,49,224,199];
  for(const [i,name] of names.entries()){
    const store=new PlayerStorage({version:1,items:[],storage:{version:1,coins:10,
      boxes:[{unlocked:true,items:[{id:'1',name,x:0,y:0}]}]}});
    assert.equal(store.sell('1',0).price,prices[i],name);
    assert.equal(store.sell('1',0).ok,false);
    assert.equal(new PlayerStorage(store.serialize()).coins,10+prices[i],name);
  }
});

test('the six cave species can be drawn only in Sac Actun with or without lures',()=>{
  const lures=SHOP_ITEMS.filter(item=>item.kind==='lure').map(item=>item.name);
  const fish=names.map(name=>FISH_DATA.find(f=>f.name===name));
  for(const f of fish){
    assert.equal(f.naturalMap,'sac-actun');
    assert.deepEqual(f.specials,[]);
    assert.throws(()=>createEncounterTable([{id:f.id,percent:100}],{entries:[f]}),/outside its natural map/);
    assert.throws(()=>createEqualEncounterTable([f.id],{entries:[f]}),/outside its natural map/);
  }
  for(const id of [...listMaps().map(m=>m.id),ROOM_ID]){
    const base=getMapEncounterTable(id);
    for(const lure of [null,...lures]){
      const table=withLure(base,lure);
      for(const f of fish){
        assert.equal(table.fishPool.some(profile=>profile.name===f.name),id==='sac-actun',id);
        if(id==='sac-actun'&&!lure)assert.ok(table.probabilityFor(f.id)>0,f.name);
        if(id!=='sac-actun')assert.equal(table.probabilityFor(f.id),0,id);
      }
    }
  }
});

test('local migration allows cave fish commands and friend transfers without catch credit',async t=>{
  const {db,call}=await cloudDatabase();
  t.after(()=>db.close());
  const create=async name=>({...await call('auth',{name,password:'001234',device:randomUUID()}),client:randomUUID()});
  const a=await create('洞穴甲'),b=await create('洞穴乙');
  const state=who=>call('state',{token:who.token,client:who.client});
  const auth=(who,s)=>({token:who.token,client:who.client,epoch:s.epoch,revision:s.revision,request:randomUUID()});
  await call('social',{token:a.token,op:'request',peer:b.profile.id});
  await call('social',{token:b.token,op:'accept',peer:a.profile.id});
  const initial=await state(a),store=new PlayerStorage();
  const {item}=store.giveFish('洞螈');
  initial.data.slots[0].data.inventory=store.serialize();
  assert.ok((await call('save',{...auth(a,initial),data:initial.data})).ok);
  const sent=await call('gifts',{op:'send',...auth(a,await state(a)),peer:b.profile.id,slot:'1',box:0,item:item.id});
  assert.ok(sent.ok,JSON.stringify(sent));
  const dest=await state(b);
  const claim=await call('gifts',{op:'claim',...auth(b,dest),gift:sent.gift.id,data:applyGift(dest.data,sent.gift)});
  assert.ok(claim.ok,JSON.stringify(claim));
  const slot=(await state(b)).data.slots[0].data;
  const received=new PlayerStorage(slot.inventory).boxes[0].items[0];
  assert.equal(received.name,'洞螈');
  assert.equal(received.giftOrigin,sent.gift.id);
  assert.deepEqual(slot.discoveries.fishIds,[]);
  for(const fish of names)for(const command of ['give','realm owner']){
    const result=await call('gifts',{op:'issue',token:a.token,peer:b.profile.id,request:randomUUID(),payload:{command,slot:'1',fish}});
    assert.ok(result.ok,JSON.stringify(result));
  }
});
