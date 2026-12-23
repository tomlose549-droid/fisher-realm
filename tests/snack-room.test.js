import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG} from '../fish-data.js';
import {ITEMS,isFishName,SHOP_ITEMS} from '../item-data.js';
import {ROOM_ID,bagPoint,opening} from '../maps/snack-room.js';
import {getMapContext,listMaps} from '../map-registry.js';
import {withLure} from '../lure-encounters.js';
import {ThreeRodSession} from '../multi-rod-rules.js';
import {PlayerStorage} from '../storage-rules.js';
import {ownsToken} from '../token-hold.js';

const room=getMapContext(ROOM_ID);
const tube='桶装乐事',bag='袋装乐事';
test('secret room stays off the map and has an exact 50/50 table with every lure',()=>{
  assert.equal(room.entryFee,0);
  assert.equal(listMaps().some(m=>m.id===ROOM_ID),false);
  for(const map of listMaps())assert.ok(getMapContext(map.id).fishPool.every(p=>![tube,bag].includes(p.name)));
  const tables=[room.encounters,...SHOP_ITEMS.filter(i=>i.kind==='lure').map(i=>withLure(room.encounters,i.name))];
  for(const table of tables){
    assert.deepEqual(table.fishPool.map(p=>table.probabilityFor(p.id)),[50,50]);
    assert.deepEqual([0,.499999,.5,1].map(n=>table.pick(n).name),[tube,tube,bag,bag]);
  }
});

test('the recessed liner ends at the playable boundary of every torn edge',async()=>{
  const {linerGeometry}=await import('../rendering/snack/bag.js');
  const g=linerGeometry(),p=g.getAttribute('position');
  assert.ok(p.getY(0)<-1);
  const {segments,centerZ}=opening;
  for(let j=0;j<segments;j++){
    const i=p.count-segments+j,k=p.count-segments+(j+1)%segments;
    const x=(p.getX(i)+p.getX(k))*.5,z=(p.getZ(i)+p.getZ(k))*.5-centerZ;
    assert.equal(p.getY(i),0);
    assert.ok(room.isWater(x*.99999,centerZ+z*.99999));
    assert.ok(!room.isWater(x*1.00001,centerZ+z*1.00001));
    assert.ok(!room.isWater(x*.99,centerZ+z*.99,.98));
  }
  g.dispose();
  assert.equal(room.isWater(0,0),false);
  for(const yaw of [-.65,0,.65])assert.ok(room.isWater(-23*Math.sin(yaw),-23*Math.cos(yaw),.98));
  for(const [x,z] of [[-23,0],[23,0],[0,23],[0,-48]])assert.ok(!room.isWater(x,z));
});
test('hitting the bag wall uses the normal turn, damage and stamina protection',()=>{
  const r=new ThreeRodSession({...room,random:()=>0});
  r.cast(0,0);
  const t=r.session.biteAt;
  assert.ok(r.choose(0,t).ok);
  const s=r.session,[x,z]=bagPoint(opening.segments*3/4,.9999);
  const side=s.phaseSide,end=s.phaseEndsAt;
  s.fishX=x;s.fishZ=z;s.struggleYaw=Math.PI/2;
  s.advance(t+.025);
  assert.ok(room.isWater(s.fishX,s.fishZ));
  assert.equal(s.durability,85);
  assert.equal(s.phaseSide,-side);assert.equal(s.phaseEndsAt,end);
  assert.ok(s.nextShoreHitAt>=t+.1);
  assert.ok(Math.abs(s.staminaBlockedUntil-s.nextShoreHitAt-.4)<1e-7);
});

for(const [name,profile,w,h,u] of [[tube,'AMERICAN_EEL',1,2,.1],[bag,'CHANNEL_CATFISH',2,1,.8]]){
  test(name+' uses the specified fight and cannot consume a forced normal species',()=>{
    const ownerState={fishName:'罗非鱼',remaining:6};
    const r=new ThreeRodSession({...room,ownerState,random:()=>u});
    assert.equal(r.setForcedFish('美洲鳗鲡'),false);
    assert.ok(r.cast(0,0).ok);
    const t=r.session.biteAt;
    r.advance(t);
    assert.ok(r.choose(0,t).ok);
    const {id,catchColor,...actual}=r.session.profile;
    assert.equal(id,ITEMS[name].id);
    assert.equal(catchColor,ITEMS[name].color);
    const {catchColor:originalColor,...original}=FISH_CATALOG.byId[profile];
    assert.deepEqual(actual,{...original,name});
    r.session.caught(t+.1);r.advance(t+.1);
    assert.equal(r.state,'net-ready');
    assert.ok(r.clickNet(t+.2));
    r.advance(t+1);
    if(r.state==='net-struggling')assert.ok(r.clickNet(t+1.1));
    assert.equal(r.lastCatchName,name);
    assert.deepEqual(r.ownerState,ownerState);
  });
  test(name+' persists in pile, bag and warehouse, cannot satisfy quests and sells for 0',()=>{
    const meta=ITEMS[name];
    assert.deepEqual([meta.kind,meta.quality,meta.w,meta.h],['collectible','rainbow',w,h]);
    assert.equal(isFishName(name),false);
    let m=new PlayerStorage();
    assert.equal(ownsToken(m),false);
    assert.ok(m.redeemCode('67电竞不成').ok);
    assert.ok(ownsToken(m));
    assert.equal(m.giveFish(name).ok,false);
    const {id}=m.addFish(name).item;
    assert.ok(m.movePile(id).ok);
    m=new PlayerStorage(m.serialize());
    assert.ok(m.moveBag(id,0,0).ok);
    m=new PlayerStorage(m.serialize());
    assert.ok(m.transfer(id,'bag',0,4,0).ok);
    m=new PlayerStorage(m.serialize());
    assert.equal(m.submitQuestFish('main-1',0,id).ok,false);
    const sale=m.sell(id,0);
    assert.ok(sale.ok);
    assert.equal(sale.price,0);
    assert.equal(m.coins,67);
    assert.ok(ownsToken(m));
    assert.equal(m.sell(id,0).ok,false);
  });
}
