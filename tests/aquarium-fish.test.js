import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaveSlots} from '../save-slots.js';
import {createPlayerStorage} from '../player-storage.js';
import {estateFrom,layoutFrom} from '../aquarium-layout.js';
import {residents,stocked} from '../aquarium-stock.js';
import {habitat,swimmer} from '../aquarium-swim.js';
import {readFileSync} from 'node:fs';

function session(name='罗非鱼'){
  const disk=new Map();
  const storage={
    getItem:key=>disk.get(key)??null,
    setItem(key,value){if(this.fail)throw Error('full');disk.set(key,value);},
    removeItem:key=>disk.delete(key)
  };
  const slots=createSaveSlots({storage}),store=createPlayerStorage({storage:slots.storage});
  const estate=estateFrom(),tank=estate.plots[0].objects[0];
  const {item}=store.run('giveFish',[name]);
  tank.resident={id:item.id,name};
  return {storage,slots,store,estate,tank,item,room:slots.aquarium};
}

test('resident is an exclusive physical item across reload, ordinary play and slot changes',()=>{
  const {storage,slots,store,estate,item,room}=session();
  assert.deepEqual(room.stock(),[{...item,box:0}]);
  const before=slots.snapshot().revision;
  assert.ok(room.save(estate).ok);
  assert.equal(slots.snapshot().revision,before+1);
  assert.deepEqual(store.model.boxes[0].items,[]);
  assert.equal(store.run('sell',[item.id,0]).ok,false);
  assert.notEqual(store.run('addFish',[item.name]).item.id,item.id);
  const loaded=createSaveSlots({storage}),bag=createPlayerStorage({storage:loaded.storage});
  const restored=estateFrom(loaded.aquarium.read());
  assert.deepEqual(stocked(restored),[{name:item.name,id:item.id}]);
  assert.notEqual(bag.run('giveFish',[item.name]).item.id,item.id);
  assert.deepEqual(bag.model.aquariumFish,[{...item,box:0}]);
  assert.ok(loaded.create().ok);
  const second=createSaveSlots({storage});
  assert.deepEqual(second.aquarium.stock(),[]);
  assert.equal(second.aquarium.save(restored).ok,false);
  assert.ok(second.select('1').ok);
  restored.plots[0].objects=[];
  const back=createSaveSlots({storage});
  assert.ok(back.aquarium.save(restored).ok);
  const saved=back.snapshot().slots[0].data.inventory.storage;
  assert.equal(saved.aquariumFish,undefined);
  assert.equal(saved.boxes[0].items.length,2);
  assert.equal(saved.boxes[0].items.find(i=>i.id===item.id).x,2);
});

test('duplicate, substituted species, bag items and failed or dirty saves cannot move stock',()=>{
  const {storage,slots,store,estate,tank,room}=session();
  const before=slots.snapshot(),copy=structuredClone(tank);
  estate.plots[0].objects.push({...copy,id:10});
  assert.equal(room.save(estate).ok,false);
  estate.plots[0].objects.pop();
  tank.resident.name='豹纹翼甲鲶';
  assert.equal(room.save(estate).ok,false);
  tank.resident=copy.resident;
  storage.fail=true;
  assert.equal(room.save(estate).ok,false);
  assert.deepEqual(slots.snapshot(),before);
  assert.equal(store.model.boxes[0].items.length,1);
  const caught=store.run('addFish',['罗非鱼'],{retainOnFailure:true});
  assert.equal(caught.saved,false);
  storage.fail=false;
  assert.equal(room.save(estate).ok,false);
  assert.ok(store.flush());
  const original=tank.resident;
  tank.resident={id:caught.item.id,name:caught.item.name};
  assert.equal(room.save(estate).ok,false);
  tank.resident=original;
  assert.ok(room.save(estate).ok);
  const saved=slots.snapshot();
  storage.fail=true;
  delete tank.resident;
  assert.equal(room.save(estate).ok,false);
  assert.deepEqual(slots.snapshot(),saved);
  assert.deepEqual(store.model.boxes[0].items,[]);
});

test('full warehouse blocks removal or tank deletion until a contiguous space is available',()=>{
  const {slots,store,estate,tank,room,item}=session('豹纹翼甲鲶');
  assert.ok(room.save(estate).ok);
  const ids=Array.from({length:50},()=>store.run('giveFish',['罗非鱼']).item.id);
  const full=slots.snapshot();
  delete tank.resident;
  assert.equal(room.save(estate).ok,false);
  estate.plots[0].objects=[];
  assert.equal(room.save(estate).ok,false);
  assert.deepEqual(slots.snapshot(),full);
  assert.ok(store.run('sell',[ids[0],0]).ok);
  assert.equal(room.save(estate).ok,false);
  assert.ok(store.run('sell',[ids[5],0]).ok);
  assert.ok(room.save(estate).ok);
  assert.deepEqual(store.model.boxes[0].items.at(-1),item);
});

