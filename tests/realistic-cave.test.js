import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {MAP,PROFILES,SKYLIGHT,BANYAN,cenoteShorePoint,isSacActunWater,bedHeight,ceilingHeight,wallPoint,aperture,isAperture,waterSurface} from '../rendering/cenote/config.js';
import {ResourceScope} from '../rendering/resources.js';import {createWater} from '../rendering/cenote/water.js';import {flowstoneGeometry,scanGroups} from '../rendering/cenote/geology.js';import {SAC_ACTUN} from '../maps/sac-actun.js';
test('cave renderer retains original frozen station, water and rock ledge decisions',()=>{assert.equal(MAP,SAC_ACTUN);assert.ok(Object.isFrozen(MAP.water));assert.equal(isSacActunWater(-25,22),false);for(let i=0;i<360;i++){const a=i/360*Math.PI*2,[x,,z]=cenoteShorePoint(a);assert.ok(Math.abs(bedHeight(x,z))<1e-8);const inner=cenoteShorePoint(a,.999);assert.ok(bedHeight(inner[0],inner[2])<0);}});
test('wall joins original shore and extends through the irregular solid ceiling',()=>{for(let i=0;i<360;i++){const a=i/360*Math.PI*2,p=wallPoint(a,0),q=cenoteShorePoint(a);assert.deepEqual(p,q);const t=wallPoint(a,1);assert.ok(t.every(Number.isFinite));assert.ok(t[1]>ceilingHeight(t[0],t[2]));const [x,z]=aperture(a);assert.ok(Math.abs(Math.hypot((x-6)/SKYLIGHT.radii[0],(z+20)/SKYLIGHT.radii[1])-(1+.08*Math.sin(a*3)+.045*Math.sin(a*7+.3)))<1e-8);}for(let j=0;j<=48;j++){const a=wallPoint(0,j/48),b=wallPoint(Math.PI*2,j/48);a.forEach((v,k)=>assert.ok(Math.abs(v-b[k])<1e-9,'rock seam must close'));}assert.equal(isAperture(6,-20),true);});
test('calcite meshes have a fluted, curved rounded profile rather than linear cones or cards',()=>{for(const detail of [0,1]){const scope=new ResourceScope(),g=flowstoneGeometry(scope,2,detail),p=g.attributes.position;assert.ok(g.index.count>500);assert.ok(p.count>100);let min=Infinity,max=-Infinity;for(let i=0;i<p.count;i++){assert.ok(Number.isFinite(p.getX(i)));min=Math.min(min,p.getY(i));max=Math.max(max,p.getY(i));}assert.equal(min,-1);assert.ok(Math.abs(max)<1e-9);const middle=[];for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)+.5)<.05)middle.push(Math.hypot(p.getX(i),p.getZ(i)));assert.ok(Math.max(...middle)-Math.min(...middle)>.005);scope.dispose();}});
test('the sole water mesh covers the original pool with finite upward triangles',()=>{const {p,idx}=waterSurface();assert.equal(p.length/3,1+192*15);for(let j=0;j<idx.length;j+=3){const [a,b,c]=idx.slice(j,j+3).map(i=>p.slice(i*3,i*3+3));assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])>0);}});
test('new local compressed scans retain hashes, all four PBR channels and declared licensing',async()=>{const m=JSON.parse(await readFile(new URL('../map-assets/sac-actun/manifest.json',import.meta.url)));assert.equal(new Set(m.models.map(v=>v.id)).size,m.models.length);for(const model of m.models){assert.equal(model.license,'CC0-1.0');for(const lod of model.lods){for(const r of [lod,...lod.resources]){const b=await readFile(new URL('../'+r.file,import.meta.url));assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256);}}}assert.deepEqual(Object.keys(m.textures.rock_06).sort(),['aoMap','map','normalMap','roughnessMap']);});


