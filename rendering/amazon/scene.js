import {createRealistic as createShared} from '../scene.js';
import {MAP,PROFILES,CHAIRS} from './config.js';
import {riverTerrain,riverProps} from './river-terrain.js';
import {vegetation} from './vegetation.js';
import {createWater} from './water.js';
import {riverLife} from './river-life.js';
import {riverHalfWidth} from '../../maps/amazon-confluence.js';

export function riverView(map){
 const flood=!!map.decorations,w=map.water;
 return options=>{
 const epiphytes=[];
 return createShared({...options,visual:{
   manifest:'map-assets/'+map.id+'/manifest.json',MAP:map,PROFILES,CHAIRS,
   groundMaterial:'brown_mud_02',
   terrain:(scope,ground)=>riverTerrain(scope,ground,map),
   props:context=>riverProps(context,map,epiphytes),vegetation:context=>vegetation(context,map,epiphytes),
   water:(scope,profile)=>createWater(scope,profile,map),
   habitat:(...args)=>riverLife(map,...args),
   lighting:{environment:flood?.54:.59,sun:[-38,72,-20],hemisphere:['#d7e7f3','#47432c',.5]},
   fog:flood?['#819b93',48,228]:['#889f9b',64,287],shadowInterval:.24,
   diagnostics:(profile,root)=>({
     platformBounds:{...w.platform},basin:{...w.basin,width:w.basin.rightX-w.basin.leftX},
     waterMeshCount:1,reflectionTargetCount:1,reflectionSize:profile.reflection,decorationColliders:0,
     surfacePlantCount:root.getObjectByName('surface-floating-leaves').count,
     riverWidthAtSpawn:2*riverHalfWidth(map.spawn.position[2],w),shorePosition:map.spawn.position,
     ...(flood?{decorations:map.decorations,backwaterLogs:map.decorations.backwaterLogs.length,
       submergedGrassPatches:map.decorations.backwaterGrass.length,
       submergedGrassTop:root.getObjectByName('river-grass').geometry.boundingBox.max.y}:{}),
     landmarks:flood?['open-backwater','natural-bank','folding-chair','tackle-box','hanging-lantern','landing-net','fallen-tree','submerged-log','floating-log','submerged-grass','dense-canopy']:
       ['wood-platform','buttress-roots','hanging-vines','right-water-basin']
   })
 }});
 };
}
export const createRealistic=riverView(MAP);
