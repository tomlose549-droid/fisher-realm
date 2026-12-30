import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG,FISH_DATA} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {getMapContext} from '../map-registry.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const {BLUE_THREADFIN,ORANGE_SPOTTED_GROUPER,GOLDEN_TREVALLY,LONGTAIL_HALFBEAK}=FISH_CATALOG.byId;
function hook(fish,maximum=200){
  const session=new FishingSession(()=>0,{fish});
  session.cast(0,0,{equipment:{lineMaximum:maximum,reelBaseSpeed:3.75,fishSpeedScale:1}});
  assert.ok(session.hook(15));
  return session;
}
test('equal island shares include the five dark purple to pink profiles with their original footprints',()=>{
  const {fishPool,encounters}=getMapContext('indian-island');
  const active=encounters.ranges.filter(r=>r.units>0);
  for(const r of active)assert.equal(encounters.probabilityFor(r.id),100/fishPool.length);
  const rows=active.map(r=>FISH_DATA.find(f=>f.id===r.id)).filter(f=>['dark purple','violet','pink'].includes(f.quality)).map(f=>[f.name,f.quality,f.inventory.w,f.inventory.h,f.strength.interval,f.strength.amount,
    f.speed,f.stamina,f.restDuration,f.struggle.minAngle,f.struggle.maxAngle,f.struggle.durations]);
  assert.deepEqual(rows,[
    ['蓝马鲅','dark purple',3,2,.24,6,8.7,123,5.1,34,42,[3,2.4,2.7,7,6.5]],
    ['长尾鱵','violet',2,1,.14,4,13,35,5.4,36,43,[.5,.5,.5,.3,1,.6,.9,.7,.9,.9,1,.4]],
    ['黄金笛鲷','violet',3,2,.2,7,8,109,5,33,42,[4.6,3.2,3.9,2.8]],
    ['斜带石斑鱼','pink',3,2,.05,5,4.1,59,3.9,25,36,[3.7,4.6,1.1,6]],
    ['黄金鲹','pink',3,2,.2,6,8.8,104,4.9,32,41,[1.1,1.9,2.1,2,1.7,1.2,1.4]]
  ]);
});
test('blue threadfin rerolls an 8% chance on turns, boosts adjusted speed by 45% and resets on a miss',()=>{
  const s=hook(BLUE_THREADFIN);
  assert.equal(s.turnSpecialActive,false);close(s.phaseEndsAt,18);
  assert.match(s.profile.specials[0],/8%概率移速增加45%.*20°–27°.*7\.5秒/);
  s.fishSpeedScale=.96;
  const rolls=[.07999,0,.08,1,0,1,0,0];s.random=()=>rolls.shift();
  s.transition(18);
  const boostEnd=18+7.5;
  close(s.fishMoveSpeed,12.615*.96);close(s.phaseEndsAt,boostEnd);
  close(s.struggleAngle,70);close(s.speed,4.5);close(s.damageRateScale,1);
  s.transition(boostEnd);
  const normalEnd=boostEnd+2.7;
  close(s.fishMoveSpeed,8.7*.96);close(s.struggleAngle,48);close(s.phaseEndsAt,normalEnd);
  s.hitShore(boostEnd+.1);close(s.struggleAngle,63);close(s.phaseEndsAt,normalEnd);
  s.transition(normalEnd);close(s.phaseEndsAt,normalEnd+7.5);
  const restStart=normalEnd+2*7.5;
  s.random=()=>0;s.transition(restStart);
  assert.equal(s.fishPhase,'rest');assert.equal(s.turnSpecialActive,false);
  s.transition(restStart+5.1);assert.equal(s.round,2);close(s.fishMoveSpeed,8.7*.96);
});
test('golden snapper removes seven line points every 0.2 seconds of reeling',()=>{
  const s=hook(FISH_CATALOG.byId.GOLDEN_SNAPPER);
  s.setReeling(true,15);
  s.advance(15.199);close(s.durability,200);
  s.advance(15.2);close(s.durability,193);
  s.advance(15.4);close(s.durability,186);
});
test('halfbeak completes the twelfth alternating leg before its rest',()=>{
  const s=hook(LONGTAIL_HALFBEAK);
  for(let i=0;i<11;i++)s.transition(s.phaseEndsAt);
  assert.equal(s.fishPhase,'twelfth');assert.equal(s.phaseSide,-1);
  const end=s.phaseEndsAt;s.transition(end);
  assert.equal(s.fishPhase,'rest');close(s.phaseEndsAt,end+5.4);
});
test('grouper hold has no autonomous movement or stamina loss, requires continuous input and costs 165',()=>{
  const s=hook(ORANGE_SPOTTED_GROUPER,250);
  s.advance(19);close(s.distance,23);close(s.durability,250);
  s.setReeling(true,19);s.setReeling(false,19.5);
  close(s.distance,23-4.5*.02*.5);close(s.durability,200);
  s.setReeling(true,20);s.setReeling(true,21);
  s.advance(21.649);assert.equal(s.fishPhase,'initial-hold');close(s.durability,40);
  s.advance(21.65);close(s.durability,35);close(s.fishStamina,59);
  close(s.distance,23-4.5*.02*2.15);assert.equal(s.fishPhase,'first');close(s.phaseEndsAt,25.35);
  s.setReeling(false,21.65);s.transition(21.65+3.7+4.6+1.1+6+3.9);
  assert.equal(s.round,2);assert.equal(s.fishPhase,'first');
  const weak=hook(ORANGE_SPOTTED_GROUPER,165);
  weak.setReeling(true,15);weak.advance(16.65);
  assert.equal(weak.failure.reason,'line-broken');close(weak.failure.at,16.65);
  const enough=hook(ORANGE_SPOTTED_GROUPER,166);
  enough.setReeling(true,15);enough.advance(16.65);
  assert.equal(enough.fishPhase,'first');close(enough.durability,1);
  assert.match(enough.profile.specials[0],/连续收线1\.65秒/);
});
function resting(){
  const s=hook(GOLDEN_TREVALLY);
  const t=15+s.struggleDurations.reduce((a,b)=>a+b,0);
  s.transition(t);s.lastTime=t;
  assert.equal(s.fishPhase,'rest');
  return {s,t};
}
test('trevally checks once per full rest second regardless of frame time, even without reeling',()=>{
  for(const frames of [1,120]){
    const {s,t}=resting();
    const rolls=[.01,.00999,.25,.5,.5];s.random=()=>rolls.shift();
    for(let i=1;i<=frames;i++)s.advance(t+i*2/frames);
    close(s.fishX,2);close(s.fishZ,-23);close(s.durability,190);
    close(s.fishStamina,104);close(s.phaseEndsAt,t+4.9);
    s.advance(t+4.89);assert.equal(rolls.length,0);
    assert.equal(s.drainEvents().filter(e=>e.type==='rest-dash').length,1);
    s.random=()=>0;s.advance(t+4.9);assert.equal(s.nextDashAt,Infinity);
  }
});
test('rest dash respects shoreline, sea escape and line break',()=>{
  const {s,t}=resting();s.isWater=(_,z)=>z< -22;s.advance(t+1);
  close(s.fishZ,-22);close(s.durability,175);assert.equal(s.fishPhase,'rest');
  const a=resting();a.s.fishZ=-74;const rolls=[0,.5];a.s.random=()=>rolls.shift();
  a.s.advance(a.t+1);assert.equal(a.s.failure.reason,'escaped');
  const b=resting();b.s.durability=10;b.s.advance(b.t+1.1);
  assert.equal(b.s.failure.reason,'line-broken');assert.equal(b.s.nextDashAt,Infinity);
  const c=resting();c.s.fishZ=-2;c.s.advance(c.t+1);close(c.s.distance,0);
  c.s.setReeling(true,c.t+1);c.s.advance(c.t+1.02);
  assert.equal(c.s.state,'caught');close(c.s.distance,1.25);
});