import {habitatBed,habitatLayout} from '../rendering/cenote/habitat.js';
import {organicBranch} from '../rendering/cenote/life.js';
test('restored cave habitat is deterministic without consuming fish RNG and retains the original tree anchor',()=>{const random=Math.random;try{Math.random=()=>{throw Error('gameplay RNG consumed');};const a=habitatLayout();assert.deepEqual(a,habitatLayout());assert.deepEqual(a.tree,MAP.landmarks.tree);assert.equal(a.roots.length,15);assert.equal(a.stones.length,56);assert.ok(a.grass.length>30);for(const r of a.roots){const tip=r.points.at(-1);assert.ok(Math.abs(tip[1]-habitatBed(tip[0],tip[2])-.12)<1e-8);}for(const g of a.grass){assert.ok(g.y+g.height<-.2);assert.ok(g.height>0);}}finally{Math.random=random;}});
test('visual root shoal joins the original bed away from the tree and never changes water predicates',()=>{assert.ok(habitatBed(4,-25)>0);assert.equal(isSacActunWater(4,-25),true);for(let i=0;i<360;i++){const [x,,z]=cenoteShorePoint(i/360*Math.PI*2);assert.ok(Math.abs(habitatBed(x,z))<1e-8);}for(const [x,z]of [[-23.8,22.5],[-14,4],[25,-40]])assert.equal(habitatBed(x,z),bedHeight(x,z));});
test('organic roots use finite closed radial profiles with smooth normals and fewer vertices in medium',()=>{const points=[[0,3,0],[1,1,.5],[4,-2,2]],radii=[.3,.2,.02],geos=[0,1].map(d=>organicBranch(points,radii,d));assert.ok(geos[0].attributes.position.count<geos[1].attributes.position.count);for(const g of geos){for(const key of ['position','normal','uv','uv1'])assert.ok(Array.from(g.attributes[key].array).every(Number.isFinite));const sides=g.attributes.position.count===41*15?14:10;for(let j=0;j<g.attributes.position.count;j+=sides+1){const a=Array.from(g.attributes.position.array.slice(j*3,j*3+3)),b=Array.from(g.attributes.position.array.slice((j+sides)*3,(j+sides)*3+3));a.forEach((v,k)=>assert.ok(Math.abs(v-b[k])<1e-6));}g.dispose();}});

import {createSkylight,LIGHT_SHAFTS} from '../rendering/cenote/skylight.js';
import {trunkFlare} from '../rendering/cenote/life.js';
test('banyan has a wider basal flare and more crown coverage, independent of fishing context',()=>{assert.equal(BANYAN.height,42);assert.equal(BANYAN.leafLayers,5);assert.ok(BANYAN.spread>1);assert.equal(trunkFlare(0),1.5);assert.equal(trunkFlare(7),1);assert.equal(trunkFlare(42),1);assert.ok(trunkFlare(3)>1);assert.equal(BANYAN.aerialRoots,12);});
test('opening sunbeams are bounded 3D volumes from inside the skylight, owned by the map scope',()=>{const scope=new ResourceScope(),mesh=createSkylight(scope);assert.equal(LIGHT_SHAFTS.length,3);for(const shaft of LIGHT_SHAFTS){assert.equal(isAperture(...shaft.top),true);assert.ok(isSacActunWater(shaft.bottom[0],shaft.bottom[2]));}assert.equal(mesh.geometry.type,'BufferGeometry');assert.equal(mesh.material.depthWrite,false);assert.equal(mesh.material.transparent,true);assert.ok(mesh.geometry.index.count<1000);mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox;assert.ok(b.min.y>=.19);assert.ok(b.max.y<25);let disposed=0;mesh.geometry.addEventListener('dispose',()=>disposed++);scope.dispose();scope.dispose();assert.equal(disposed,1);});

test('cave refraction depth follows the visible bed and releases both attachments once',()=>{
 for(const [tier,width,height] of [['medium',1152,648],['high',1536,864]]){
   const scope=new ResourceScope(),water=scope.own(createWater(scope,PROFILES[tier]));
   water.resize(1920,1080);
   const target=water.refraction,{position,bed}=water.mesh.geometry.attributes;
   assert.equal(target.width,width);assert.equal(target.height,height);
   assert.equal(water.uniforms.sceneColor.value,target.texture);
   assert.equal(water.uniforms.sceneDepth.value,target.depthTexture);
   assert.equal(bed.count,position.count);
   for(let i=0;i<bed.count;i++){
     const y=habitatBed(position.getX(i),position.getZ(i));
     assert.ok(Math.abs(bed.getX(i)-Math.max(0,MAP.water.level-y))<.0001);
   }
   let released=0,depth=0;
   target.addEventListener('dispose',()=>released++);
   target.depthTexture.addEventListener('dispose',()=>depth++);
   scope.dispose();scope.dispose();
   assert.equal(released,1);assert.equal(depth,1);
 }
});
test('both tiers share rock anchors, leave room around the station and use tier-specific LOD',()=>{
 const high=scanGroups(1).records,medium=scanGroups(0).records;
 assert.deepEqual(high.map(r=>r.p),medium.map(r=>r.p));
 assert.ok(medium.some((r,i)=>r.lod>high[i].lod));
 for(const {p:[x,y,z],s:[w]} of high){
   if(y<12&&w>4)assert.ok(Math.hypot(x+25,z-20)>=11);
 }
 assert.ok(habitatBed(-19,16)>bedHeight(-19,16));
 assert.ok(isSacActunWater(-19,16));
});

