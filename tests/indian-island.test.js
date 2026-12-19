import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Color,Fog} from '../vendor/three.module.js';
import {getMapContext,getMapDefinition} from '../map-registry.js';
import {mapUnlocked} from '../shop-progression.js';
import {ISLAND_LOCATION,BYNOE_LOCATION} from '../world-map-data.js';
import {height,X,Z,sample} from '../maps/indian-island.js';
import {assetPlan} from '../rendering/map-loading.js';
import {FILES} from '../rendering/asset-catalog.js';

const id='indian-island',island=getMapContext(id);
test('Indian Island is free and open, with the same temporary pool as Bynoe Harbour',()=>{
 const port=getMapContext(BYNOE_LOCATION.id);
 assert.equal(island.name,ISLAND_LOCATION.name);
 assert.equal(mapUnlocked(undefined,id),true);
 assert.equal(island.entryFee,0);
 assert.equal(ISLAND_LOCATION.entryFee,0);
 assert.equal(island.encounters,port.encounters);
 assert.equal(island.fishPool,port.fishPool);
 assert.ok(ISLAND_LOCATION.latitude>BYNOE_LOCATION.latitude&&ISLAND_LOCATION.longitude<BYNOE_LOCATION.longitude);
 assert.ok(ISLAND_LOCATION.x<BYNOE_LOCATION.x&&ISLAND_LOCATION.y<BYNOE_LOCATION.y);
});

test('Both sandbars are dry and leave an open 23 m channel in front of the beach',()=>{
 const [x,,z]=island.spawn.position;
 assert.equal(island.isWater(x,z),false);
 for(let d=5;d<=23;d+=.25)assert.ok(island.isWater(x,z-d,.98));
 for(const [x,z] of [[-14,9],[20,3],[-48,-72]])assert.equal(island.isWater(x,z),false);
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
 const scene=(await getMapDefinition(id).load()).createMap(parent);
 let triangles=0,waters=0;
 parent.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry;
   assert.ok(g.attributes.position.array.every(Number.isFinite),o.name);
   triangles+=(g.index?.count??g.attributes.position.count)*(o.count??1)/3;
   if(o.userData.weatherWater)waters++;
 });
 assert.equal(waters,1);assert.ok(triangles<140000);
 assert.equal(scene.getDiagnostics().decorationColliders,0);
 scene.update(3);
 assert.equal(parent.getObjectByName('island-tide').material.uniforms.time.value,3);
 scene.dispose();scene.dispose();
 assert.deepEqual(parent.children,[sibling]);assert.equal(parent.fog,fog);assert.equal(parent.background,sky);
});

test('Island only requests compressed material and tackle files on realistic tiers',()=>{
 assert.deepEqual(assetPlan(id,'low'),[]);
 for(const tier of ['medium','high']){
   const paths=assetPlan(id,tier);
   assert.ok(paths.includes('map-assets/indian-island/manifest.json'));
   assert.ok(paths.includes('map-assets/summer-pond/tackle-'+tier+'.glb'));
   assert.ok(paths.reduce((bytes,p)=>bytes+FILES[p][0],0)<10*1024*1024);
 }
});
