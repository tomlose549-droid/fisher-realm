import test from 'node:test';
import assert from 'node:assert/strict';
import {baitWaitReduction,SHOP_ITEMS} from '../item-data.js';
import {ThreeRodSession} from '../multi-rod-rules.js';
import {getMapContext,listMaps} from '../map-registry.js';
import {createPlayerStorage} from '../player-storage.js';
import {createLureCasting} from '../lure-casting.js';
const c=getMapContext();
function rig(name,unit=0,context=c){return new ThreeRodSession({random:()=>unit,player:{x:0,z:0},isWater:()=>true,fishPool:context.fishPool,encounters:context.encounters,prepareCast:()=>({ok:true,lure:name})});}

test('all current and future selected names containing 假饵 receive exactly two seconds, not image names or other lures',()=>{
 for(const item of SHOP_ITEMS)assert.equal(baitWaitReduction(item.name),item.name.includes('假饵')||['LURE_8','LURE_9','LURE_10'].includes(item.id)?2:0);
 for(const name of ['5号假饵','未来假饵','99号假饵-测试','假饵','假饵假饵'])assert.equal(baitWaitReduction(name),2);
 for(const name of [null,undefined,'','1号亮片','2号亮片','3号亮片','4号亮片-中体型吸引','1号鱼线'])assert.equal(baitWaitReduction(name),0);
});

test('every map has 13–58 second artificial-bait waits and unchanged 15–60 second ordinary waits, with the full 3.7-second click window',()=>{
 for(const {id}of listMaps())for(const unit of [0,.5,1])for(const name of [null,'2号亮片','5号假饵','未来假饵','6号假饵','7号假饵','8号软饵-雷龙','9号硬饵','10号硬饵-大型鱼吸引']){
  const m=rig(name,unit,getMapContext(id));m.cast(10,0);const s=m.rods[0].session,delay=15+unit*45-baitWaitReduction(name);
  assert.equal(s.biteAt,10+delay);assert.equal(s.hookDeadline,s.biteAt+3.7);m.advance(s.biteAt-.001);assert.equal(m.state,'waiting');m.advance(s.biteAt);assert.equal(m.state,'bite');assert.equal(m.choose(0,s.hookDeadline).ok,true);
 }
});

test('three-rod guarantee also shifts by two seconds, including the eligibility boundary',()=>{
 for(const unit of [1,.22]){const normal=rig(null,unit),bait=rig('5号假饵',unit);for(const t of [0,1,2]){normal.cast(t,0);bait.cast(t,0);}assert.equal(normal.events.filter(e=>e.type==='guaranteed').length,1);assert.equal(bait.events.filter(e=>e.type==='guaranteed').length,1);for(let i=0;i<3;i++)assert.ok(Math.abs(normal.rods[i].session.biteAt-bait.rods[i].session.biteAt-2)<1e-9);}
 for(const start of [0,.1]){const boundary=rig('5号假饵',.2);for(const t of [start,start+1,start+2])boundary.cast(t,0);assert.equal(boundary.events.filter(e=>e.type==='guaranteed').length,0);}
 let n=0;const overdue=rig('5号假饵',1);overdue.random=()=>n++<6?1:0;overdue.cast(0,0);overdue.cast(25,0);overdue.cast(26,0);const event=overdue.events.find(e=>e.type==='guaranteed');assert.ok(event);const selected=overdue.rods.find(r=>r.id===event.rodId);assert.equal(selected.session.biteAt,26);assert.equal(selected.session.hookDeadline,29.7);
});

function saved(){let blocked=false,disk=JSON.stringify({version:1,items:[{id:'1',name:'5号假饵',quantity:1,x:0,y:0},{id:'2',name:'2号亮片',quantity:5,x:1,y:0}],storage:{version:1,coins:67,equipment:{line:{id:'3',name:'1号鱼线',lineWear:20},reel:null}}});const io={getItem:()=>disk,setItem(k,v){if(blocked)throw Error('quota');disk=v;}},store=createPlayerStorage({storage:io}),lures=createLureCasting({store,encounters:c.encounters,random:()=>0});const m=new ThreeRodSession({random:()=>0,player:{x:0,z:0},isWater:()=>true,fishPool:c.fishPool,encounters:c.encounters,prepareCast:o=>lures.prepare(o),beginFight:()=>lures.beginFight(),finishFight:o=>lures.finish(o)});return {m,store,io,block(){blocked=true;}};}

test('last artificial bait powers all three initial rods; timeout replacement uses the next lure without altering retained waits or consuming unselected line wear',()=>{
 const {m,store,io}=saved();for(const t of [0,1,2])assert.equal(m.cast(t,0).ok,true);assert.deepEqual(m.rods.map(r=>r.session.biteAt-r.session.castAt),[13,13,13]);assert.ok(m.rods.every(r=>r.lure==='5号假饵'));assert.equal(store.model.inventory.items.some(i=>i.name==='5号假饵'),false);assert.equal(store.model.inventory.items.find(i=>i.name==='2号亮片').quantity,5);const kept=m.rods.slice(1).map(r=>r.session.biteAt);m.advance(16.71);m.cast(16.71,0);assert.equal(m.rods.find(r=>r.slot===0).lure,'2号亮片');assert.equal(m.rods.find(r=>r.slot===0).session.biteAt,31.71);assert.deepEqual(m.rods.filter(r=>r.slot!==0).map(r=>r.session.biteAt),kept);assert.equal(store.model.inventory.items.find(i=>i.name==='2号亮片').quantity,4);assert.equal(store.model.equipment.line.lineWear,20);assert.equal(store.model.pendingCast,null);const reload=createPlayerStorage({storage:io});assert.equal(reload.model.coins,67);assert.equal(reload.model.inventory.items.find(i=>i.name==='2号亮片').quantity,4);
});

test('warehouse-only bait, admin selection and failed debit cannot obtain a faster bite',()=>{
 let f=saved();f.store.model.inventory.items[0].x=null;f.store.model.inventory.items[0].y=null;f.m.cast(0,0);assert.equal(f.m.rods[0].lure,'2号亮片');assert.equal(f.m.rods[0].session.biteAt,15);
 f=saved();f.m.setForcedFish('罗非鱼');f.m.cast(0,0);assert.equal(f.m.rods[0].lure,null);assert.equal(f.m.rods[0].session.biteAt,15);assert.equal(f.store.model.inventory.items.find(i=>i.name==='5号假饵').quantity,1);
 f=saved();f.block();assert.equal(f.m.cast(0,0).ok,false);assert.equal(f.m.rods.length,0);assert.equal(f.store.model.inventory.items.find(i=>i.name==='5号假饵').quantity,1);
});
