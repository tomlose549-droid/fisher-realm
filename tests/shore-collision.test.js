import test from 'node:test';
import assert from 'node:assert/strict';
import {FishingSession,FISHING,TILAPIA} from '../fishing-rules.js';
import {FISH_CATALOG} from '../fish-data.js';
import {getMapContext,listMaps} from '../map-registry.js';
import {ThreeRodSession} from '../multi-rod-rules.js';
import {createLureCasting} from '../lure-casting.js';
import {createPlayerStorage} from '../player-storage.js';
const close=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
const profile=(options={})=>({...TILAPIA,speed:1,restDuration:3,stamina:100,struggle:{minAngle:0,maxAngle:0,durations:[4,3]},...options});
function fight({fish=profile(),isWater=x=>x>-.5,equipment,player={x:0,z:0},random=()=>0}={}){const s=new FishingSession(random,{fish,isWater,player});s.cast(0,0,equipment?{equipment}:{});assert.equal(s.hook(15),true);s.drainEvents();return s;}
const hits=s=>s.drainEvents().filter(e=>e.type==='shore-hit');

test('a bank hit costs 15 even with the mouse released, reverses normally, and preserves the current phase and deadline',()=>{
 const s=fight(),ends=s.phaseEndsAt,base=s.roundYaw;s.advance(15.6);const events=hits(s);assert.equal(events.length,1);close(events[0].at,15.5);assert.equal(events[0].amount,15);assert.equal(s.durability,85);assert.equal(s.state,'fighting');assert.equal(s.failure,null);assert.equal(s.phaseSide,-1);close(s.struggleYaw,-Math.PI/2);assert.equal(s.phaseIndex,0);assert.equal(s.fishPhase,'first');assert.equal(s.phaseEndsAt,ends);assert.equal(s.roundYaw,base);assert.equal(s.fishStamina,100);assert.ok(s.fishX>-.5);assert.ok(s.isWater(s.fishX,s.fishZ));
});

test('exhausted retrieve rounds a headland in water and charges just one hit, even across releases',()=>{
 for(const fps of [25,50,100]){
  const isWater=(x,z)=>z<-21||z>-14||Math.abs(x)>2;
  const s=fight({fish:profile({stamina:0}),isWater});
  s.requireNet=true;s.setReeling(true,15);
  let paused=false,detour=false;
  for(let i=1;i<=fps*15&&s.state==='fighting';i++){
   const now=15+i/fps,prev={x:s.fishX,z:s.fishZ};
   const holding=s.reeling;
   s.advance(now);
   if(!holding)assert.deepEqual([s.fishX,s.fishZ],[prev.x,prev.z]);
   if(s.distance>10)assert.ok(isWater(s.fishX,s.fishZ),'never drag the fish onto land');
   assert.ok(Math.hypot(s.fishX-prev.x,s.fishZ-prev.z)<=s.reelBaseSpeed*1.2/fps+1e-7);
   if(Math.abs(s.fishX)>2)detour=true;
   if(!paused&&s.durability<100){
    assert.equal(s.durability,85);s.setReeling(false,now);paused=true;
   }
   if(paused&&!s.reeling&&now>=16)s.setReeling(true,now);
  }
  assert.ok(paused&&detour);
  assert.equal(hits(s).length,1);assert.equal(s.state,'net-ready');close(s.distance,1.25);
 }
});

test('first exhausted impact still breaks a weak line and a new cast gets a new penalty',()=>{
 const s=fight({fish:profile({stamina:0}),isWater:(x,z)=>z<-22||Math.abs(x)>1});
 s.durability=15;s.setReeling(true,15);s.advance(16);
 assert.equal(hits(s).length,1);assert.equal(s.failure.reason,'line-broken');
 s.cast(17,0);s.hook(32);s.setReeling(true,32);s.advance(32.7);
 assert.equal(hits(s).length,1);assert.equal(s.durability,85);
});

test('exhausted fish reach the net around actual bends at different stations',()=>{
 for(const [id,r,degrees,tier] of [
  ['indian-island',20,208],['amazon-flooded-forest',20,88],['sac-actun',18,244],
  ['bynoe-harbour',44,256,'low'],['bynoe-harbour',44,256,'high']
 ]){
  const c=getMapContext(id,()=>tier),[x,,z]=c.spawn.position,a=degrees*Math.PI/180;
  const s=fight({fish:profile({stamina:0}),isWater:c.isWater,player:{x,z}});
  s.requireNet=true;s.fishX=x+r*Math.cos(a);s.fishZ=z+r*Math.sin(a);
  assert.ok(c.isWater(s.fishX,s.fishZ),id);s.setReeling(true,15);
  for(let i=1;i<=750&&s.state==='fighting';i++){
   s.rodYaw=s.fishYaw;s.advance(15+i/25);
   if(s.distance>10)assert.ok(c.isWater(s.fishX,s.fishZ),id);
  }
  assert.equal(hits(s).length,1,id);assert.equal(s.state,'net-ready',id);
 }
});

