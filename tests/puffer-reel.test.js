import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG,FISH_DATA,createFishCatalog} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {buildFishHelp} from '../fish-help.js';
import {buildFishGuide} from '../fish-guide.js';

const fish=FISH_CATALOG.byId.GREEN_SPOTTED_PUFFER;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function hook(equipment){
  const s=new FishingSession(()=>0,{fish,requireNet:true});
  s.cast(0,0,{equipment});assert.ok(s.hook(15));
  return s;
}
test('green spotted puffer exposes the exhausted pull in help and guide',()=>{
  const f=FISH_DATA.find(e=>e.id==='GREEN_SPOTTED_PUFFER');
  assert.deepEqual(f.behavior.exhaustedReel,{reelSpeedScale:.85,amount:1,interval:.1});
  assert.ok(buildFishHelp([f]).profiles[0].lines.join(' ').includes(f.specials[0]));
  assert.ok(buildFishGuide([f]).fish[0].specials.includes(f.specials[0]));
  for(const invalid of [{interval:0},{amount:-1},{reelSpeedScale:1.1}]){
    const exhaustedReel={...f.behavior.exhaustedReel,...invalid};
    assert.throws(()=>createFishCatalog([{...f,behavior:{exhaustedReel}}]),/exhaustedReel/);
  }
});
test('exhaustion starts a fresh timer after 9 stamina, pauses on release and retains partial time',()=>{
  const s=hook({lineMaximum:120,reelBaseSpeed:5,fishSpeedScale:.96});
  s.setRodYaw(s.struggleYaw,15);s.setReeling(true,15);
  s.advance(15.749);close(s.fishStamina,3);close(s.speed,5*s.efficiency);
  s.advance(15.75);assert.equal(s.fishPhase,'exhausted');
  close(s.fishStamina,0);close(s.durability,108);close(s.speed,5*s.efficiency*.85);
  s.setRodYaw(s.fishYaw,15.75);const d=s.distance;
  s.setReeling(false,15.81);close(d-s.distance,5*1.2*.85*.06);
  s.advance(16.2);close(s.durability,108);
  s.setReeling(true,16.2);s.advance(16.239);close(s.durability,108);
  s.advance(16.24);close(s.durability,107);close(s.lastDamageAt,16.24);
  s.advance(16.54);close(s.durability,104);close(s.fishStamina,0);
  s.setReeling(false,16.54);s.advance(17.49);close(s.durability,106.5);
});
test('rest does not apply the exhausted penalty',()=>{
  const s=hook();s.advance(23);
  assert.equal(s.fishPhase,'rest');s.setReeling(true,23);s.advance(23.4);
  close(s.speed,3.75*s.efficiency);close(s.durability,100);
});
test('the final exhausted tick breaks immediately at the net boundary, once, at every frame rate',()=>{
  for(const dt of [1,1/25,1/50,1/100]){
    const s=hook();s.drainStamina(15,9);s.durability=3;
    s.fishZ=-(1.25+.3*s.speed);s.setReeling(true,15);
    for(let i=1;i*dt<.3;i++)s.advance(15+i*dt);
    s.advance(16);assert.equal(s.failure.reason,'line-broken');
    close(s.failure.at,15.3);close(s.failure.distance,1.25);
    assert.equal(s.durability,0);assert.equal(s.catches,0);
    const events=s.drainEvents();assert.equal(events.filter(e=>e.type==='failed').length,1);
    assert.equal(events.some(e=>e.type==='net-ready'),false);
  }
});
test('net ready ends the exhausted cost and a new hook starts with normal stats',()=>{
  const s=hook();s.drainStamina(15,9);s.fishZ=-(1.25+.29*s.speed);
  s.setReeling(true,15);s.advance(15.5);
  assert.equal(s.state,'net-ready');close(s.durability,98);
  s.fail('net-timeout',26);s.cast(27,0);s.hook(42);
  close(s.speed,3.75*1.2);close(s.fishStamina,9);
  s.drainStamina(42,9);s.setReeling(true,42);s.advance(42.09);
  close(s.durability,100);
});
