import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutFrom,ROOM,displays,sizes,spawn,walk,walkable} from '../aquarium-layout.js';
import {createSaveSlots,SAVE_SLOTS_KEY} from '../save-slots.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('gallery defaults to ten metres square, two metres high and white walls',()=>{
  assert.equal(ROOM.side,10);assert.equal(ROOM.height,2);assert.equal(layoutFrom().wall,'white');
  const bad=layoutFrom({wall:'prototype',light:'x',displays:[{tank:'constructor',plants:'ruby'},null]});
  assert.equal(bad.displays.length,3);assert.equal(bad.displays[0].tank,'wide');
  assert.equal(bad.displays[0].plants,'ruby');assert.equal(bad.wall,'white');
});
test('walking is relative to view, 1.4 metres per second even on diagonals, with wall sliding',()=>{
  const layout=layoutFrom();
  for(const [forward,right] of [[1,0],[0,-1],[1,1]]){
    const p=spawn();walk(p,forward,right,1,layout);close(Math.hypot(p.x,p.z-spawn().z),1.4);
  }
  const p=spawn();p.yaw=Math.PI/2;walk(p,1,0,1,layout);close(p.x,-1.4);
  p.yaw=0;walk(p,-1,0,10,layout);assert.ok(p.z<=4.76&&p.z>4.69);
  walk(p,-1,1,1,layout);assert.ok(p.x>-.5);assert.ok(walkable(p.x,p.z,layout));
});
test('every cabinet orientation blocks movement, removal clears its footprint',()=>{
  for(const [i,site] of displays.entries())for(const tank of Object.keys(sizes)){
    const layout=layoutFrom();layout.displays[i].tank=tank;
    const p={x:site.x+3*Math.sin(site.yaw),z:site.z+3*Math.cos(site.yaw),yaw:site.yaw};
    assert.equal(walkable(site.x,site.z,layout),tank==='empty');
    const wallDistance=ROOM.side/2-ROOM.radius-(site.yaw?Math.abs(site.x):Math.abs(site.z));
    walk(p,1,0,(3+wallDistance+.1)/ROOM.speed,layout);
    const clearance=Math.hypot(p.x-site.x,p.z-site.z);
    if(tank!=='empty'){
      const limit=sizes[tank].depth/2+ROOM.radius;
      assert.ok(clearance>=limit-1e-8&&clearance<limit+.061);
    }else {
      assert.ok(clearance>wallDistance-.061&&clearance<=wallDistance+1e-8);
      assert.ok(walkable(p.x,p.z,layout));
    }
  }
});
test('layout saves isolate slots and preserve inventory, discoveries and newer revisions',()=>{
  let value=null,blocked=false;
  const storage={getItem:k=>k===SAVE_SLOTS_KEY?value:null,setItem(k,v){if(blocked)throw Error('quota');value=v;}};
  const open=()=>createSaveSlots({storage});
  const a=open(),stale=open(),before=a.snapshot().slots[0].data;
  const layout=layoutFrom({wall:'sea'});
  assert.ok(a.aquarium.save(layout).ok);layout.wall='wood';
  assert.equal(a.aquarium.read().wall,'sea');
  assert.deepEqual(a.snapshot().slots[0].data,{...before,aquarium:layoutFrom({wall:'sea'})});
  const text=value;
  assert.equal(stale.aquarium.save(layout).ok,false);
  blocked=true;assert.equal(a.aquarium.save(layout).ok,false);assert.equal(value,text);blocked=false;
  assert.ok(a.create().ok);const b=open();assert.equal(b.aquarium.read(),undefined);
  assert.ok(b.aquarium.save(layout).ok);assert.ok(b.select('1').ok);assert.equal(open().aquarium.read().wall,'sea');
});