test('zero stamina keeps a final burst turning without charging more shore damage',()=>{
 const s=fight({isWater:(x,z)=>z>-23.01});
 s.fishStamina=0;s.fishPhase='last-burst';s.phaseEndsAt=16;s.lastBurstUsed=true;
 s.struggleYaw=0;s.profile=profile({struggle:{minAngle:90,maxAngle:90,durations:[1]}});
 s.advance(15.8);
 assert.equal(hits(s).length,1);assert.equal(s.durability,85);
 assert.equal(s.phaseEndsAt,16);assert.equal(s.state,'fighting');
});

test('collision rerolls the species angle without invoking its normal turn pause or advancing its final leg',()=>{
 const s=fight({fish:profile({speed:3,struggle:{minAngle:30,maxAngle:60,durations:[4,3],switchPause:.3}}),isWater:x=>x>-.1});s.phaseIndex=1;s.fishPhase='second';s.phaseEndsAt=15.5;s.random=()=>.5;s.advance(15.1);assert.equal(hits(s).length,1);assert.equal(s.phaseSide,-1);close(s.struggleYaw,-Math.PI/4);assert.equal(s.fishPhase,'second');assert.equal(s.phaseIndex,1);assert.equal(s.phaseEndsAt,15.5);s.advance(15.5);assert.equal(s.fishPhase,'rest');assert.equal(s.phaseEndsAt,18.5);
});

test('continuous contact retries every .1 second, turns each time and breaks once at every frame rate', {timeout:1000},()=>{
 const make=()=>fight({fish:profile({struggle:{minAngle:90,maxAngle:90,durations:[100,100]}}),isWater:(x,z)=>z> -23.2});
 for(const fps of [null,25,50,100]){const s=make();if(fps)for(let i=1;i<=4*fps;i++)s.advance(15+i/fps);else s.advance(19);const events=s.drainEvents(),h=events.filter(e=>e.type==='shore-hit');assert.equal(h.length,7);h.forEach((e,i)=>close(e.at,15.2+i*.1,1e-7));assert.equal(s.state,'idle');assert.equal(s.outcome,'line-broken');assert.equal(s.lastTime,19);assert.equal(events.filter(e=>e.type==='failed').length,1);assert.equal(s.phaseSide,1);close(s.failure.at,15.8);close(s.failure.position.z,-23.2);assert.equal(s.shoreContact,false);}
 const s=make(),ends=s.phaseEndsAt;s.advance(15.751);const h=hits(s);assert.equal(h.length,6);assert.equal(s.durability,10);assert.equal(s.phaseSide,1);assert.equal(s.phaseEndsAt,ends);assert.equal(s.phaseIndex,0);assert.ok(s.isWater(s.fishX,s.fishZ));close(s.nextShoreHitAt,15.8);close(s.staminaBlockedUntil,16.2);
});

test('returning to water rearms collision detection; a later real impact charges once again',()=>{
 const s=fight({fish:profile({struggle:{minAngle:0,maxAngle:0,durations:[1,1]}}),isWater:x=>x>-.2});s.advance(15.4);assert.equal(hits(s).length,1);assert.equal(s.shoreContact,false);s.advance(16.9);assert.equal(hits(s).length,1);assert.equal(s.durability,85);assert.equal(s.phaseIndex,1);assert.equal(s.phaseEndsAt,17);
});

test('a collision during active reeling agrees between one long update and 25/50/100Hz frames',()=>{
 const make=()=>{const s=fight({fish:profile({speed:2})});s.setRodYaw(.8,15);s.setReeling(true,15);return s;},a=make();a.advance(17);const events=hits(a);assert.equal(events.length,1);
 for(const fps of [25,50,100]){const b=make();for(let i=1;i<=2*fps;i++)b.advance(15+i/fps);const e=hits(b);assert.equal(e.length,1);close(e[0].at,events[0].at,1e-6);for(const field of ['fishX','fishZ'])close(b[field],a[field],1e-4);for(const field of ['durability','fishStamina','phaseEndsAt','phaseSide'])close(b[field],a[field]);}
});

