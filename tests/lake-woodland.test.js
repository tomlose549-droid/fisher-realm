import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {PROFILES,elevation,isSummerPondWater} from '../rendering/config.js';
import {woodlandLayout,plantWoodland} from '../rendering/lake-woodland.js';
import {placements,inChairViewCorridor} from '../rendering/vegetation.js';
import {ResourceScope} from '../rendering/resources.js';
import {lakeLight} from '../rendering/lake-habitat.js';
import {FILES,PLANS} from '../rendering/asset-catalog.js';

test('rain makes foliage glossier and switching back restores its roughness',()=>{
 const scope=new ResourceScope(),root=new T.Group();
 const material=scope.own(new T.MeshStandardMaterial({roughness:.92}));
 const leaf=new T.Mesh(scope.own(new T.PlaneGeometry()),material);
 leaf.name='lake-leaves-test';root.add(leaf);
 const water={uniforms:{sunDirection:{value:new T.Vector3()},daylight:{value:0},sunTint:{value:new T.Color()}},resetReflection(){}};
 try{
   const setWeather=lakeLight(root,water,{warm:{value:0}},{value:0},scope);
   setWeather('rain');assert.equal(material.roughness,.42);
   setWeather('night');assert.equal(material.roughness,.92);
 }finally{scope.dispose();}
});

test('lake tree roots stay on land, clear of chairs, and are stable across quality changes',()=>{
 const trees=woodlandLayout();
 assert.deepEqual(trees,woodlandLayout());
 assert.equal(new Set(trees.map(t=>t.lod)).size,3);
 for(const t of trees){
   assert.ok(!isSummerPondWater(t.x,t.z));
   assert.equal(t.y,elevation(t.x,t.z));
   assert.ok(!inChairViewCorridor(t.x,t.z));
 }
});

test('both lake plans use the new texture set and 3D branches with lighter medium geometry',async()=>{
 const totals=[];
 for(const quality of ['medium','high']){
   const files=PLANS['summer-pond'][quality].map(i=>Object.keys(FILES)[i]);
   assert.ok(files.every(f=>!/(island_tree_01|anthurium_botany_01)/.test(f)));
   const scope=new ResourceScope(),root=new T.Group();
   const assets={async texture(file){
     assert.ok(files.includes(file));
     return scope.own(new T.Texture());
   }};
   let triangles=0;
   try{
     const stats=await plantWoodland(root,assets,scope,PROFILES[quality],{value:0},placements().filter(t=>t.hero));
     assert.ok(stats.trees>100);
     const tufts=root.children.filter(mesh=>mesh.name.startsWith('lake-leaves-tuft-'));
     assert.ok(tufts.length>1);
     for(const tuft of tufts){
       assert.equal(tuft.material.map,null);
       assert.ok(tuft.geometry.attributes.position.count>100);
       assert.ok(tuft.geometry.boundingBox===null);
       tuft.geometry.computeBoundingBox();
       assert.ok(tuft.geometry.boundingBox.min.y<0);
       assert.ok(tuft.geometry.boundingBox.max.y>.1);
     }
     for(const mesh of root.children){
       assert.ok(mesh.isInstancedMesh);
       const g=mesh.geometry;
       g.computeBoundingBox();
       assert.ok(g.boundingBox.max.z>g.boundingBox.min.z);
       if(mesh.name.startsWith('lake-bark')){
         assert.ok(g.boundingBox.min.y<0);
         const leaves=root.getObjectByName(mesh.name.replace('bark','leaves'));
         assert.deepEqual(leaves.instanceMatrix.array,mesh.instanceMatrix.array);
       }
       triangles+=g.index.count*mesh.count/3;
     }
     totals.push(triangles);
   }finally{scope.dispose();}
 }
 assert.ok(totals[0]<totals[1]);
});
