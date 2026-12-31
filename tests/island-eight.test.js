import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG,FISH_DATA} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {getMapContext} from '../map-registry.js';
import {lingerChance} from '../multi-rod-rules.js';
import {cloudDatabase} from './helpers/cloud-db.js';

const expected=[
  ["绯红笛鲷","yellow",3,2,0.17,7,8.3,140,4.8,35,44,[6.6,5.1,5.7,5.8,0.1,0.1]],
  ["蓝齿猪齿鱼","yellow",3,2,0.22,10,8.9,152,5,36,45,[5.7,3.2,1.2,1.2,3]],
  ["灰马鲛","yellow",4,2,0.19,5,8.9,153,5.1,34,45,[3.9,2.4,2.7,7,6.5]],
  ["黑石首鱼","yellow",5,2,0.15,9,5.3,127,5.3,27,45,[3.7,4.2,3.5,5,4.3]],
  ["玛拉巴石斑鱼","orange",4,2,0.05,5,4,99,3.4,27,36,[3.7,4.2,1.5,5.5]],
  ["大型女王鱼","orange",4,2,0.2,5,9.7,159,5.2,32,40,[4.9,5.1,4.8,4.5,3.8]],
  ["红皇帝笛鲷","orange",4,3,0.24,11,7.6,180,5.8,33,44,[5.1,5.2,5.7,4.8,5.1,3.1]],
  ["大梭鱼","orange",6,2,0.21,6,10.4,121,4.9,44,50,[3.1,4,3.9]]
];
const {GREY_MACKEREL,BLACK_DRUM,MALABAR_GROUPER}=FISH_CATALOG.byId;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function hook(fish,scale=1){
  const s=new FishingSession(()=>0,{fish});
  s.cast(0,0,{equipment:{lineMaximum:400,reelBaseSpeed:3.75,fishSpeedScale:scale}});
  assert.ok(s.hook(15));
  return s;
}

test('equal island shares include eight unsaleable sea fish with yellow or orange linger rules',()=>{
  const {fishPool,encounters}=getMapContext('indian-island');
  const active=encounters.ranges.filter(r=>r.units>0);
  assert.equal(active.length,fishPool.length);
  for(const r of active)close(encounters.probabilityFor(r.id),100/fishPool.length);
  for(const row of expected){
    const f=FISH_DATA.find(e=>e.name===row[0]);
    assert.equal(f.seaFish,true);
    assert.equal(f.naturalMap,'indian-island');
    assert.equal(f.salePending,true);assert.equal(f.sellPrice,null);
    close(encounters.probabilityFor(f.id),100/fishPool.length);
    assert.equal(lingerChance(f,()=>false),.4);
    assert.equal(lingerChance(f,()=>true),.4);
    const {strength,struggle,inventory}=f;
    assert.deepEqual([f.name,f.quality,inventory.w,inventory.h,strength.interval,strength.amount,
      f.speed,f.stamina,f.restDuration,struggle.minAngle,struggle.maxAngle,struggle.durations],row);
  }
});
test('gift and command allowlist includes the eight new sea fish in a local database',async t=>{
  const {db}=await cloudDatabase();t.after(()=>db.close());
  const names=expected.map(r=>r[0]);
  const result=await db.query('select name from fr_private.gift_fish_names where name = any($1::text[])',[names]);
  assert.deepEqual(new Set(result.rows.map(r=>r.name)),new Set(names));
});
test('grey mackerel has a normal first leg, rerolls 10% and uses the boosted duration only on success',()=>{
  const s=hook(GREY_MACKEREL,.92);
  close(s.phaseEndsAt,18.9);close(s.fishMoveSpeed,8.9*.92);
  const rolls=[.09999,1,.1,0,0,0];s.random=()=>rolls.shift();
  s.transition(18.9);
  close(s.struggleAngle,63);close(s.phaseEndsAt,26.4);close(s.fishMoveSpeed,8.9*.92*1.45);
  s.transition(26.4);
  close(s.struggleAngle,56);close(s.phaseEndsAt,29.1);close(s.fishMoveSpeed,8.9*.92);
  s.transition(29.1);
  close(s.struggleAngle,70);close(s.phaseEndsAt,36.6);
});
test('Malabar grouper holds until 1.76 uninterrupted seconds, charging tension without stamina loss',()=>{
  const s=hook(MALABAR_GROUPER);
  s.advance(17);close(s.distance,23);
  s.setReeling(true,17);s.setReeling(false,17.4);s.setReeling(true,18);
  s.advance(19.759);assert.equal(s.fishPhase,'initial-hold');close(s.speed,4.5*.02);
  s.advance(19.76);close(s.distance,23-2.16*4.5*.02);close(s.durability,400-43*5);
  assert.equal(s.fishStamina,99);assert.equal(s.phaseIndex,0);assert.ok(s.struggling);
  close(s.phaseEndsAt,19.76+3.7);close(s.speed,4.5);
});
test('black drum cancels at most five percentage points and breaks at 2.86 seconds across a turn',()=>{
  for(const scale of [1,.99,.95,.92])close(hook(BLACK_DRUM,scale).fishMoveSpeed,5.3*Math.min(1,scale+.05));
  const s=hook(BLACK_DRUM,.92);
  s.setReeling(true,15);s.setReeling(false,16);s.setReeling(true,17);
  s.advance(19.859);assert.equal(s.phaseIndex,1);
  close(s.speed,s.efficiency*3.75*.65);close(s.fishMoveSpeed,5.3*.97);
  s.advance(19.86);close(s.speed,s.efficiency*3.75);close(s.fishMoveSpeed,5.3*.92);
  s.setReeling(false,19.86);
  s.transition(15+20.7+5.3);assert.equal(s.round,2);close(s.fishMoveSpeed,5.3*.92);
  s.fail('escaped',42);s.cast(43,0);assert.ok(s.hook(58));close(s.speed,4.5*.65);
});
test('black drum rest resets unfinished progress and time reeling at rest does not count',()=>{
  const s=hook({...BLACK_DRUM,speed:0});
  s.setReeling(true,35);s.setReeling(false,36);s.setReeling(true,40.5);
  const secondRound=15+20.7+5.3;
  s.advance(secondRound-.001);assert.equal(s.fishPhase,'rest');
  s.advance(secondRound);assert.equal(s.round,2);
  s.advance(secondRound+2.859);close(s.speed,4.5*.65);
  s.advance(secondRound+2.9);close(s.speed,4.5);
  close(s.distance,23-4.5*(.65*(1+secondRound-40.5+2.86)+.04));
});
