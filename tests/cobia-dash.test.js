import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG,FISH_DATA,createFishCatalog} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {buildFishHelp} from '../fish-help.js';
import {buildFishGuide} from '../fish-guide.js';

const fish=FISH_CATALOG.byId.COBIA;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function hook(scale=1){
  const s=new FishingSession(()=>0,{fish,player:{x:12,z:31},requireNet:true});
  s.cast(0,0,{equipment:{lineMaximum:100,reelBaseSpeed:3.75,fishSpeedScale:scale}});
  assert.ok(s.hook(15));
  return s;
}
function resting(s,distance,stamina=0){
  s.fishStamina=stamina;s.fishPhase=stamina?'rest':'exhausted';
  s.phaseEndsAt=stamina?20.7:Infinity;
  s.fishX=s.player.x;s.fishZ=s.player.z-distance;
}
test('cobia guide, help and combat use the same validated dash',()=>{
  const f=FISH_DATA.find(e=>e.id==='COBIA');
  assert.deepEqual(fish.behavior.nearDash,{distance:6,speed:10,duration:.5,minAngle:80,maxAngle:85,recovery:20});
  assert.ok(buildFishHelp([f]).profiles[0].lines.join(' ').includes(f.specials[0]));
  assert.ok(buildFishGuide([f]).fish[0].specials.includes(f.specials[0]));
  for(const invalid of [{duration:0},{minAngle:86},{maxAngle:91},{recovery:-1},{speed:0},{distance:NaN}]){
    const nearDash={...fish.behavior.nearDash,...invalid};
    assert.throws(()=>createFishCatalog([{...f,behavior:{nearDash}}]),/nearDash/);
  }
});
test('at 6m even a resting cobia dashes away from the player, caps recovery, then starts leg one',()=>{
  for(const roll of [0,1]){
    const s=hook(.9);resting(s,6,260);
    s.fishX=s.player.x-6;s.fishZ=s.player.z;s.random=()=>roll;
    s.advance(15.1);
    assert.equal(s.fishPhase,'near-dash');assert.ok(s.struggling);
    close(s.fishStamina,268);close(s.fishMoveSpeed,9);close(s.phaseEndsAt,15.5);
    close(s.struggleYaw,Math.PI/2+(roll?-5:10)*Math.PI/180);
    s.advance(15.5);
    close(Math.hypot(s.fishX-s.player.x+6,s.fishZ-s.player.z),4.5);
    assert.equal(s.phaseIndex,0);assert.equal(s.round,2);assert.ok(s.struggling);
    close(s.fishMoveSpeed,8.8*.9);close(s.phaseEndsAt,19.5);
  }
});
test('active cobia swims across 6m without reeling and resumes its interrupted leg and direction',()=>{
  const s=hook();s.advance(19.1);
  assert.equal(s.phaseIndex,1);
  s.fishX=s.player.x;s.fishZ=s.player.z-6.44;s.struggleYaw=Math.PI;
  s.fishStamina=120;
  const {phaseSide,phaseEndsAt,roundYaw}=s;
  s.advance(19.149);assert.equal(s.nearDashUsed,false);
  s.advance(19.15);assert.equal(s.fishPhase,'near-dash');close(s.fishStamina,140);
  s.advance(19.65);assert.equal(s.phaseIndex,1);assert.equal(s.phaseSide,phaseSide);
  close(s.phaseEndsAt,phaseEndsAt+.5);close(s.struggleYaw,Math.PI);close(s.roundYaw,roundYaw);
  s.advance(20.4);assert.ok(s.distance<6);close(s.fishStamina,140);
  assert.equal(s.drainEvents().filter(e=>e.type==='near-dash').length,1);
});
test('exhausted cobia revives exactly at the threshold and still costs line and stamina at any frame rate',()=>{
  for(const step of [1,1/25,1/50,1/100]){
    const s=hook();resting(s,7.125);s.exhaustedHit=true;
    s.setReeling(true,15);
    for(let i=1;i*step<.75;i++)s.advance(15+i*step);
    s.advance(15.75);
    const events=s.drainEvents().filter(e=>e.type==='near-dash');
    assert.equal(events.length,1);close(events[0].at,15.25);
    assert.equal(s.exhaustedHit,false);assert.equal(s.round,2);assert.equal(s.phaseIndex,0);
    close(s.phaseEndsAt,19.75);close(s.durability,80);close(s.fishStamina,14);
    // A second exhaustion does not block the final retrieve or net stage.
    resting(s,6.1);s.advance(17);assert.equal(s.state,'net-ready');
    assert.equal(s.drainEvents().some(e=>e.type==='near-dash'),false);
  }
});
test('only the player radius triggers the dash, and each new cast gets one chance',()=>{
  const s=hook();s.hitShore(15);s.advance(15.01);assert.equal(s.nearDashUsed,false);
  resting(s,6.001);s.advance(15.1);assert.equal(s.nearDashUsed,false);
  resting(s,6);s.setReeling(true,15.1);s.durability=10;s.advance(15.4);
  assert.equal(s.failure.reason,'line-broken');close(s.failure.at,15.34);
  s.cast(16,0);s.hook(31);resting(s,6);s.advance(31.1);
  assert.equal(s.fishPhase,'near-dash');close(s.fishStamina,20);
});
