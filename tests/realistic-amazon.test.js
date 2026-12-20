import test from 'node:test';
import assert from 'node:assert/strict';
import {MAP,elevation,riverBank,inPlatform,crossSections,PROFILES} from '../rendering/amazon/config.js';
import {AMAZON_CONFLUENCE,isAmazonWater} from '../maps/amazon-confluence.js';
import {AMAZON_FLOODED_FOREST} from '../maps/amazon-flooded-forest.js';
import {assetPlan} from '../rendering/map-loading.js';
import {FILES} from '../rendering/asset-catalog.js';
import * as T from '../vendor/three.module.js';
import {ResourceScope} from '../rendering/resources.js';
import {placements,vegetation} from '../rendering/amazon/vegetation.js';
import {riverProps} from '../rendering/amazon/river-terrain.js';
import {getMapDefinition} from '../map-registry.js';
test('Amazon visual uses original map context, bank at water level, dry and wet signs agree',()=>{assert.equal(MAP,AMAZON_CONFLUENCE);for(let z=MAP.water.minZ+.1;z<MAP.water.basin.maxZ;z+=.7)for(const side of [-1,1]){const edge=riverBank(z,side,MAP.water);assert.equal(elevation(edge,z),MAP.water.level);for(const d of [-.001,.001]){const x=edge+side*d;assert.equal(elevation(x,z)<MAP.water.level,d<0);if(!inPlatform(x,z))assert.equal(isAmazonWater(x,z),d<0);}}});
test('Amazon grounded placements are deterministic without consuming gameplay randomness',()=>{const random=Math.random;Math.random=()=>{throw Error('gameplay RNG used')};try{const items=placements();assert.deepEqual(items,placements());assert.ok(items.length>300);for(const i of items){assert.equal(inPlatform(i.x,i.z,1),false);assert.equal(isAmazonWater(i.x,i.z),false);assert.ok(i.y>=0);}}finally{Math.random=random;}});
test('Amazon pair use distinct realistic adapters with classic low fallbacks',async()=>{
 for(const id of ['amazon-confluence','amazon-flooded-forest','sac-actun','summer-pond'])
   assert.equal(typeof getMapDefinition(id).loadRealistic,'function');
 const a=getMapDefinition('amazon-confluence'),b=getMapDefinition('amazon-flooded-forest');
 assert.equal(await a.load(),await b.loadLow());
 assert.notEqual(await a.loadRealistic(),await b.loadRealistic());
});