test('collision damage starts the original .95-second regeneration delay and is flat with equipment bonuses',()=>{
 const s=fight({fish:profile({struggle:{minAngle:0,maxAngle:0,durations:[100]}}),isWater:x=>x>-.2,equipment:{lineMaximum:125,reelBaseSpeed:3.75,fishSpeedScale:1}});s.advance(15.3);const at=hits(s)[0].at;assert.equal(s.durability,110);close(s.lastDamageAt,at);close(s.nextRegenAt,at+.95);s.advance(at+.949);assert.equal(s.durability,110);s.advance(at+.95);assert.equal(s.durability,112.5);
});

test('collision refreshes arapaima turn effects like a normal change, without multiplying the flat 15 damage',()=>{
 for(const roll of [.199999,.2]){const fish=profile({...FISH_CATALOG.byId.ARAPAIMA,speed:1,struggle:{minAngle:0,maxAngle:0,durations:[4,3]}}),s=fight({fish,isWater:x=>x>-.1});s.turnDebuffActive=true;s.random=()=>roll;const ends=s.phaseEndsAt;s.advance(15.6);assert.equal(hits(s).length,1);assert.equal(s.durability,85);assert.equal(s.turnSpecialActive,roll<.2);assert.equal(s.phaseEndsAt,ends);assert.equal(s.phaseIndex,0);assert.equal(s.phaseSide,-1);}
});

test('a last burst reverses without restarting its one-off timer or restoring stamina',()=>{
 const s=fight({isWater:x=>x>-.1});s.fishPhase='last-burst';s.lastBurstUsed=true;s.fishStamina=0;s.phaseEndsAt=16;s.advance(15.2);assert.equal(hits(s).length,1);assert.equal(s.fishPhase,'last-burst');assert.equal(s.phaseEndsAt,16);assert.equal(s.fishStamina,0);s.advance(16);assert.equal(s.fishPhase,'exhausted');assert.equal(s.lastBurstUsed,true);
});

test('15 or less remaining toughness breaks once, and a fresh cast clears the contact latch',()=>{
 for(const toughness of [15,10]){const s=fight({isWater:x=>x>-.1});s.durability=toughness;s.advance(15.2);assert.equal(s.state,'idle');assert.equal(s.outcome,'line-broken');assert.equal(s.durability,0);assert.equal(s.shoreContact,false);const events=s.drainEvents();assert.equal(events.filter(e=>e.type==='shore-hit').length,1);assert.equal(events.filter(e=>e.type==='failed').length,1);s.advance(30);assert.equal(s.drainEvents().filter(e=>e.type==='failed').length,0);s.cast(31,0);assert.equal(s.shoreContact,false);assert.equal(s.durability,100);}
});

test('within 10m remains catchable across the bank, and the independent 50m escape rule is unchanged',()=>{
 const near=fight({fish:profile({stamina:0}),isWater:(x,z)=>Math.hypot(x,z)>10});near.setReeling(true,15);near.advance(21);assert.equal(near.outcome,'caught');assert.equal(hits(near).length,0);
 const far=fight({fish:profile({struggle:{minAngle:90,maxAngle:90,durations:[100]}}),isWater:()=>true});far.advance(42);assert.equal(far.state,'fighting');far.advance(42.01);assert.equal(far.outcome,'escaped');assert.equal(hits(far).length,0);
});

test('the real water boundary of each map triggers the same rule without adding scenery colliders',()=>{
 for(const {id}of listMaps()){const c=getMapContext(id),p=c.spawn.position;let edge=null;for(let z=p[2]-45;z<p[2]+45&&!edge;z+=1)for(let x=p[0]-45;x<p[0]+45&&!edge;x+=1){if(!c.isWater(x,z)||c.isWater(x-1,z)||Math.hypot(x-p[0],z-p[2])>47||Math.hypot(x-p[0],z-p[2])<12)continue;let dry=x-1,wet=x;for(let i=0;i<30;i++){const m=(dry+wet)/2;if(c.isWater(m,z))wet=m;else dry=m;}edge={x:wet+.01,z};}assert.ok(edge,'find boundary for '+id);const s=fight({isWater:c.isWater,player:{x:p[0],z:p[2]}});s.fishX=edge.x;s.fishZ=edge.z;s.roundYaw=0;s.struggleYaw=Math.PI/2;s.advance(15.03);assert.equal(hits(s).length,1,id);assert.equal(s.durability,85,id);assert.equal(s.state,'fighting',id);assert.ok(c.isWater(s.fishX,s.fishZ),id);}
});

