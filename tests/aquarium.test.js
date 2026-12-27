import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutFrom,ROOM,freePlace,openEntrance,overlaps,problem,safePosition,spawn,walk,walkable} from '../aquarium-layout.js';
import {createSaveSlots,SAVE_SLOTS_KEY} from '../save-slots.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('gallery defaults to ten metres square, two metres high and white walls',()=>{
  assert.equal(ROOM.side,10);assert.equal(ROOM.height,2);assert.equal(layoutFrom().wall,'white');
  const bad=layoutFrom({wall:'prototype',light:'x',displays:[{tank:'constructor',plants:'ruby'},null]});
  assert.equal(bad.objects.length,3);assert.equal(bad.objects[0].type,'wide');
  assert.ok(bad.objects[0].items.some(o=>o.type==='ruby'));assert.equal(bad.wall,'white');
});
test('migrate legacy layouts without restoring deleted tanks, or resurrecting empty designs',()=>{
  const old={wall:'wood',light:'blue',displays:[{tank:'empty'},{tank:'wide',plants:'none',bed:'gravel'},{tank:'round',plants:'ruby'}]};
  const migrated=layoutFrom(old);
  assert.deepEqual(migrated.objects.map(o=>o.type),['wide','round']);
  assert.equal(migrated.objects[0].bed,'gravel');
  assert.ok(migrated.objects[0].items.every(o=>['rock','moss'].includes(o.type)));
  assert.deepEqual(layoutFrom(migrated),migrated);
  assert.deepEqual(layoutFrom({...migrated,objects:[]}).objects,[]);
  assert.deepEqual(layoutFrom(layoutFrom()),layoutFrom());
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
const obj=(type,x=0,z=0,yaw=0,id=1)=>({type,x,z,yaw,id});
test('rotated tank stops walking and clipping, removal releases its footprint',()=>{
  for(const type of ['wide','round','bench','lantern']){
    const yaw=.71,a=obj(type,0,0,yaw),layout={objects:[a]};
    const p={x:3*Math.sin(yaw),z:3*Math.cos(yaw),yaw};
    walk(p,1,0,2.6,layout);
    assert.ok(walkable(p.x,p.z,layout));assert.ok(Math.hypot(p.x,p.z)>.4);
    assert.equal(walkable(0,0,layout),false);layout.objects.length=0;
    assert.ok(walkable(0,0,layout));
  }
});
test('rotated rectangles, discs, room walls and the doorway reject actual overlaps',()=>{
  const a=obj('wide',0,0,Math.PI/4);
  assert.equal(overlaps(a,obj('pot',1.22,1.22)),false);
  assert.equal(overlaps(a,obj('pot',1.22,-1.22)),true);
  assert.equal(overlaps(a,obj('bench',0,0,1.7)),true);
  assert.equal(overlaps(a,obj('bench',1,1,Math.PI/4)),false);
  assert.ok(problem(obj('wide',4,0),[]));assert.equal(problem(obj('wide',4,0,Math.PI/2),[]),'');
  assert.match(problem(obj('pot',0,4),[]),/门口/);
});
test('tank boundaries include wood corners and scaled footprints, copy is independent',()=>{
  const tank={...obj('round'),bed:'sand',items:[]},wood=obj('wood',.33,0);
  assert.ok(problem(wood,[],tank));wood.yaw=Math.PI/2;
  assert.equal(problem(wood,[],tank),'');
  assert.ok(problem(obj('rock',.58,0),[],tank));
  assert.equal(problem({...obj('rock',.58,0),scale:.4},[],tank),'');
  tank.items.push(wood);
  const copy=freePlace([tank],null,tank);
  assert.notEqual(copy.id,tank.id);assert.equal(problem(copy,[tank]),'');
  copy.items[0].z=1;assert.equal(wood.z,0);
});
test('relocate a blocked or enclosed player, reject a barricaded entrance',()=>{
  const p=spawn(),layout={objects:[obj('cube',p.x,p.z)]};
  assert.ok(walkable(0,safePosition(p,layout).z,layout));
  const walls=[obj('wide',0,-1.6),obj('wide',0,1.6),obj('cube',-1.28,0),obj('cube',1.28,0)];
  assert.ok(walkable(0,0,{objects:walls}));
  assert.ok(safePosition({...p,z:0},{objects:walls}).z>3.6);
  assert.ok(openEntrance(layout));
  assert.equal(openEntrance({objects:[obj('wide',0,2.53),obj('cube',1.96,4.14),obj('cube',-1.96,4.14)]}),false);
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
