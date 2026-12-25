import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../vendor/three.module.js';
import {createFishingProps} from '../fishing-props.js';
import {ResourceScope} from '../rendering/resources.js';
import {tackle} from '../rendering/lake-tackle.js';

// Use the actual tier's GLB part/material assignments. Chrome covers Draco decoding.
async function tackleAssets(quality){
  const bytes=await readFile(new URL('../map-assets/summer-pond/tackle-'+quality+'.glb',import.meta.url));
  const glb=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const scene=new T.Group();
  for(const node of glb.nodes){
    const index=glb.meshes[node.mesh].primitives[0].material;
    const part=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial());
    part.name=node.name;
    part.material.name=glb.materials[index].name;
    scene.add(part);
  }
  return {bind(){},bytes:()=>bytes,controller:new AbortController(),gltf:{setDRACOLoader(){}},load:()=>({scene})};
}

for(const quality of ['medium','high'])test(quality+' waiting rods share held tackle without hands and restore classic slots',async()=>{
  const scope=new ResourceScope(),camera=new T.PerspectiveCamera(),player=new T.Vector3(0,1.78,32);
  const props=createFishingProps(new T.Group(),{player,waterLevel:0,groundYaw:.45});
  const water={uniforms:{entry:{value:Array.from({length:4},()=>new T.Vector3())}}};
  const pose=await tackle({assets:await tackleAssets(quality),scope,camera,quality,water});
  const rods=props.ground.map((_,slot)=>({slot,session:{state:slot?'waiting':'bite',fishX:slot,fishZ:9}}));
  props.held.visible=false;
  props.updateGround(rods,1);
  const before=props.ground.map(p=>p.data.slice());
  pose(1,{props});
  props.updateGround(rods,1.4);
  for(const p of props.ground){
    assert.equal(p.classic.visible,false);
    for(const name of ['Grip_cork','Grip_braid','Grip_silver','Winding_alloy','Winding_brass','Winding_rubber']){
      const part=p.detail.getObjectByName(name),held=pose.rig.getObjectByName(name);
      assert.equal(part.geometry,held.geometry);
      assert.equal(part.material,held.material);
    }
    p.detail.traverse(o=>assert.ok(!/_(canvas|welt|leather|skin|thread|nail)$/.test(o.name)));
    const wire=p.detail.getObjectByProperty('isLine',true);
    const eye=wire.localToWorld(new T.Vector3().fromBufferAttribute(wire.geometry.attributes.position,7));
    assert.ok(eye.distanceTo(new T.Vector3().fromArray(p.data))<1e-5);
    assert.ok(p.marker.position.distanceTo(new T.Vector3().fromArray(p.data,72))<1e-5);
    assert.equal(wire.geometry,props.ground[0].detail.getObjectByProperty('isLine',true).geometry);
    assert.notEqual(wire.geometry,pose.rig.getObjectByProperty('isLine',true).geometry);
  }
  // The hoop rolls independently of the right hand, including on a long reach.
  camera.position.copy(player);
  camera.rotation.set(-.38,.45,0);
  const anchor=camera.localToWorld(new T.Vector3(.204,-.17,-.53));
  const net=props.net.getObjectByName('woven-landing-net');
  assert.ok(net&&props.detailedNet);
  assert.equal(net.getObjectByName('Grip_skin').geometry,pose.rig.getObjectByName('Grip_skin').geometry);
  const pocket=net.getObjectByName('net-wet-braid');
  assert.ok(pocket.layers.isEnabled(1)&&!pocket.material.wireframe);
  assert.ok(pocket.geometry.attributes.position.array.every(Number.isFinite));
  const target=new T.Vector3(-1.8,.06,28);
  props.updateNet.startedAt=2;
  for(const t of [2,2.17,2.35,2.61,2.7]){
    props.updateNet('net-scooping',target,.45,t);
    pose(t,{props});
    const grip=net.getObjectByName('net-grip').getWorldPosition(new T.Vector3());
    assert.ok(grip.distanceTo(anchor)<1e-6);
  }
  // The three slots share the view-owned post, shaft and wire buffers.
  const releases=new Map();
  props.ground[0].detail.traverse(o=>{
    if(!o.geometry?.attributes.position)return;
    releases.set(o.geometry,0);
    o.geometry.addEventListener('dispose',()=>releases.set(o.geometry,releases.get(o.geometry)+1));
  });
  let freed=0;pocket.geometry.addEventListener('dispose',()=>freed++);
  scope.dispose();scope.dispose();
  assert.equal(freed,1);
  assert.equal(props.detailedNet,false);
  assert.equal(net.parent,null);
  assert.ok(releases.size>20);
  for(const count of releases.values())assert.equal(count,1);
  props.updateGround(rods,1);
  props.ground.forEach((p,i)=>{
    assert.equal(p.classic.visible,true);
    assert.equal(p.rod.getObjectByName('waiting-tackle'),undefined);
    assert.deepEqual(p.data,before[i]);
  });
});
