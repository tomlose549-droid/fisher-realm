import {createRealistic as createShared} from '../scene.js';
import {MAP,PROFILES} from './config.js';
import {terrain,props} from './terrain.js';
import {vegetation} from './vegetation.js';
import {createWater} from './water.js';
export const visual={
 MAP,PROFILES,CHAIRS:[],groundMaterial:'brown_mud_02',manifest:'map-assets/bynoe-harbour/manifest.json',
 terrain,props,vegetation,water:createWater,
 lighting:{sun:[-20,46,9],target:[1,0,18],intensity:2.12,environment:.68,exposure:.94,hemisphere:['#dde5f2','#776348',.52]},
 fog:['#c4c9b4',28,104],shadowInterval:.32,
 diagnostics:profile=>({reflectionTargetCount:1,reflectionSize:profile.reflection,decorationColliders:0})
};
export const createRealistic=options=>createShared({...options,visual});
