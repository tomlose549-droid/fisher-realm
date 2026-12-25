import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Color,Fog,Texture} from '../vendor/three.module.js';
import {getMapContext,getMapDefinition} from '../map-registry.js';
import {mapUnlocked} from '../shop-progression.js';
import {ISLAND_LOCATION,BYNOE_LOCATION} from '../world-map-data.js';
import {height,X,Z,sample} from '../maps/indian-island.js';
import {assetPlan} from '../rendering/map-loading.js';
import {ResourceScope} from '../rendering/resources.js';
import {vegetation} from '../rendering/island/trees.js';
import {PROFILES} from '../rendering/island/config.js';
import {FILES} from '../rendering/asset-catalog.js';

const id='indian-island',island=getMapContext(id);
test('Indian Island is free and open, with its own equal-share sea fish pool',()=>{
 const lake=getMapContext('summer-pond');
 assert.equal(island.name,ISLAND_LOCATION.name);
 assert.equal(mapUnlocked(undefined,id),true);
 assert.equal(island.entryFee,0);
 assert.equal(ISLAND_LOCATION.entryFee,0);
 assert.notEqual(island.encounters,lake.encounters);
 assert.ok(island.fishPool.length>0);
 assert.ok(island.fishPool.every(f=>f.seaFish&&f.naturalMap===id));
 for(const row of island.encounters.ranges)assert.equal(row.percent,row.profile.seaFish&&row.profile.naturalMap===id?100/island.fishPool.length:0);
 assert.ok(ISLAND_LOCATION.latitude>BYNOE_LOCATION.latitude&&ISLAND_LOCATION.longitude<BYNOE_LOCATION.longitude);
 assert.ok(ISLAND_LOCATION.x<BYNOE_LOCATION.x&&ISLAND_LOCATION.y<BYNOE_LOCATION.y);
});

test('All tiers keep both former sandbars submerged and preserve the strand and distant island',()=>{
 const [x,,z]=island.spawn.position;
 assert.equal(island.isWater(x,z),false);
 for(let d=5;d<=23;d+=.25)assert.ok(island.isWater(x,z-d,.98));
 let tier='low';
 const {isWater}=getMapContext(id,()=>tier);
 for(tier of ['low','medium','high','low']){
   for(const [px,pz] of [[-14,9],[20,3]]){
     assert.ok(isWater(px,pz,.98),tier);
     assert.ok(height(px,pz)<-.4);
   }
   assert.ok(!isWater(-48,-72)&&!isWater(x,z)&&isWater(x,z-23,.98));
 }
 for(let j=1;j<Z.length;j+=3)for(let i=1;i<X.length;i+=3){
   for(const t of [.2,.8]){
     const px=X[i-1]*(1-t)+X[i]*t,pz=Z[j-1]*(1-t)+Z[j]*t;
     const edge=(sample(i-1,j)+sample(i,j-1))/2;
     const y=.4*edge+.6*(t<.5?sample(i-1,j-1):sample(i,j));
     assert.ok(Math.abs(height(px,pz)-y)<1e-5);
     assert.equal(island.isWater(px,pz),y<0);
   }
 }
});

test('Classic island has one reflecting water, bounded geometry and reversible scene ownership',async()=>{
 const parent=new Scene(),sibling=new Scene();parent.add(sibling);
 const fog=parent.fog=new Fog('blue',1,10),sky=parent.background=new Color('blue');
 const renderer={shadowMap:{autoUpdate:true,needsUpdate:false},toneMappingExposure:.94};
 const previous=structuredClone(renderer);
 const scene=(await getMapDefinition(id).load()).createMap(parent,undefined,renderer);
 assert.equal(renderer.shadowMap.autoUpdate,false);
 assert.equal(renderer.shadowMap.needsUpdate,true);
 let triangles=0,waters=0;
 parent.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry;
   assert.ok(g.attributes.position.array.every(Number.isFinite),o.name);
   triangles+=(g.index?.count??g.attributes.position.count)*(o.count??1)/3;
   if(o.userData.weatherWater)waters++;
 });
 assert.equal(waters,1);assert.ok(triangles<140000);
 const {bed}=parent.getObjectByName('island-tide').geometry.attributes;
 for(let j=0;j<Z.length;j++)for(let i=0;i<X.length;i++){
   assert.equal(bed.getX(j*X.length+i),-sample(i,j));
 }
 assert.equal(scene.getDiagnostics().decorationColliders,0);
 const meshes=['wood','canopy','understory','leaves','fans','grassPool'].map(key=>parent.getObjectByName('island-'+key));
 let freed=0;
 for(const mesh of meshes){
   assert.ok(mesh.isInstancedMesh&&mesh.count>0);
   assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
   assert.equal(mesh.material.map,null);
   assert.equal(mesh.material.alphaTest,0);
   mesh.addEventListener('dispose',()=>freed++);
 }
 const [wood,canopy,shrubs,,fans]=meshes;
 assert.equal(wood.geometry.parameters.radialSegments,6);
 assert.equal(canopy.geometry.type,'DodecahedronGeometry');
 assert.equal(canopy.material.flatShading,true);
 assert.equal(shrubs.geometry.type,'OctahedronGeometry');
 const depth=wood.customDepthMaterial;
 assert.ok(depth.isMeshDepthMaterial);
 assert.equal(depth.map,null);
 for(const mesh of meshes)if(mesh.castShadow)assert.equal(mesh.customDepthMaterial,depth);
 let depthDisposals=0;
 depth.addEventListener('dispose',()=>depthDisposals++);
 for(const sign of [-1,1]){
   const tips=new Map();
   for(let i=0;i<fans.count;i++){
     const x=fans.instanceMatrix.array[i*16+12];
     if(sign*x>0)tips.set(x,(tips.get(x)??0)+1);
   }
   assert.deepEqual([...tips.values()],[13,13,13]);
 }
 assert.equal(fans.count,78);
 scene.update(3);
 assert.equal(parent.getObjectByName('island-tide').material.uniforms.time.value,3);
 scene.dispose();scene.dispose();assert.equal(freed,meshes.length);
 assert.equal(depthDisposals,1);assert.deepEqual(renderer,previous);
 assert.deepEqual(parent.children,[sibling]);assert.equal(parent.fog,fog);assert.equal(parent.background,sky);
});

