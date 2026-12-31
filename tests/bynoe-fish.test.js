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
  ['王马鲅','yellow',4,4,.19,6.3,98,4.6,29,32,[6,4.2,2.8,4.4]],
  ['金目鲈','orange',4,5,.2,7.1,122,4.3,35,44,[.3,.6,.7,.6,.5,1.5,.6,1.8,1.9],.2]
];
const riverFish=[
  ['银大眼鲳','white',2,2,3,.14,4.3,43,2.9,31,36,[2,1.5,2.6,1.1,1]],
  ['斑带射水鱼','blue',2,1,4,.16,5.1,59,3,39,51,[1,1.2,2,2.1,1.7,1.1,.9,1]],
  ['斑点金钱鱼','light green',2,2,3,.12,4.3,46,3,32,39,[1.8,1.9,2.5,1.4,1.6]],
  ['绿斑河豚','indigo',1,1,2,.11,5.5,9,.5,21,45,[2,2.5,1.6,1.9]]
];
const names=[...specs,...riverFish].map(([name])=>name);
test('Bynoe uses eight equal river fish shares and applies normal lure modifiers',()=>{
  assert.deepEqual(table.fishPool.map(f=>f.name),names);
  for(const [i,[name,quality]] of [...specs,...riverFish].entries()){
    const fish=FISH_DATA.find(f=>f.name===name);
    assert.equal(table.probabilityFor(fish.id),12.5);
    assert.equal(table.qualityTotals[quality],12.5);
    assert.equal(table.pick(i/8).name,name);
    assert.equal(table.pick((i+1)/8-1e-9).name,name);
    for(const {id} of listMaps())if(id!==port)assert.equal(getMapEncounterTable(id).probabilityFor(fish.id),0);
  }
  assert.equal(table.pick(1).name,names.at(-1));
  for(const lure of SHOP_ITEMS.filter(i=>i.kind==='lure')){
    const adjusted=withLure(table,lure.name);
    assert.deepEqual(adjusted.ranges.filter(r=>r.percent>0).map(r=>r.profile.name),names);
    // Lure 10 redistributes three reductions to five unaffected fish,
    // then boosts the three large fish by 50% without exhausting donors.
    if(lure.id==='LURE_10')for(const f of specs.slice(1)){
      const row=adjusted.ranges.find(r=>r.profile.name===f[0]);
      assert.ok(Math.abs(row.percent-12.5*(1+(.69+.20+.17)/5)*1.5)<1e-8);
    }
    assert.ok(Math.abs(adjusted.ranges.reduce((sum,r)=>sum+r.percent,0)-100)<1e-8);
  }
});
test('four new Bynoe river fish use their own footprints, stats and pending prices',()=>{
  for(const row of riverFish){
    const f=FISH_DATA.find(e=>e.name===row[0]);
    assert.equal(f.naturalMap,port);assert.ok(!f.seaFish);
    assert.equal(f.salePending,true);assert.equal(f.sellPrice,null);
    assert.equal(f.inventory.image,'cutouts/'+f.name+'.png');
    assert.deepEqual([f.name,f.quality,f.inventory.w,f.inventory.h,f.strength.amount,f.strength.interval,
      f.speed,f.stamina,f.restDuration,f.struggle.minAngle,f.struggle.maxAngle,f.struggle.durations],row);
    if(f.id!=='GREEN_SPOTTED_PUFFER'){assert.deepEqual(f.specials,[]);assert.equal(f.behavior,undefined);}
  }
});
for(const [name,quality,w,amount,interval,speed,stamina,rest,min,max,durations,pause] of specs){
  test(name+' keeps the requested profile and cannot be sold until priced',()=>{
    const f=FISH_DATA.find(f=>f.name===name);
    assert.deepEqual([f.quality,f.inventory.w,f.inventory.h,f.strength.amount,f.strength.interval,
      f.speed,f.stamina,f.restDuration,f.struggle.minAngle,f.struggle.maxAngle,f.struggle.durations],
      [quality,w,2,amount,interval,speed,stamina,rest,min,max,durations]);
    assert.equal(f.struggle.switchPause,pause);
    assert.deepEqual(f.specials,pause?['换边前停顿0.2秒']:[]);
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
test('金目鲈 pauses before eight turns, drains line and stamina on leg nine, then rests',()=>{
  const f=new FishingSession(()=>0,{fish:table.fishPool.find(f=>f.name==='金目鲈')});
  f.cast(0,0,{equipment:{lineMaximum:100,reelBaseSpeed:3.75,fishSpeedScale:.65}});
  const start=f.biteAt;
  assert.ok(f.hook(start));
  for(const end of [.3,1.1,2,2.8,3.5,5.2,6,8]){
    f.advance(start+end-.001);
    assert.ok(f.struggling);
    const side=f.phaseSide;
    f.advance(start+end);
    assert.equal(f.fishPhase,'switch-pause');
    const position=[f.fishX,f.fishZ];
    f.advance(start+end+.2);
    assert.deepEqual([f.fishX,f.fishZ],position);
    assert.ok(f.struggling);
    assert.equal(f.phaseSide,-side);
  }
  assert.equal(f.fishPhase,'ninth');
  const x=f.fishX;
  f.setRodYaw(f.struggleYaw,start+8.2);
  f.setReeling(true,start+8.2);
  f.advance(start+8.5);
  assert.notEqual(f.fishX,x);
  assert.equal(f.durability,95);
  assert.ok(f.fishStamina<122);
  f.advance(start+10.1);
  assert.equal(f.fishPhase,'rest');
  assert.ok(Math.abs(f.phaseEndsAt-start-14.4)<1e-7);
});
test('local gift and command allowlist includes all eight harbour fish',async t=>{
  const {db}=await cloudDatabase();t.after(()=>db.close());
  const result=await db.query('select name from fr_private.gift_fish_names where name = any($1::text[])',[names]);
  assert.deepEqual(new Set(result.rows.map(r=>r.name)),new Set(names));
});
