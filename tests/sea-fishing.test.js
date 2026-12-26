import test from 'node:test';
import assert from 'node:assert/strict';
import {FISH_CATALOG,FISH_DATA} from '../fish-data.js';
import {FishingSession} from '../fishing-rules.js';
import {ThreeRodSession,lingerChance} from '../multi-rod-rules.js';
import {getMapContext} from '../map-registry.js';
import {blockedCarry} from '../map-entry.js';
import {PlayerStorage} from '../storage-rules.js';
import {createPlayerStorage} from '../player-storage.js';
import {createLureCasting} from '../lure-casting.js';
import {cloudDatabase} from './helpers/cloud-db.js';

const island=getMapContext('indian-island'),port=getMapContext('bynoe-harbour');
const bat=FISH_CATALOG.byId.SHORTFIN_BATFISH;

test('the batfish has an equal island share, cannot be sold and never lingers',()=>{
  assert.equal(island.encounters.probabilityFor('SHORTFIN_BATFISH'),100/island.fishPool.length);
  assert.equal(port.encounters.probabilityFor('SHORTFIN_BATFISH'),0);
  const model=new PlayerStorage(),gift=model.giveFish(bat.name);
  assert.ok(gift.ok);
  assert.match(model.sell(gift.item.id,gift.box).error,/未定价/);
  const round=new ThreeRodSession({fishPool:island.fishPool,encounters:island.encounters,random:()=>0,isDiscovered:()=>false});
  assert.ok(round.cast(0,0).ok);
  round.advance(19);
  assert.equal(round.drainEvents().find(e=>e.type==='missed').lingering,false);
  assert.equal(round.lingering,null);
});

test('six island profiles use the updated fight parameters',()=>{
  const expected=[
    ["短鳍蝙蝠鱼",0.25,7,7.7,78,5,34,51,[3.5,2.5,2.4,1.8]],
    ["平头鲻",0.21,8,7.4,89,4.8,31,45,[3.5,2.7,2.5,2.1]],
    ["沙鲈",0.2,8,7.7,99,4.7,33,41,[4.9,6.1,1.4,1.5]],
    ["条纹笛鲷",0.16,5,7.8,58,5,30,43,[3.6,3,3.6,2.4]],
    ["印度尼西亚笛鲷",0.15,5,8.1,56,5.1,35,42,[3.5,2.8,3.4,2.3]],
    ["澳洲海滩鲑",0.21,7,8.5,94,5.3,33,41,[4.8,4.8,4.8,1.3,1.3]]
  ];
  for(const spec of expected){
    const fish=island.fishPool.find(f=>f.name===spec[0]);
    const {strength,struggle}=fish;
    assert.deepEqual([fish.name,strength.interval,strength.amount,fish.speed,fish.stamina,fish.restDuration,
      struggle.minAngle,struggle.maxAngle,struggle.durations],spec);
  }
});

const islandAdditions=['平头鲻','沙鲈','条纹笛鲷','印度尼西亚笛鲷','澳洲海滩鲑','蓝马鲅','长尾鱵','黄金笛鲷','斜带石斑鱼','黄金鲹'];
test('new island species use equal sea shares and cannot be sold before pricing',()=>{
  for(const name of islandAdditions){
    const fish=FISH_DATA.find(f=>f.name===name);
    assert.equal(fish.seaFish,true);
    assert.equal(fish.naturalMap,'indian-island');
    assert.equal(island.encounters.probabilityFor(fish.id),100/island.fishPool.length);
    assert.equal(lingerChance(fish,()=>false),0);
    const model=new PlayerStorage(),gift=model.giveFish(name);
    assert.ok(gift.ok);
    const saved=model.serialize();
    assert.match(model.sell(gift.item.id,gift.box).error,/未定价/);
    assert.deepEqual(model.serialize(),saved);
  }
});

test('new island species are available to gifts and commands in the isolated database',async t=>{
  const {db}=await cloudDatabase();t.after(()=>db.close());
  const result=await db.query('select name from fr_private.gift_fish_names where name = any($1::text[])',[islandAdditions]);
  assert.deepEqual(new Set(result.rows.map(r=>r.name)),new Set(islandAdditions));
});

