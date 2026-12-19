import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {CHAIRS,PROFILES,elevation,isSummerPondWater} from '../rendering/config.js';
import {meadowLayout,meadowSurface,coverAt} from '../rendering/lake-meadow.js';
import {woodlandLayout,plantWoodland} from '../rendering/lake-woodland.js';
import {placements,inChairViewCorridor,vegetationGroups} from '../rendering/vegetation.js';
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
   const distance=Math.hypot(t.x,t.z-32);
   assert.equal(t.lod,distance<15?0:distance<55?1:2);
   assert.ok(!isSummerPondWater(t.x,t.z));
   assert.equal(t.y,elevation(t.x,t.z));
   assert.ok(!inChairViewCorridor(t.x,t.z));
 }
});

test('grass follows dry land around the lake, with consistent open spaces across tiers',()=>{
 const sites=placements().filter(p=>p.hero);
 const high=meadowLayout(true,sites),medium=meadowLayout(false,sites);
 for(const chair of CHAIRS)assert.equal(coverAt(chair.x,chair.z),0);
 for(const group of ['short','long','fringe']){
   const coords=new Set(high[group].map(p=>[p.x,p.z].join()));
   assert.ok(medium[group].length<high[group].length);
   for(const p of medium[group])assert.ok(coords.has([p.x,p.z].join()));
   for(const p of high[group]){
     assert.equal(isSummerPondWater(p.x,p.z),false);
     assert.equal(p.y,elevation(p.x,p.z));
     assert.ok(CHAIRS.every(c=>Math.hypot(p.x-c.x,p.z-c.z)>.7));
     if(p.z<32&&p.z>26&&Math.abs(p.x)<.85)assert.ok(p.height<.33);
   }
 }
 for(const {short,fringe} of [medium,high]){
   const sectors=new Set(fringe.map(p=>Math.floor(Math.atan2(p.z+14,p.x)*8/Math.PI)));
   assert.equal(sectors.size,16);
   for(const dx of [-1,1])for(const dz of [-1,1])
     assert.ok(short.filter(p=>p.x*dx>0&&(p.z-32)*dz>0).length>80);
 }
});

test('near-bank rocks use the same variant across different LOD batch sizes',()=>{
 const variants=profile=>{
   const result=new Map();
   for(const group of vegetationGroups(profile).groups.values()){
     if(group.id!=='rock_moss_set_01')continue;
     group.items.forEach((p,i)=>{
       if(Math.hypot(p.x,p.z-32)<PROFILES.high.near)result.set([p.x,p.z].join(),p.variant??i);
     });
   }
   return result;
 };
 const high=variants(PROFILES.high);
 assert.ok(high.size>=4);
 assert.deepEqual(variants(PROFILES.medium),high);
});

test('ground maps are included in both lake plans and the contact field is released',async()=>{
 const scope=new ResourceScope(),mat=scope.own(new T.MeshStandardMaterial());
 const maps=[];
 const assets={async texture(file){
   maps.push(file);
   for(const quality of ['medium','high'])
     assert.ok(PLANS['summer-pond'][quality].includes(Object.keys(FILES).indexOf(file)));
   return scope.own(new T.Texture());
 }};
 let releases=0;
 try{
   await meadowSurface(mat,assets,scope,meadowLayout(false,[]));
   const shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
   mat.onBeforeCompile(shader);
   const field=shader.uniforms.groundField.value;
   field.addEventListener('dispose',()=>releases++);
   assert.equal(new Set(maps).size,3);
   assert.ok(field.image.data.some((v,i)=>i%2&&v>0));
 }finally{scope.dispose();scope.dispose();}
 assert.equal(releases,1);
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
     assert.equal(tufts.length,3);
     for(const tuft of tufts){
       assert.equal(tuft.material.map,null);
       const {position,uv}=tuft.geometry.attributes;
       // Each curved strip has two buried root vertices, intermediate
       // pairs and one tapered tip. Count blades independently of LOD.
       const roots=Array.from(uv.array).filter((v,i)=>i%2&&v===0).length;
       const tips=Array.from(uv.array).filter((v,i)=>i%2&&v===1).length;
       assert.ok(tips>=8);
       assert.equal(roots,2*tips);
       assert.ok(position.count>=5*tips);
       assert.ok(tuft.count>300);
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

test('the new PBR crown atlas belongs only to the two realistic lake plans',()=>{
 const names=Object.keys(FILES);
 for(const [map,plans] of Object.entries(PLANS)){
   for(const [tier,files] of Object.entries(plans)){
     const urls=files.map(i=>names[i]);
     const lake=map==='summer-pond'&&['high','medium'].includes(tier);
     for(const suffix of ['','-normal','-tissue'])
       assert.equal(urls.includes('map-assets/summer-pond/crowns'+suffix+'.ktx2'),lake);
     if(lake)assert.ok(!urls.includes('map-assets/summer-pond/boughs.ktx2'));
   }
 }
});

test('lit sprays on all species, individual leaves only nearby, shared resources released once',async()=>{
 for(const quality of ['medium','high']){
   const scope=new ResourceScope(),root=new T.Group(),watched=new Map(),levels=new Set();
   const assets={async texture(){return scope.own(new T.Texture());}};
   function watch(resource){
     if(watched.has(resource))return;
     watched.set(resource,0);
     resource.addEventListener('dispose',()=>watched.set(resource,watched.get(resource)+1));
   }
   try{
     await plantWoodland(root,assets,scope,PROFILES[quality],{value:0},[]);
     for(const mesh of root.children){
       const match=/^lake-leaves-(\d+)-\d+-(\d+)-/.exec(mesh.name);
       if(!match)continue;
       const [,kind,lod]=match;
       levels.add(kind+lod);
       const leaf=root.getObjectByName(mesh.name.replace('leaves','leaves-tip'));
       assert.equal(Boolean(leaf),lod==='0');
       if(leaf){
         assert.equal(leaf.material.map,null);
         assert.deepEqual(leaf.instanceMatrix.array,mesh.instanceMatrix.array);
         watch(leaf.customDepthMaterial);
       }
       const m=mesh.material;
       assert.ok(m.isMeshStandardMaterial&&m.normalMap&&m.roughnessMap&&m.map);
       assert.equal(m.aoMap,m.roughnessMap);
       assert.equal(mesh.customDepthMaterial.map,m.map);
       for(const r of [m,m.map,m.normalMap,m.aoMap,mesh.geometry,mesh.customDepthMaterial])watch(r);
       const {normal,tip}=mesh.geometry.attributes;
       assert.equal(normal.count,tip.count);
       const v=new T.Vector3();
       for(let i=0;i<normal.count;i++)
         assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-5);
       const vertices=lod==='2'?9:12;
       assert.equal(normal.count%vertices,0);
       assert.equal(mesh.geometry.index.count/3,(normal.count/vertices)*(lod==='2'?8:12));
     }
     assert.equal(levels.size,12);
   }finally{scope.dispose();scope.dispose();}
   for(const count of watched.values())assert.equal(count,1);
 }
});