import {Object3D,Vector3} from '../vendor/three.module.js';
import {banyanGeometry} from '../rendering/cenote/life.js';
import {caveMinnows,swimPose} from '../rendering/cenote/minnows.js';
import {FILES,PLANS} from '../rendering/asset-catalog.js';
test('banyan has grounded support roots on both tiers and no floating timber downloads',()=>{
 const scope=new ResourceScope();
 try{
   const medium=banyanGeometry(scope,0),high=banyanGeometry(scope,1);
   // Measure the actual vertex buffers as well as the nominal height. The
   // low crown must leave enough trunk visible from the original station.
   for(const tree of [medium,high]){
     const {position,normal,tip}=tree.leaves.attributes;
     assert.equal(tip.count,position.count);
     assert.ok(tip.array.every(t=>t>=0&&t<=1));
     const v=new Vector3();
     for(let i=0;i<normal.count;i++)
       assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-5);
     tree.wood.computeBoundingBox();tree.leaves.computeBoundingBox();
     assert.ok(Math.abs(tree.wood.boundingBox.max.y-BANYAN.height)<.1);
     assert.ok(tree.leaves.boundingBox.min.y>10&&tree.leaves.boundingBox.min.y<14);
     assert.ok(tree.leaves.boundingBox.max.y>=BANYAN.height);
     for(const geometry of [tree.wood,tree.leaves]){
       const p=geometry.attributes.position;
       for(let i=0;i<p.count;i++){
         const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
         if(y<10||y>30||isAperture(x,z))continue;
         const h=ceilingHeight(x,z);
         assert.ok(y<h||y>h+SKYLIGHT.shaftHeight,'fig intersects limestone rim');
       }
     }
   }
   assert.deepEqual(medium.props,high.props);
   assert.equal(high.props.length,BANYAN.aerialRoots);
   for(const {top,foot} of high.props){
     assert.ok(top.y>3&&foot.y<habitatBed(foot.x,foot.z));
   }
   for(const part of ['leaves','wood']){
     assert.ok(medium[part].index.count<high[part].index.count);
     assert.ok(high[part].attributes.position.array.every(Number.isFinite));
   }
   for(const tier of ['medium','high']){
     const paths=PLANS['sac-actun'][tier].map(i=>Object.keys(FILES)[i]);
     assert.ok(!paths.some(path=>/dead_tree_trunk|island_tree_01/.test(path)));
     assert.ok(!paths.some(path=>path.endsWith('/canopy.ktx2')));
     for(const suffix of ['','-normal','-tissue'])
       assert.ok(paths.includes('map-assets/amazon-confluence/crowns'+suffix+'.ktx2'));
     assert.ok(paths.some(path=>path.endsWith('/bark.ktx2')));
   }
 }finally{scope.dispose();}
});
test('ambient minnows stay in the refraction pass with clearance above the bed and scanned rocks',()=>{
 const dummy=new Object3D(),{stones}=habitatLayout();
 for(const high of [true,false]){
   const fish=caveMinnows(high,{value:0},{value:1});
   assert.equal(fish.count,high?12:6);
   assert.equal(fish.layers.mask,2);
   for(let i=0;i<fish.count;i++)for(let frame=0;frame<480;frame++){
     swimPose(i,frame/8,dummy);
     const {x,y,z}=dummy.position;
     assert.ok(isSacActunWater(x,z)&&y<-.1&&y>habitatBed(x,z)+.1);
     for(const rock of stones){
       if(Math.hypot(rock.x-x,rock.z-z)<rock.scale*.5+.16)
         assert.ok(y>rock.y+rock.scale*.7+.06);
     }
   }
   fish.dispose();fish.geometry.dispose();fish.material.map.dispose();fish.material.dispose();
 }
});
