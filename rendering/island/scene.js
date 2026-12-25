import {Group} from '../../vendor/three.module.js';
import {createRealistic as shared} from '../scene.js';
import {MAP,PROFILES} from './config.js';
import {terrain,gravel,habitat} from './coast.js';
import {vegetation} from './trees.js';
import {tradeSky} from './sky.js';
import {createWater} from './water.js';

const visual={
 MAP,PROFILES,CHAIRS:[],manifest:'map-assets/indian-island/manifest.json',
 terrain,props:({scope,profile})=>new Group().add(gravel(scope,profile),tradeSky(scope)),vegetation,water:createWater,habitat,
 lighting:{environment:.68,sun:[43,54,-24],target:[0,0,20],exposure:.98,hemisphere:['#deeeff','#b7a482',.65]},
 skyBlur:0,fog:['#94b5c5',68,380],shadowInterval:.38,
 diagnostics:profile=>({reflectionTargetCount:1,reflectionSize:profile.reflection,waterMeshCount:1,
   decorationColliders:0,landmarks:['tidal-beach','open-shallows','wooded-island','pandanus','mangrove-sprays']})
};
export const createRealistic=options=>shared({...options,visual});
