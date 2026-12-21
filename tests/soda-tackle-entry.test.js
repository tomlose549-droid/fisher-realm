import test from 'node:test';
import assert from 'node:assert/strict';
import {createMapEntry} from '../map-entry.js';
import {createPlayerStorage} from '../player-storage.js';
import {PlayerStorage} from '../storage-rules.js';
import {WORLD_LOCATIONS} from '../world-map-data.js';

const limits=['summer-pond','amazon-confluence','amazon-flooded-forest','sac-actun','bynoe-harbour'];
const gear=['8号鱼线','9号鱼线','10号鱼线','3号渔轮-进阶钓手'];
function fixture(items=[],equipment={},box=[]){
  let disk=JSON.stringify({version:1,items,storage:{version:1,coins:500,rodUpgraded:true,equipment,boxes:[{unlocked:true,items:box}]}});
  let fail=false,mapId=null;
  const store=createPlayerStorage({getMapId:()=>mapId,storage:{getItem:()=>disk,setItem(k,v){if(fail)throw Error('quota');disk=v;}}});
  return {store,fail:()=>fail=true,enter:id=>mapId=id,reload:()=>new PlayerStorage(JSON.parse(disk))};
}

test('five destinations reject Soda Shop lines and reel before workbench or fee, both carried and equipped',async()=>{
  assert.deepEqual(WORLD_LOCATIONS.slice(0,5).map(l=>l.id),limits);
  for(const name of gear)for(const equipped of [false,true]){
    const slot=name===gear[3]?'reel':'line',item={id:'1',name,x:0,y:0};
    const {store}=equipped?fixture([],{[slot]:item}):fixture([item]);
    const before=store.snapshot();
    let calls=0;
    const entry=createMapEntry({store,beforePrepare:()=>++calls,prepare:async()=>++calls,activate:()=>++calls,rollback:()=>++calls});
    for(const id of limits)await assert.rejects(entry.enter(id),e=>e.blockedTackle&&e.message.includes(name));
    assert.equal(calls,0);
    await entry.enter('indian-island');
    assert.equal(calls,3);
    assert.deepEqual(store.snapshot(),before);
  }
});

test('warehouse stock, lures, upgrade and other equipment remain allowed, no in-map refit or transfer bypass',async()=>{
  const f=fixture([{name:'8号软饵-雷龙',id:'1',x:0,y:0}],{line:{name:'7号鱼线',id:'2'}},[{name:gear[0],id:'3',x:0,y:0}]);
  const {store}=f;
  const entry=createMapEntry({store,prepare:async id=>id,activate:f.enter,rollback(){}});
  await entry.enter('sac-actun');
  const before=store.snapshot();
  assert.equal(store.model.coins,384);
  assert.equal(store.model.rodUpgraded,true);
  assert.equal(store.run('equip',['3',0,'line']).ok,false);
  assert.equal(store.run('transfer',['3',0,'bag',1,0]).ok,false);
  assert.deepEqual(store.snapshot(),before);
  f.enter('indian-island');
  assert.equal(store.run('equip',['3',0,'line']).ok,true);
});

test('explicit stow preserves wear and identities and rolls back the entire batch on space or write failure',()=>{
  const bag=[{id:'1',name:gear[1],lineWear:4,x:0,y:0},{id:'2',name:'6号假饵',x:1,y:0}];
  const equipment={line:{id:'3',name:gear[2],lineWear:8},reel:{id:'4',name:gear[3]}};
  for(const mode of ['full','save','ok']){
    const box=[];
    if(mode==='full')for(let i=0;i<100;i++)if(i%10>=2||i>=20)box.push({name:'1号鱼线',id:String(i+10),x:i%10,y:Math.floor(i/10)});
    const f=fixture(bag,equipment,box),before=f.store.snapshot();
    if(mode==='save')f.fail();
    const result=f.store.run('storeRestrictedTackle',['summer-pond']);
    const saved=f.reload();
    if(mode!=='ok'){
      assert.equal(result.ok,false);
      assert.deepEqual(f.store.snapshot(),before);
      assert.deepEqual(saved.serialize(),before);
    }else{
      assert.equal(result.count,3);
      assert.deepEqual(saved.equipment,{line:null,reel:null});
      assert.deepEqual(saved.inventory.items.map(i=>i.id),['2']);
      assert.deepEqual(saved.boxes[0].items.map(i=>[i.id,i.lineWear]).sort(),[['1',4],['3',8],['4',undefined]]);
      assert.equal(saved.coins,500);
    }
  }
});
