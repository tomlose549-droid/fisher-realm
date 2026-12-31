import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG,FISH_DATA} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {getMapContext} from '../map-registry.js';
import {lingerChance,mustStruggleInNet} from '../multi-rod-rules.js';
import {cloudDatabase} from './helpers/cloud-db.js';

const {LONGTAIL_TUNA:tuna,SPANISH_MACKEREL:mackerel,GIANT_TREVALLY:trevally}=FISH_CATALOG.byId;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const expected=[
  ['长尾金枪鱼',5,2,.23,7,10.2,263,5.8,35,44,[5,5,5,5]],
  ['海鲡',6,2,.24,10,8.8,268,5.7,30,50,[4,8,7.5,8.2,6.4,7.4,5.1,4.9]],
  ['西班牙马鲛',6,2,.21,6,9.2,171,5.5,36,45,[3.9,2.4,2.7,7,6.4]],
  ['巨鲹',5,3,.2,9,10.6,199,5.6,32,43,[5,4,3,2,1]]
];
test('25 equal island shares include the four red sea fish pending sale',()=>{
  const {fishPool,encounters}=getMapContext('indian-island');
  assert.equal(fishPool.length,25);
  for(const {id,units} of encounters.ranges)if(units>0)close(encounters.probabilityFor(id),4);
  for(const row of expected){
    const f=FISH_DATA.find(e=>e.name===row[0]);
    assert.equal(f.seaFish,true);assert.equal(f.naturalMap,'indian-island');
    assert.equal(f.quality,'red');assert.equal(f.catchColor,'#ff0000');
    assert.equal(f.salePending,true);assert.equal(f.sellPrice,null);
    close(encounters.probabilityFor(f.id),4);
    assert.equal(lingerChance(f,()=>true),.4);assert.ok(mustStruggleInNet(f.name));
    const {inventory,strength,struggle}=f;
    assert.deepEqual([f.name,inventory.w,inventory.h,strength.interval,strength.amount,
      f.speed,f.stamina,f.restDuration,struggle.minAngle,struggle.maxAngle,struggle.durations],row);
  }
});
test('the local gift allowlist accepts all four new names',async t=>{
  const {db}=await cloudDatabase();t.after(()=>db.close());
  const names=expected.map(row=>row[0]);
  const {rows}=await db.query('select name from fr_private.gift_fish_names where name = any($1::text[])',[names]);
  assert.deepEqual(new Set(rows.map(r=>r.name)),new Set(names));
});
function hook(fish,options={},equipment){
  const s=new FishingSession(()=>0,{fish,...options});
  assert.ok(s.cast(0,0,{equipment}));assert.ok(s.hook(15));
  return s;
}
for(const [fish,chance,speed,duration,min,max] of [
  [tuna,.59,9.9,10,35,44],[mackerel,.21,9.2*1.45,7.5,21,27]
])test(`${fish.name} rolls only at turns, respects gear, restores normal speed, angle and time`,()=>{
  const s=hook(fish,{},{lineMaximum:100,reelBaseSpeed:3.75,fishSpeedScale:.92});
  assert.equal(s.turnSpecialActive,false);close(s.fishMoveSpeed,fish.speed*.92);
  const rolls=[chance-.00001,1,chance,0,0,0];
  s.random=()=>rolls.shift()??0;
  let t=s.phaseEndsAt;s.transition(t);
  close(s.phaseEndsAt-t,duration);close(s.fishMoveSpeed,speed*.92);close(s.struggleAngle,90-max);
  t=s.phaseEndsAt;s.transition(t);
  close(s.phaseEndsAt-t,fish.struggle.durations[2]);close(s.fishMoveSpeed,fish.speed*.92);
  close(s.struggleAngle,90-fish.struggle.minAngle);assert.equal(s.turnSpecialActive,false);
  t=s.phaseEndsAt;s.transition(t);
  close(s.struggleAngle,90-min);close(s.phaseEndsAt-t,duration);
  while(s.struggling)s.transition(s.phaseEndsAt);
  assert.equal(s.fishPhase,'rest');assert.equal(s.turnSpecialActive,false);
  s.transition(s.phaseEndsAt);close(s.fishMoveSpeed,fish.speed*.92);
});
test('giant trevally breaks the line exactly at the second hit across frame rates',()=>{
  for(const dt of [3,1/25,1/50,1/100]){
    const s=hook(trevally);s.struggleYaw=0;
    let draws=0;s.random=()=>{draws++;return .04999;};
    for(let t=15;t<18&&s.state==='fighting';t+=dt)s.advance(t+dt);
    assert.equal(draws,2);assert.equal(s.durability,0);assert.equal(s.failure.reason,'line-broken');
    close(s.failure.distance,43);close(s.failure.at,15+20/10.6);
    const hits=s.drainEvents().filter(e=>e.type==='outward-damage');
    assert.deepEqual(hits.map(e=>e.amount),[50,50]);close(hits[0].at,15+10/10.6);
  }
});
test('only actual increases count, including after pulling back and across turns and rest',()=>{
  const fish={...trevally,speed:10,struggle:{minAngle:90,maxAngle:90,durations:[.3,.3]},restDuration:1};
  const s=hook(fish);
  s.advance(15.6);assert.equal(s.fishPhase,'rest');close(s.outwardMeters,6);
  s.setReeling(true,15.6);s.advance(16.6);close(s.distance,24.5);close(s.outwardMeters,6);
  s.setReeling(false,16.6);s.advance(16.99);close(s.outwardMeters,9.9);
  assert.equal(s.durability,100);s.advance(17);assert.equal(s.durability,50);close(s.outwardMeters,0);
  s.advance(17.1);s.fail('line-broken',17.1);s.cast(18,0);s.hook(33);close(s.outwardMeters,0);
});
test('reeling offsets travel, 5% is a miss and escape ends accumulation at 75 m',()=>{
  const s=hook(trevally);s.struggleYaw=0;
  let draws=0;s.random=()=>{draws++;return .05;};
  s.setReeling(true,15);s.advance(16);close(s.outwardMeters,6.1);assert.equal(draws,0);
  s.setReeling(false,16);s.advance(17);close(s.outwardMeters,6.7);assert.equal(draws,1);
  assert.equal(s.drainEvents().some(e=>e.type==='outward-damage'),false);
  const escape=hook(trevally);escape.struggleYaw=0;draws=0;escape.random=s.random;
  escape.advance(20);assert.equal(escape.failure.reason,'escaped');
  close(escape.failure.distance,75);assert.equal(draws,5);close(escape.outwardMeters,2);
});
test('movement into the bank earns no phantom meters',()=>{
  const s=hook(trevally,{isWater:(_x,z)=>z>=-32.99});s.struggleYaw=0;
  s.advance(16);close(s.outwardMeters,9.99);assert.equal(s.durability,85);
});
