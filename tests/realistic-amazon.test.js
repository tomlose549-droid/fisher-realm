import test from 'node:test';
import assert from 'node:assert/strict';
import {MAP,elevation,riverBank,inPlatform,crossSections,PROFILES} from '../rendering/amazon/config.js';
import {AMAZON_CONFLUENCE,isAmazonWater} from '../maps/amazon-confluence.js';
import {AMAZON_FLOODED_FOREST} from '../maps/amazon-flooded-forest.js';
import {assetPlan} from '../rendering/map-loading.js';
import {FILES} from '../rendering/asset-catalog.js';
import {placements} from '../rendering/amazon/vegetation.js';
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
     assert.ok(paths.includes('map-assets/amazon-confluence/canopy.ktx2'));
     assert.equal(paths.includes('map-assets/amazon-confluence/timber.ktx2'),map===MAP);
     assert.ok(paths.every(p=>!p.includes('island_tree_01')));
     assert.ok(paths.reduce((sum,p)=>sum+FILES[p][0],0)<=(high?40:24)*1048576);
     assert.deepEqual(PROFILES[tier].reflection,high?[960,540]:[640,360]);
     assert.equal(PROFILES[tier].reflectionInterval,high?.12:.16);
   }
 });
}