test('pleco aligns its mouth over a measured rock or wood crest and rests there',()=>{
  for(const type of ['rock','wood']){
    const tank=layoutFrom().objects[0];
    tank.type='cube';tank.resident={id:'1',name:'豹纹翼甲鲶'};
    tank.items=[{type,id:1,x:0,z:0,yaw:0,scale:.75}];
    const tip={x:.04,y:.405,z:-.025};
    const pool=habitat(tank,new Map([[1,tip]])),fish=swimmer(pool,1337);
    let frames=0;
    for(let i=0;i<2000;i++){
      const q=fish.step(.04);
      if(q.state!=='rest'||Math.abs(q.y-pool.belly-tip.y)>.001)continue;
      const mouthX=q.x-.45*pool.L*Math.cos(q.yaw),mouthZ=q.z+.45*pool.L*Math.sin(q.yaw);
      if(Math.hypot(mouthX-tip.x,mouthZ-tip.z)<.01)frames++;
    }
    assert.ok(frames>50,type);
  }
});

for(const [name,spec] of Object.entries(residents)){
  test(name+' ships a metre-scale Blender rig with textured skin, eyes and translucent fins',()=>{
    const bytes=readFileSync(new URL('../aquarium-models/'+spec.image+'.glb',import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    assert.match(gltf.asset.generator,/Blender/);
    assert.ok(gltf.images.length>=5&&gltf.images.every(i=>i.bufferView!=null));
    assert.equal(gltf.meshes.length,4);
    const surface=part=>gltf.materials.find(m=>m.name===spec.image+' '+part);
    const skin=surface('Skin'),eye=surface('Eye').pbrMetallicRoughness;
    assert.ok(skin.normalTexture&&skin.pbrMetallicRoughness.metallicRoughnessTexture);
    assert.ok(eye.baseColorTexture&&eye.roughnessFactor<.25);
    assert.notEqual(eye.baseColorTexture.index,skin.pbrMetallicRoughness.baseColorTexture.index);
    const cornea=gltf.meshes.find(m=>m.name===spec.image+' Eye');
    const iris=gltf.accessors[cornea.primitives[0].attributes.POSITION];
    const diameter=(iris.max[0]-iris.min[0])/spec.length;
    assert.ok(Math.abs(diameter-(spec.bottom?40/1445:74/1477))<.0001);
    assert.equal(surface('Fins').alphaMode,'BLEND');
    assert.ok(surface('Fins').pbrMetallicRoughness.baseColorTexture);
    const joints=gltf.skins[0].joints.map(i=>gltf.nodes[i].name);
    for(const bone of ['Head','Jaw','Back','Peduncle','Caudal','Dorsal','PectoralL','PectoralR','VentralL','VentralR']){
      assert.ok(joints.includes(bone));
    }
    const bounds=gltf.meshes.map(mesh=>{
      const {attributes}=mesh.primitives[0];
      assert.ok(attributes.JOINTS_0!=null&&attributes.WEIGHTS_0!=null);
      return gltf.accessors[attributes.POSITION];
    });
    const length=Math.max(...bounds.map(a=>a.max[0]))-Math.min(...bounds.map(a=>a.min[0]));
    assert.ok(Math.abs(length-spec.length)<.006);
  });
  test(name+' stays inside the swept volume and performs species-specific swimming bouts',()=>{
    const tank=layoutFrom().objects[0];
    tank.resident={name,id:'1'};
    assert.ok(habitat({...tank,fill:5}).error);
    assert.ok(habitat({...tank,type:'nano',items:[]}).error);
    const pool=habitat(tank),sim=swimmer(pool,1337),states=new Set();
    let fold=0,maxHeight=0;
    for(let i=0;i<2500;i++){
      const q=sim.step(.04);
      states.add(q.state);fold=Math.max(fold,q.fold);maxHeight=Math.max(maxHeight,q.y);
      assert.ok(pool.inside(q.x,q.z)&&Number.isFinite(q.yaw+q.pitch+q.stroke+q.tail));
      assert.ok(q.y<=pool.ceiling+1e-6);
      assert.ok(q.y>=pool.floor(q.x,q.z).y+pool.belly-1e-6);
    }
    assert.deepEqual(states,new Set(['rest','turn','glide',spec.bottom?'surface':'sprint']));
    if(spec.bottom){
      assert.ok(maxHeight>pool.water-.51*pool.L);
      assert.ok(Math.abs(pool.start.y-.075-pool.belly)<1e-5);
    }else assert.ok(fold>.7);
    const round=habitat({...tank,type:'round',items:[]}),loop=swimmer(round);
    for(let i=0;i<1200;i++){
      const p=loop.step(.08);
      assert.ok(round.inside(p.x,p.z));
    }
  });
}
