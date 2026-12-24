import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_DATA} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {SHOP_ITEMS} from '../item-data.js';
import {getMapEncounterTable,listMaps} from '../map-registry.js';
import {withLure} from '../lure-encounters.js';
import {PlayerStorage} from '../storage-rules.js';
import {cloudDatabase} from './helpers/cloud-db.js';

const port='bynoe-harbour',table=getMapEncounterTable(port);
const specs=[
  ['黑棘鲷','green',2,3,.11,5.2,54,4.4,35,43,[4,2.1,1.4]],
  ['红树林笛鲷','pink',3,3,.1,5.5,89,4.6,36,48,[4.5,2.9,2.9]],
  ['王马鲅','yellow',4,6,.18,6.6,107,4.6,28,33,[6,4.2,2.8,4.5]],
  ['金目鲈','orange',4,5,.2,7,122,4.3,34,40,[.3,.6,.7,.6,.5,1.5,.6,1.8]]
];
const names=specs.map(([name])=>name);
test('Bynoe uses four exact quarters and applies normal lure modifiers',()=>{
  assert.deepEqual(table.fishPool.map(f=>f.name),names);
  for(const [i,[name,quality]] of specs.entries()){
    const fish=FISH_DATA.find(f=>f.name===name);
    assert.equal(table.probabilityFor(fish.id),25);
    assert.equal(table.qualityTotals[quality],25);
    assert.equal(table.pick(i/4).name,name);
    assert.equal(table.pick((i+1)/4-1e-9).name,name);
    for(const {id} of listMaps())if(id!==port)assert.equal(getMapEncounterTable(id).probabilityFor(fish.id),0);
  }
  assert.equal(table.pick(1).name,names.at(-1));
  for(const lure of SHOP_ITEMS.filter(i=>i.kind==='lure')){
    const adjusted=withLure(table,lure.name);
    // Only the bream is smaller than six cells. Lure 10 exhausts that donor.
    const large=lure.id==='LURE_10';
    assert.deepEqual(adjusted.ranges.filter(r=>r.percent>0).map(r=>r.profile.name),large?names.slice(1):names);
    if(large)for(const f of specs.slice(1)){
      const row=adjusted.ranges.find(r=>r.profile.name===f[0]);
      assert.ok(Math.abs(row.percent-100/3)<1e-8);
    }
    assert.ok(Math.abs(adjusted.ranges.reduce((sum,r)=>sum+r.percent,0)-100)<1e-8);
  }
});
for(const [name,quality,w,amount,interval,speed,stamina,rest,min,max,durations] of specs){
  test(name+' keeps the requested profile and cannot be sold until priced',()=>{
    const f=FISH_DATA.find(f=>f.name===name);
    assert.deepEqual([f.quality,f.inventory.w,f.inventory.h,f.strength.amount,f.strength.interval,
      f.speed,f.stamina,f.restDuration,f.struggle.minAngle,f.struggle.maxAngle,f.struggle.durations],
      [quality,w,2,amount,interval,speed,stamina,rest,min,max,durations]);
    assert.deepEqual(f.specials,[]);
    assert.equal(f.behavior,undefined);
    assert.equal(f.inventory.image,'cutouts/'+name+'.png');
    assert.equal(f.sellPrice,null);
    const store=new PlayerStorage(),gift=store.giveFish(name);
    assert.ok(gift.ok);
    const restored=new PlayerStorage(store.serialize()),before=restored.serialize();
    assert.match(restored.sell(gift.item.id,gift.box).error,/未定价/);
    assert.deepEqual(restored.serialize(),before);
  });
}
test('金目鲈 moves and drains line and stamina on leg eight before resting',()=>{
  const f=new FishingSession(()=>0,{fish:table.pick(1)});
  f.cast(0,0,{equipment:{lineMaximum:100,reelBaseSpeed:3.75,fishSpeedScale:.65}});
  const start=f.biteAt;
  assert.ok(f.hook(start));
  f.advance(start+4.8);
  assert.equal(f.fishPhase,'eighth');
  assert.equal(f.phaseSide,-1);
  const x=f.fishX;
  f.setRodYaw(f.struggleYaw,start+4.8);
  f.setReeling(true,start+4.8);
  f.advance(start+5.1);
  assert.notEqual(f.fishX,x);
  assert.equal(f.durability,95);
  assert.ok(f.fishStamina<122);
  f.advance(start+6.6);
  assert.equal(f.fishPhase,'rest');
  assert.ok(Math.abs(f.phaseEndsAt-start-10.9)<1e-7);
});
test('local gift and command allowlist includes all four harbour fish',async t=>{
  const {db}=await cloudDatabase();t.after(()=>db.close());
  const result=await db.query('select name from fr_private.gift_fish_names where name in ($1,$2,$3,$4)',names);
  assert.deepEqual(new Set(result.rows.map(r=>r.name)),new Set(names));
});