for(const map of [MAP,AMAZON_FLOODED_FOREST]){
 test(map.id+' has shaded crowns and connected palm and vine batches on both tiers',async()=>{
   const counts=[],matrices=new Map();
   for(const tier of ['medium','high']){
     const scope=new ResourceScope(),epiphytes=[],files=assetPlan(map.id,tier),watched=new Map();
     const context={scope,profile:PROFILES[tier],time:{value:0},assets:{
       async texture(path){
         assert.ok(files.includes(path));
         return scope.own(new T.Texture());
       },
       async model(){return {scene:new T.Group()};}
     }};
     try{
       await riverProps(context,map,epiphytes);
       const {root,diagnostics}=await vegetation(context,map,epiphytes);
       assert.equal(diagnostics.collisionObjects,0);
       assert.equal(Boolean(root.getObjectByName('epiphyte')),map===AMAZON_FLOODED_FOREST);
       assert.equal(epiphytes.length>0,map===AMAZON_FLOODED_FOREST);
       const levels=new Set();
       let triangles=0;
       for(const m of root.children){
         if(!/^(river-(crown|tips|vines|thicket|rosettes)|palm-fronds|epiphyte)/.test(m.name))continue;
         assert.ok(m.isInstancedMesh&&m.material.isMeshStandardMaterial&&m.userData.leaf);
         assert.ok(m.customDepthMaterial?.isMeshDepthMaterial);
         assert.equal(m.geometry.attributes.tip.count,m.geometry.attributes.normal.count);
         for(const resource of [m.geometry,m.material,m.customDepthMaterial,m.material.normalMap,m.material.aoMap]){
           if(!resource||watched.has(resource))continue;
           watched.set(resource,0);
           resource.addEventListener('dispose',()=>watched.set(resource,watched.get(resource)+1));
         }
         if(m.name.startsWith('river-crown-')){
           const lod=Number(m.name.split('-')[3]);
           levels.add(lod);
           assert.ok(m.material.normalMap&&m.material.aoMap&&m.material.roughnessMap);
           assert.equal(m.customDepthMaterial.map,m.material.map);
           assert.equal(Boolean(root.getObjectByName(m.name.replace('crown','tips'))),lod===0);
           assert.deepEqual(m.instanceMatrix.array,root.getObjectByName(m.name.replace('crown','trunk')).instanceMatrix.array);
         }
         if(m.name.startsWith('palm-fronds')){
           assert.equal(m.material.map,null);
           assert.deepEqual(m.instanceMatrix.array,root.getObjectByName(m.name.replace('fronds','stems')).instanceMatrix.array);
         }
         if(tier==='medium')matrices.set(m.name,m.instanceMatrix.array.slice());
         else assert.deepEqual(m.instanceMatrix.array,matrices.get(m.name));
         triangles+=m.geometry.index.count*m.count/3;
       }
       assert.equal(levels.size,3);
       assert.ok(root.getObjectByName('palm-fronds-0')&&root.children.some(m=>m.name.startsWith('river-vines-')));
       counts.push(triangles);
     }finally{scope.dispose();scope.dispose();}
     for(const n of watched.values())assert.equal(n,1);
   }
   assert.ok(counts[0]<counts[1]);
 });
 test(map.id+' water depths and bed agree through both bends and both ends',()=>{
   const w=map.water;
   let previous;
   const points=[];
   crossSections(map,false,(x,y,z,i,j,n)=>{
     if(j===0)assert.equal(x,riverBank(z,-1,w));
     if(j===n-1)assert.equal(x,riverBank(z,1,w));
     if(j>0)assert.ok(x>previous);
     if(!j||j===n-1||z===w.minZ||z===w.basin.maxZ)assert.equal(y,0);
     else assert.ok(y<0);
     previous=x;points.push([x,y,z]);
   });
   const bed=[];
   crossSections(map,true,(x,y,z)=>{
     if(y<=0&&z<=w.basin.maxZ&&x>=riverBank(z,-1,w)&&x<=riverBank(z,1,w))
       bed.push([x,y,z]);
     if(map===MAP&&inPlatform(x,z))assert.ok(y<.3);
   });
   assert.deepEqual(points,bed);
   for(const p of placements(map)){
     assert.ok(!inPlatform(p.x,p.z,1,map));
     assert.equal(getMapDefinition(map.id).isWater(p.x,p.z,1,w),false);
     assert.equal(p.y,elevation(p.x,p.z,map));
   }
 });
 test(map.id+' loads exactly its own tier of tackle and stays under cold-load limit',()=>{
   for(const tier of ['medium','high']){
     const paths=assetPlan(map.id,tier),high=tier==='high';
     assert.deepEqual(paths.filter(p=>p.includes('tackle-')),['map-assets/summer-pond/tackle-'+tier+'.glb']);
     for(const suffix of ['','-normal','-tissue'])
       assert.ok(paths.includes('map-assets/amazon-confluence/crowns'+suffix+'.ktx2'));
     assert.ok(!paths.includes('map-assets/amazon-confluence/canopy.ktx2'));
     assert.equal(paths.includes('map-assets/amazon-confluence/timber.ktx2'),map===MAP);
     assert.ok(paths.every(p=>!p.includes('island_tree_01')));
     assert.ok(paths.reduce((sum,p)=>sum+FILES[p][0],0)<=(high?40:24)*1048576);
     assert.deepEqual(PROFILES[tier].reflection,high?[960,540]:[640,360]);
     assert.equal(PROFILES[tier].reflectionInterval,high?.12:.16);
   }
 });
}
