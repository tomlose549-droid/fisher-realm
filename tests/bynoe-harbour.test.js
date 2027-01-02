import test from 'node:test';
import assert from 'node:assert/strict';
import {getMapContext,getMapDefinition} from '../map-registry.js';
import {mapUnlocked} from '../shop-progression.js';
import {WORLD_LOCATIONS} from '../world-map-data.js';
import {riverBank,riverCenter,BYNOE_HARBOUR} from '../maps/bynoe-harbour.js';
import {ResourceScope} from '../rendering/resources.js';
import {assetPlan} from '../rendering/map-loading.js';
import {FILES} from '../rendering/asset-catalog.js';
import {stands,specimen} from '../rendering/bynoe/mangroves.js';
import {createWater,habitat} from '../rendering/bynoe/water.js';
import {classicElevation,elevation,PROFILES} from '../rendering/bynoe/config.js';
import {readFile} from 'node:fs/promises';
import {Scene,Color,Fog,Matrix4,Vector3} from '../vendor/three.module.js';

const id='bynoe-harbour',context=getMapContext(id);
test('Bynoe is immediately free and has a separate eight-species pool',()=>{
 const loc=WORLD_LOCATIONS.find(m=>m.id===id);
 assert.equal(loc.name,context.name);
 assert.deepEqual([loc.latitude,loc.longitude],[-12.6821,130.5582]);
 assert.deepEqual([Math.round(loc.x*1672),Math.round(loc.y*941)],[1407,611]);
 assert.equal(mapUnlocked(undefined,id),true);
 assert.equal(loc.entryFee,0);assert.equal(context.entryFee,0);
 assert.notEqual(context.encounters,getMapContext('summer-pond').encounters);
 assert.deepEqual(context.fishPool.map(f=>f.name),['黑棘鲷','红树林笛鲷','王马鲅','金目鲈',
   '银大眼鲳','斑带射水鱼','斑点金钱鱼','绿斑河豚']);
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
test('Bynoe widens by 25% only on medium and high, keeping the station bank fixed',()=>{
 let quality='low';
 const map=getMapContext(id,()=>quality),{isWater,spawn:{position:[px,,pz],yaw}}=map;
 const {classicWater:low}=BYNOE_HARBOUR;
 for(let z=low.minZ+.125;z<low.maxZ;z+=.125){
  const left=low.riverBank(z,-1),right=low.riverBank(z,1),extra=(left+riverBank(z,-1))/2;
  assert.equal(riverBank(z,1),right);
  assert.ok(Math.abs(right-riverBank(z,-1)-(right-left)*1.25)<1e-9);
  assert.equal(classicElevation(left,z),0);
  assert.equal(classicElevation(right,z),0);
  for(quality of ['medium','high','low']){
   assert.equal(isWater(extra,z,.98),quality!=='low');
   assert.equal(isWater(right,z),false);
   assert.ok(isWater(right-.1,z));
  }
  assert.ok(isWater(left+.1,z));
 }
 assert.equal(isWater(px,pz),false);
 assert.ok(isWater(px-Math.sin(yaw)*23,pz-Math.cos(yaw)*23,.98));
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
 const p=water.geometry.attributes.position;
 for(let i=0;i<p.count;i++){
  const side=i%2?1:-1;
  assert.ok(Math.abs(p.getX(i)-BYNOE_HARBOUR.classicWater.riverBank(p.getZ(i),side)-side*.12)<1e-4);
 }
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

test('Bynoe uses opaque branches, folded sprays and near leaves within the selected asset budget',()=>{
 assert.deepEqual(assetPlan(id,'low'),[]);
 for(const tier of ['medium','high']){
   const profile=PROFILES[tier],plan=assetPlan(id,tier);
   for(const key of ['crowns','crowns-normal','crowns-tissue'])assert.ok(plan.includes('map-assets/bynoe-harbour/'+key+'.ktx2'));
   assert.ok(plan.includes('map-assets/summer-pond/tackle-'+tier+'.glb'));
   assert.ok(!plan.some(path=>path.includes('island_tree_01')));
   assert.ok(plan.reduce((n,file)=>n+FILES[file][0],0)<(profile.high?24:18)*1048576);
   const sites=stands(profile),scope=new ResourceScope();
   assert.deepEqual(stands(profile),sites);
   for(const t of sites){
     assert.ok(elevation(t.x,t.z)>0);
     const d=Math.hypot(t.x-9.35,t.z-25);
     assert.equal(t.lod,d<profile.near?0:d<55?1:2);
   }
   let last=Infinity;
   for(const lod of [0,1,2]){
     assert.ok(sites.some(t=>t.lod===lod));
     const [wood,sprays,solid]=specimen(scope,lod,profile.high,false,lod);
     assert.equal(Boolean(solid),lod===0);
     assert.ok(sprays.index.count<last);last=sprays.index.count;
     for(const g of [wood,sprays,solid].filter(Boolean)){
       for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
       if(g!==wood){
         const n=g.attributes.normal,v=new Vector3();
         for(let i=0;i<n.count;i++)assert.ok(Math.abs(v.fromBufferAttribute(n,i).length()-1)<1e-5);
       }
     }
   }
   scope.dispose();
 }
});

test('mangrove shrubs carry real leaves only at the shoreline LOD',()=>{
 const scope=new ResourceScope();
 try{
   for(const high of [true,false]){
     const [wood,sprays,leaves]=specimen(scope,0,high,true,0);
     assert.ok(wood.index.count>0&&leaves.index.count>0);
     for(const g of [leaves,sprays]){
       const {tip,position}=g.attributes;
       assert.equal(tip.count,position.count);
       assert.ok(tip.array.includes(0)&&tip.array.includes(1));
     }
     for(const lod of [1,2])assert.equal(specimen(scope,lod,high,true,0)[2],null);
   }
 }finally{scope.dispose();}
});

test('Bynoe tidal optics follow the playable mud banks and the shoal stays below the surface',()=>{
 for(const profile of [PROFILES.medium,PROFILES.high]){
   const scope=new ResourceScope(),root=new Scene(),time={value:0};
   const water=scope.own(createWater(scope,profile));
   const {position:p,bed}=water.mesh.geometry.attributes;
   for(let i=0;i<p.count;i+=17){
     for(const [k,s] of [[i,-1],[i+16,1]]){
       assert.ok(Math.abs(p.getX(k)-riverBank(p.getZ(k),s))<1e-4);
       assert.ok(bed.getX(k)<1e-4);
     }
     assert.ok(bed.getX(i+8)>0);
   }
   const swim=habitat(root,scope,profile.high,time);
   const fish=root.getObjectByName('ambient-shoal'),m=new Matrix4(),v=new Vector3();
   assert.equal(fish.count,profile.high?12:6);
   assert.equal(fish.layers.mask,2);
   for(let t=0;t<34;t+=.25){
     swim(t);
     for(let i=0;i<fish.count;i++){
       fish.getMatrixAt(i,m);v.setFromMatrixPosition(m);
       assert.ok(v.y<-.06&&v.y>elevation(v.x,v.z)+.05);
     }
   }
   scope.dispose();scope.dispose();
 }
});