test('Island only requests compressed material and tackle files on realistic tiers',()=>{
 assert.deepEqual(assetPlan(id,'low'),[]);
 for(const tier of ['medium','high']){
   const paths=assetPlan(id,tier);
   assert.ok(paths.includes('map-assets/indian-island/manifest.json'));
   assert.ok(!paths.some(p=>p.endsWith('/boughs.ktx2')));
   for(const suffix of ['','-normal','-tissue'])
     assert.ok(paths.includes('map-assets/bynoe-harbour/crowns'+suffix+'.ktx2'));
   assert.ok(paths.includes('map-assets/summer-pond/tackle-'+tier+'.glb'));
   assert.ok(paths.reduce((bytes,p)=>bytes+FILES[p][0],0)<10*1024*1024);
 }
});

test('Both shores have rooted, full-height crowns and folded rosettes on both realistic tiers',async()=>{
 let previous=0;
 for(const profile of [PROFILES.medium,PROFILES.high]){
   const scope=new ResourceScope();
   const assets={async texture(){return scope.own(new Texture());}};
   const {root}=await vegetation({scope,assets,profile,time:{value:0}});
   const branches=root.getObjectByName('shore-branches');
   const blades=root.getObjectByName('shore-rosettes');
   const canopy=root.getObjectByName('sheoak-canopy');
   const tips=root.getObjectByName('sheoak-tips');
   const mangrove=root.getObjectByName('mangrove-leaflets');
   const stands=root.children.filter(o=>o.name==='coastal-crowns');
   assert.equal(stands.length,3);
   assert.ok(stands.every(o=>o.count&&o.isInstancedMesh&&o.material===canopy.material));
   assert.ok(stands[0].geometry.index.count>stands[1].geometry.index.count);
   assert.ok(stands[1].geometry.index.count>stands[2].geometry.index.count);
   assert.ok(canopy.material.normalMap?.isTexture);
   assert.ok(canopy.material.roughnessMap?.isTexture);
   assert.equal(canopy.material.roughnessMap,canopy.material.aoMap);
   for(const mesh of [canopy,tips,mangrove,...stands]){
     assert.ok(mesh.customDepthMaterial.isMeshDepthMaterial);
     assert.equal(mesh.customDepthMaterial.map,mesh.material.map);
     assert.equal(mesh.geometry.attributes.tip.count,mesh.geometry.attributes.position.count);
   }
   const meshes=new Set([branches,blades,canopy,tips,mangrove,...stands]);
   let faces=0,disposed=0;
   for(const mesh of meshes){
     const g=mesh.geometry;
     for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),mesh.name);
     faces+=g.index.count/3;
     g.addEventListener('dispose',()=>disposed++);
   }
   assert.ok(faces>previous);previous=faces;
   for(const side of [-1,1]){
     function has(mesh,inside){
       const p=mesh.geometry.attributes.position;
       for(let i=0;i<p.count;i++){
         const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
         if(x*side>0&&inside(x,y,z))return true;
       }
       return false;
     }
     assert.ok(has(branches,(x,y,z)=>y<height(x,z)));
     assert.ok(has(canopy,(_,y)=>y>6));
     assert.ok(has(blades,(_,y)=>y<2));
     assert.ok(has(blades,(_,y)=>y>2.7&&y<3.5));
     assert.ok(!has(canopy,(x,y,z)=>Math.abs(x)<.25*(25-z)&&y<4));
   }
   scope.dispose();scope.dispose();
   assert.equal(disposed,meshes.size);
 }
});
