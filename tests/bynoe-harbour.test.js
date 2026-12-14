import test from 'node:test';
import assert from 'node:assert/strict';
import {getMapContext,getMapDefinition} from '../map-registry.js';
import {mapUnlocked} from '../shop-progression.js';
import {WORLD_LOCATIONS} from '../world-map-data.js';
import {riverBank,riverCenter,BYNOE_HARBOUR} from '../maps/bynoe-harbour.js';
import {elevation} from '../rendering/bynoe/config.js';
import {readFile} from 'node:fs/promises';
import {Scene,Color,Fog} from '../vendor/three.module.js';

const id='bynoe-harbour',context=getMapContext(id);
test('Bynoe is immediately free and follows the entire original lake encounter distribution',()=>{
 const loc=WORLD_LOCATIONS.find(m=>m.id===id);
 assert.equal(loc.name,context.name);
 assert.deepEqual([loc.latitude,loc.longitude],[-12.6821,130.5582]);
 assert.deepEqual([Math.round(loc.x*1672),Math.round(loc.y*941)],[1407,611]);
 assert.equal(mapUnlocked(undefined,id),true);
 assert.equal(loc.entryFee,0);assert.equal(context.entryFee,0);
 assert.equal(context.encounters,getMapContext('summer-pond').encounters);
 assert.equal(context.fishPool,getMapContext('summer-pond').fishPool);
 assert.equal(new Set(WORLD_LOCATIONS.map(l=>l.markerId)).size,WORLD_LOCATIONS.length);
});
test('Bynoe banks meet water level, remain navigable and allow the initial 23 m cast',()=>{
 const {minZ,maxZ}=BYNOE_HARBOUR.water;
 for(let z=minZ+.125;z<maxZ;z+=.125){
  assert.equal(context.isWater(riverCenter(z),z),true);
  for(const side of [-1,1]){
   const x=riverBank(z,side);
   assert.equal(elevation(x,z),0);
   assert.equal(context.isWater(x,z),false);
   assert.ok(context.isWater(x-side*.1,z)&&elevation(x-side*.1,z)<0);
   assert.ok(!context.isWater(x+side*.1,z)&&elevation(x+side*.1,z)>0);
  }
 }
 for(const z of [minZ,maxZ])assert.equal(context.isWater(riverCenter(z),z),false);
 const {position:[x,,z],yaw}=context.spawn;
 assert.equal(context.isWater(x,z),false);
 for(let d=4;d<=23;d+=.125)assert.ok(context.isWater(x-Math.sin(yaw)*d,z-Math.cos(yaw)*d,.98),String(d));
});
test('Bynoe classic scene restores its parent without releasing unrelated objects',async()=>{
 const parent=new Scene(),sibling=new Scene();parent.add(sibling);
 const sky=parent.background=new Color('blue'),fog=parent.fog=new Fog('white',1,20);
 const mod=await getMapDefinition(id).load(),scene=mod.createMap(parent);
 assert.equal(parent.children.length,2);
 const info=scene.getDiagnostics();
 assert.equal(info.decorationColliders,0);
 assert.equal(info.chairs.length,1);
 for(const [x,,z] of [info.chairs[0].position,info.tackleBox])assert.ok(!context.isWater(x,z));
 const root=parent.getObjectByName('map-bynoe-harbour');
 let triangles=0,batches=0;
 root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry;
  assert.ok(g.attributes.position.array.every(Number.isFinite),o.name);
  triangles+=(g.index?.count??g.attributes.position.count)*(o.count??1)/3;
  if(o.isInstancedMesh){
   batches++;
   assert.ok(o.instanceMatrix.array.every(Number.isFinite),o.name);
  }
 });
 assert.ok(batches>0&&batches<=12);
 assert.ok(triangles<140000,`classic geometry budget exceeded: ${triangles}`);
 const water=root.getObjectByName('bynoe-tide');
 scene.update(3.5);
 assert.equal(water.material.uniforms.time.value,3.5);
 assert.ok(water.material.uniforms.reflection.value.image.width<=512);
 scene.dispose();scene.dispose();
 assert.equal(scene.getDiagnostics().disposed,true);
 assert.equal(parent.background,sky);assert.equal(parent.fog,fog);assert.deepEqual(parent.children,[sibling]);
});
test('Bynoe uses existing compressed local models and all four PBR channels',async()=>{
 const root=new URL('../',import.meta.url);
 const manifest=JSON.parse(await readFile(new URL('map-assets/bynoe-harbour/manifest.json',root),'utf8'));
 const {brown_mud_02:materials}=manifest.textures;
 for(const name of ['map','normalMap','roughnessMap','aoMap']){
  const {file,bytes}=materials[name];assert.ok(file.endsWith('.ktx2'));
  assert.equal((await readFile(new URL(file,root))).length,bytes);
 }
 assert.equal(manifest.models.length,6);
 for(const m of manifest.models)for(const {file} of m.lods){
  assert.match(file,/^map-assets\/(summer-pond|sac-actun)\/models\/.+\.gl(tf|b)$/);
  assert.ok((await readFile(new URL(file,root))).length>0);
 }
});
