import {createRealistic as createShared} from '../scene.js';
import {MAP,PROFILES} from './config.js';
import {terrain,props} from './terrain.js';
import {vegetation} from './vegetation.js';
import {createWater,habitat} from './water.js';
export const visual={
 MAP,PROFILES,CHAIRS:[],groundMaterial:'brown_mud_02',manifest:'map-assets/bynoe-harbour/manifest.json',
 terrain,props,vegetation,habitat,water:createWater,
 lighting:{sun:[-23,37,-24],target:[1,0,18],intensity:3.35,environment:.67,exposure:1.04,hemisphere:['#dde5f2','#776348',.52]},
 fog:['#c7d6c8',35,121],shadowInterval:.32,
 diagnostics:profile=>({waterMeshCount:1,reflectionTargetCount:1,reflectionSize:profile.reflection,decorationColliders:0})
};
export const createRealistic=options=>createShared({...options,visual});