test('sea fish require yellow even when undiscovered and keep the same chance after discovery',()=>{
  for(const known of [true,false]){
    for(const quality of ['turquoise','dark purple','violet','pink','yellow','orange','red','dark red']){
      assert.equal(lingerChance({quality,seaFish:true},()=>known),['yellow','orange','red','dark red'].includes(quality) ? .4 : 0);
    }
  }
  assert.equal(lingerChance(FISH_DATA.find(f=>f.name===bat.name),()=>false),0);
});

test('escape only beyond 75m for sea fish, 50m for the four harbour profiles',()=>{
  for(const fish of [bat,...port.fishPool]){
    const limit=fish===bat?75:50;
    const s=new FishingSession(()=>0,{fish});
    s.cast(0,0);assert.ok(s.hook(15));
    s.struggleYaw=0;s.fishZ=-(limit-s.fishMoveSpeed*.1);
    s.advance(15.1);
    assert.equal(s.state,'fighting');
    assert.ok(Math.abs(s.distance-limit)<1e-7);
    s.advance(15.101);
    assert.equal(s.failure.reason,'escaped');
  }
});

const basic='1号渔轮-初学者',soda='3号渔轮-进阶钓手';
function setup(){
  let map='bynoe-harbour',fail=false;
  let disk=JSON.stringify({version:1,items:[],storage:{version:1,
    equipment:{line:{name:'1号鱼线',id:'1',lineWear:9},reel:{name:basic,id:'2'}},
    boxes:[{unlocked:true,items:[{name:basic,id:'3',x:0,y:0},{name:soda,id:'4',x:2,y:0}]}]}});
  const store=createPlayerStorage({getMapId:()=>map,storage:{getItem:()=>disk,setItem(k,v){if(fail)throw Error();disk=v;}}});
  return {store,reload:()=>new PlayerStorage(JSON.parse(disk)),enter:id=>map=id,fail:()=>fail=true};
}

test('legacy reel stays fresh, same model requires another real item, duplicate saves are rejected',()=>{
  const {store,reload,fail}=setup();
  assert.equal(store.model.tackleStats('sea').fishSpeedScale,.99);
  assert.equal(store.run('equip',['2',0,'seaReel']).ok,false);
  assert.ok(store.run('equip',['3',0,'seaReel']).ok);
  const model=reload();
  assert.equal(model.equipment.reel.id,'2');
  assert.equal(model.equipment.seaReel.id,'3');
  const invalid=model.serialize();invalid.storage.equipment.seaReel.id='2';
  assert.throws(()=>new PlayerStorage(invalid),/装备/);
  const before=store.snapshot();fail();
  assert.equal(store.run('unequip',['seaReel']).ok,false);
  assert.deepEqual(store.snapshot(),before);
});

test('only sea reel survives clear and reload even without a line or freshwater reel',()=>{
  const model=new PlayerStorage({version:1,items:[],storage:{version:1,equipment:{seaReel:{id:'1',name:basic}}}});
  model.clearAll();
  const restored=new PlayerStorage(model.serialize());
  assert.equal(restored.equipment.seaReel.id,'1');
  assert.equal(restored.equipment.reel,null);
  assert.ok(restored.unequip('seaReel').ok);
});

test('map chooses one reel per cast, shared wear settles once, inactive Soda reel stays behind',()=>{
  const {store,enter,reload}=setup();
  enter('indian-island');
  assert.ok(store.run('equip',['4',0,'seaReel']).ok);
  assert.deepEqual(blockedCarry('bynoe-harbour',store.model),[]);
  const cast=createLureCasting({store,encounters:island.encounters,random:()=>0});
  const first=cast.prepare({deferWear:true});
  assert.equal(first.equipment.lineMaximum,122);
  assert.equal(cast.prepare({reuse:first}).equipment.lineMaximum,122);
  assert.equal(cast.beginFight().equipment.lineMaximum,122);
  assert.equal(store.run('unequip',['seaReel']).ok,false);
  assert.ok(cast.finish('caught').ok);
  enter('bynoe-harbour');
  assert.equal(cast.prepare({deferWear:true}).equipment.lineMaximum,104);
  assert.equal(reload().equipment.line.lineWear,8);
  assert.equal(first.equipment.lineMaximum,122);
  assert.ok(store.run('unequip',['seaReel']).ok);
  assert.equal(reload().equipment.reel.id,'2');
});

test('isolated gift and command allowlist contains the batfish',async t=>{
  const {db}=await cloudDatabase();t.after(()=>db.close());
  assert.equal((await db.query('select name from fr_private.gift_fish_names where name=$1',[bat.name])).rows.length,1);
});