test('shore hits keep selected wear pending; only a subsequent broken line settles its saved broken branch',()=>{
 let disk=JSON.stringify({version:1,items:[],storage:{version:1,coins:67,equipment:{line:{id:'1',name:'1号鱼线',lineWear:20},reel:null}}});const io={getItem:()=>disk,setItem(k,v){disk=v;}},store=createPlayerStorage({storage:io}),c=getMapContext(),lures=createLureCasting({store,encounters:c.encounters,random:()=>.99}),m=new ThreeRodSession({random:()=>0,isWater:x=>x>-.1,fishPool:c.fishPool,encounters:c.encounters,prepareCast:o=>lures.prepare(o),beginFight:()=>lures.beginFight(),finishFight:o=>lures.finish(o)});m.setForcedFish('罗非鱼');m.cast(0,0);assert.equal(m.choose(0,15).ok,true);const pending=store.model.pendingCast.id;m.advance(15.1);assert.equal(m.state,'fighting');assert.equal(m.session.durability,89);assert.equal(store.model.pendingCast.id,pending);assert.equal(store.model.equipment.line.lineWear,20);assert.equal(m.ownerState.remaining,10);m.session.durability=10;m.session.struggleYaw=Math.PI/2;m.advance(15.3);assert.equal(m.session.outcome,'line-broken');assert.equal(store.model.pendingCast,null);assert.equal(store.model.equipment.line.lineWear,17);assert.equal(store.model.coins,67);assert.equal(m.catches,0);
});

test('after impact .5 seconds of reeling does not drain stamina, but regular line damage continues',()=>{
 const s=fight({isWater:x=>x>-.1});s.advance(15.11);const at=hits(s)[0].at,until=at+FISHING.shoreStaminaGrace;
 s.setRodYaw(s.struggleYaw,15.11);s.setReeling(true,15.11);s.advance(until-.0001);assert.equal(s.fishStamina,100);assert.ok(s.durability<85,'normal fighting strength still damages the line');close(s.staminaClock,0);s.advance(until+.2499);assert.equal(s.fishStamina,100);s.advance(until+.2501);assert.equal(s.fishStamina,97);
});

test('another impact refreshes the grace window while preserving partial stamina progress',()=>{
 const s=fight({fish:profile({struggle:{minAngle:90,maxAngle:90,durations:[100]}}),isWater:(x,z)=>z> -23.2});s.advance(15.551);const h=hits(s);assert.equal(h.length,4);close(s.staminaBlockedUntil,16);s.isWater=()=>true;s.struggleYaw=Math.PI/2;s.setRodYaw(s.struggleYaw,15.551);s.setReeling(true,15.551);s.advance(15.999);assert.equal(s.fishStamina,100);s.advance(16.251);assert.equal(s.fishStamina,97);
});

test('a stamina tick exactly coincident with impact is deferred, and no lost clock time is drained during grace',()=>{
 const fish=profile({strength:{interval:10,amount:3},speed:10});
 const control=fight({fish,isWater:()=>true});control.setRodYaw(Math.PI/2,15);control.setReeling(true,15);control.advance(15.25);const boundary=control.fishX;
 const s=fight({fish,isWater:x=>x>boundary});s.setRodYaw(Math.PI/2,15);s.setReeling(true,15);s.advance(15.25);assert.equal(hits(s).length,1);assert.equal(s.fishStamina,100);close(s.staminaClock,1);close(s.staminaBlockedUntil,15.75);s.advance(15.749);assert.equal(s.fishStamina,100);s.advance(15.75001);assert.equal(s.fishStamina,99.5);assert.ok(s.staminaClock<.001);
});

test('partial drain progress and the grace deadline agree across long updates and 25/50/100Hz',()=>{
 const make=()=>{const s=fight({fish:profile({strength:{interval:10,amount:3},speed:2})});s.setRodYaw(.8,15);s.setReeling(true,15);return s;};const a=make();a.advance(17);const h=hits(a);assert.equal(h.length,1);
 for(const fps of [25,50,100]){const b=make();for(let i=1;i<=2*fps;i++)b.advance(15+i/fps);const e=hits(b);close(e[0].at,h[0].at,1e-6);for(const key of ['fishStamina','staminaClock','staminaBlockedUntil','phaseEndsAt','durability'])close(a[key],b[key],1e-6);}
});

test('failing and casting again clear the shore retry and stamina grace clocks',()=>{
 const s=fight({isWater:x=>x>-.1});s.advance(15.11);assert.ok(Number.isFinite(s.staminaBlockedUntil));s.fail('escaped',15.11);assert.equal(s.staminaBlockedUntil,-Infinity);assert.equal(s.nextShoreHitAt,-Infinity);s.cast(16,0);assert.equal(s.snapshot(16).staminaBlockedUntil,null);assert.equal(s.snapshot(16).nextShoreHitAt,null);
});
