import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG,FISH_DATA} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {tackleStats} from '../equipment-rules.js';
import {getMapContext} from '../map-registry.js';
import {lingerChance,mustStruggleInNet} from '../multi-rod-rules.js';
import {PlayerStorage} from '../storage-rules.js';
import {cloudDatabase} from './helpers/cloud-db.js';

const {QUEENSLAND_GROUPER:grouper}=FISH_CATALOG.byId;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const expected=[
  ['颊斑珊瑚鳟',3,1,.17,6,8.9,96,4.5,34,47,[.3,.4,3.5,2.8,3.4,2.3,.5,.2]],
  ['昆士兰巨石斑鱼',7,4,.1,11,3,389,2.9,37,48,[8.2,7.4,9.1,2.5]]
];
test('21 equal island shares include two unsaleable dark red sea fish',()=>{
  const {fishPool,encounters}=getMapContext('indian-island');
  assert.equal(fishPool.length,21);
  for(const row of expected){
    const f=FISH_DATA.find(e=>e.name===row[0]);
    assert.equal(f.seaFish,true);assert.equal(f.naturalMap,'indian-island');
    assert.equal(f.quality,'dark red');assert.equal(f.catchColor,'#8b0000');
    assert.equal(f.salePending,true);assert.equal(f.sellPrice,null);
    close(encounters.probabilityFor(f.id),100/21);
    assert.equal(lingerChance(f,()=>true),.4);assert.ok(mustStruggleInNet(f.name));
    const {inventory,strength,struggle}=f;
    assert.deepEqual([f.name,inventory.w,inventory.h,strength.interval,strength.amount,
      f.speed,f.stamina,f.restDuration,struggle.minAngle,struggle.maxAngle,struggle.durations],row);
  }
});
const tackle=tackleStats({line:{name:'10号鱼线'},seaReel:{name:'2号渔轮-常规级'}},true,'sea');
function hook(equipment){
  const s=new FishingSession(()=>0,{fish:grouper});
  s.cast(0,0,{equipment});assert.ok(s.hook(15));
  return s;
}
test('215 toughness breaks on the twentieth tick before the grouper releases',()=>{
  assert.equal(tackle.lineMaximum,215);
  const s=hook(tackle);
  s.advance(16);close(s.distance,23);
  s.setReeling(true,16);s.advance(17.999);
  assert.equal(s.fishPhase,'initial-hold');assert.equal(s.durability,6);
  close(s.distance,23-1.999*1.2*tackle.reelBaseSpeed*.01);
  assert.equal(s.fishStamina,389);
  s.advance(18);assert.equal(s.failure.reason,'line-broken');close(s.failure.at,18);
});
test('grouper hold resets on release, switches from 1% to 50% and stays at half speed through rest and exhaustion',()=>{
  // Deliberately exceed today's equipment limit to exercise the later phases.
  const s=hook({...tackle,lineMaximum:500});
  s.setReeling(true,15);s.setReeling(false,15.3);s.setReeling(true,15.5);
  s.advance(17.959);assert.equal(s.fishPhase,'initial-hold');
  close(s.speed,tackle.reelBaseSpeed*1.2*.01);
  s.setReeling(false,17.96);assert.ok(s.struggling);
  close(s.durability,500-27*11);assert.equal(s.fishStamina,389);
  close(s.speed,tackle.reelBaseSpeed*1.2*.5);close(s.phaseEndsAt,17.96+8.2);
  s.transition(17.96+8.2+7.4+9.1+2.5);
  assert.equal(s.fishPhase,'rest');close(s.speed,tackle.reelBaseSpeed*1.2*.5);
  s.transition(s.phaseEndsAt);assert.equal(s.round,2);
  close(s.speed,tackle.reelBaseSpeed*1.2*.5);
  s.drainStamina(s.phaseEndsAt,389);assert.equal(s.fishPhase,'exhausted');
  close(s.speed,tackle.reelBaseSpeed*1.2*.5);
});
test('7 by 4 grouper stays in the pile below lv5, then fits the bag and warehouse without overflow',()=>{
  let store=new PlayerStorage();
  store.setCoins(5000);
  const {item:{id}}=store.addFish(grouper.name);
  for(let lv=0;lv<5;lv++){
    assert.equal(store.inventory.items[0].x,null);
    assert.equal(store.moveBag(id,0,0).ok,false);
    assert.ok(store.upgradeBackpack(lv).ok);
  }
  store=new PlayerStorage(store.serialize());
  assert.equal(store.inventory.width,7);
  assert.ok(store.moveBag(id,0,2).ok);
  assert.equal(store.moveBag(id,1,2).ok,false);
  assert.ok(store.transfer(id,'bag',0,3,6).ok);
  const saved=store.serialize();
  assert.equal(store.transfer(id,0,0,4,6).ok,false);
  assert.equal(store.transfer(id,0,0,3,7).ok,false);
  assert.deepEqual(store.serialize(),saved);
  const restored=new PlayerStorage(saved);
  assert.ok(restored.transfer(id,0,'bag',0,0).ok);
  assert.equal(restored.inventory.items[0].name,grouper.name);
});
test('the isolated gift and command allowlist contains both dark red species',async t=>{
  const {db}=await cloudDatabase();t.after(()=>db.close());
  const names=expected.map(row=>row[0]);
  const result=await db.query('select name from fr_private.gift_fish_names where name = any($1::text[])',[names]);
  assert.deepEqual(new Set(result.rows.map(r=>r.name)),new Set(names));
});
