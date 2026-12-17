import test from 'node:test';
import assert from 'node:assert/strict';
import {ThreeRodSession} from '../multi-rod-rules.js';
import {getMapContext} from '../map-registry.js';
import {withLure} from '../lure-encounters.js';
import {FishDiscoveries} from '../fish-discoveries.js';

const {fishPool,encounters}=getMapContext('amazon-confluence');
const sample=(name,table=encounters)=>{
 const row=table.ranges.find(r=>r.profile.name===name);
 assert.ok(row?.units>0,name);
 return (row.start+row.end)/20000;
};
function setup(options={}){
 const guide=new FishDiscoveries();
 let rolls=[];
 const game=new ThreeRodSession({fishPool,encounters,isDiscovered:id=>guide.has(id),
  random:()=>rolls.shift()??0,...options});
 function cast(t,roll,...rest){
  rolls=[roll,...rest];
  assert.ok(game.cast(t,0).ok);
  return game.session;
 }
 function miss(t,trigger=0){
  rolls=[trigger];game.advance(t+19);
  return game.drainEvents().find(e=>e.type==='missed');
 }
 return {game,guide,cast,miss};
}
test('22% boundary, quality and actual guide status decide eligibility',()=>{
 for(const [name,known,eligible] of [
  ['孔雀鲈',false,false],['链纹狗鱼',false,true],['链纹狗鱼',true,false],
  ['长吻雀鳝',true,false],['黑龙鱼',false,true],['黑龙鱼',true,false],
  ['银龙鱼',true,true],['金龙鱼',true,true],['巨骨舌鱼',false,true]
 ]){
  for(const roll of [.219999,.22]){
   const f=setup();f.cast(0,sample(name));
   if(known)f.guide.unlock(name);
   assert.equal(f.miss(0,roll).lingering,eligible&&roll<.22,name);
  }
 }
});
test('exact return chances decrease by ten points and stop after the sixth cast',()=>{
 for(let step=0;step<=6;step++){
  const f=setup();f.cast(0,sample('银龙鱼'));f.miss(0);
  for(let i=0;i<step;i++){
   const t=20+i*20;
   assert.notEqual(f.cast(t,(60-10*i)/100).profile.name,'银龙鱼');
   f.miss(t,1);
  }
  const s=f.cast(20+step*20,Math.max(0,(60-10*step)/100-.000001));
  assert.equal(s.profile.name,step===6?'罗非鱼':'银龙鱼');
 }
});
test('three rods share one sequence, failed preparation and invalid casts do not use it',()=>{
 let deny=false;
 const f=setup({prepareCast:()=>({ok:!deny})});
 f.cast(0,sample('银龙鱼'));f.miss(0);
 deny=true;assert.equal(f.game.cast(20,0).ok,false);deny=false;
 f.cast(21,.6);assert.equal(f.game.cast(21.1,0).ok,false);
 f.cast(22,.5);f.cast(23,.39999);
 assert.deepEqual(f.game.rods.map(r=>r.session.profile.name),['罗非鱼','罗非鱼','银龙鱼']);
});
test('failure after hooking or netting starts a fresh full-stamina encounter',()=>{
 for(const reason of ['line-broken','escaped','net-timeout','net-escaped']){
  const f=setup(),s=f.cast(0,sample('金龙鱼'));
  assert.ok(f.game.choose(0,15).ok);
  s.fishStamina=0;
  if(reason.startsWith('net-')){
   s.caught(16);f.game.advance(16);
   if(reason==='net-escaped')f.game.clickNet(17);
   f.game.advance(27);
  }else{s.fail(reason,16);f.game.advance(16);}
  const failure=f.game.drainEvents().find(e=>e.type==='failed');
  assert.equal(failure.reason,reason);assert.ok(failure.lingering);
  const again=f.cast(28,.59);
  assert.equal(again.profile,s.profile);assert.equal(again.fishStamina,s.profile.stamina);
  assert.equal(f.game.catches,0);
 }
});
test('after either outcome, skip lower tiers then redraw once from the full baited pool',()=>{
 const table=withLure(encounters,'5号假饵');
 for(const success of [false,true]){
  const f=setup({prepareCast:()=>({ok:true,encounters:table})});
  f.cast(0,sample('银龙鱼',table));f.miss(0);
  f.cast(20,.1);
  if(success){
   assert.ok(f.game.choose(0,35).ok);
   f.game.session.caught(36);f.game.advance(36);
   f.game.clickNet(37);f.game.clickNet(38);f.game.advance(39);
   assert.equal(f.game.catches,1);
  }else assert.equal(f.miss(20).lingering,false);
  assert.equal(f.cast(40,sample('黑龙鱼',table)).profile.name,'黑龙鱼');
  const low=sample('普通鲤鱼',table);
  assert.equal(f.cast(41,sample('金龙鱼',table),low).profile.name,'普通鲤鱼');
  assert.equal(f.cast(42,sample('银龙鱼',table)).profile.name,'银龙鱼');
 }
});
test('equal tier also triggers exactly one redraw, even if the redraw is higher',()=>{
 const f=setup();f.cast(0,sample('银龙鱼'));f.miss(0);f.cast(20,0);f.miss(20);
 assert.equal(f.cast(40,sample('蓝宝石雷龙'),sample('金龙鱼'),0).profile.name,'金龙鱼');
 assert.equal(f.cast(41,sample('金龙鱼'),0).profile.name,'金龙鱼');
});
test('a waiting return rod cancelled by a different bite does not arm a redraw',()=>{
 const f=setup();f.cast(0,sample('银龙鱼'));f.miss(0);
 f.cast(20,0,1);f.cast(21,0);
 assert.ok(f.game.choose(1,36).ok);
 f.game.session.fail('escaped',37);f.game.advance(37);
 assert.equal(f.cast(38,.49).profile.name,'银龙鱼');
});
test('interruptions, forced fish and exclusive collectibles never start a return',()=>{
 const f=setup();f.cast(0,sample('银龙鱼'));f.game.choose(0,15);f.game.interrupt(16);
 assert.equal(f.cast(17,0).profile.name,'罗非鱼');
 f.game.interrupt(18);f.game.setForcedFish('金龙鱼');f.cast(19,0);
 assert.equal(f.miss(19).lingering,false);
 const hidden=setup(getMapContext('snack-room'));hidden.cast(0,0);
 assert.equal(hidden.miss(0).lingering,false);
});
