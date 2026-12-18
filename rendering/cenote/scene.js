import * as THREE from '../../vendor/three.module.js';
import {createRealistic as createShared} from '../scene.js';
import {MAP,PROFILES} from './config.js';
import {createBed,createGeology} from './geology.js';
import {createWater} from './water.js';
import {habitat} from './minnows.js';

const visual={cavern:true,habitat,MAP,PROFILES,CHAIRS:[],manifest:'map-assets/sac-actun/manifest.json',terrain:createBed,props:createGeology,
 vegetation:async()=>({root:new THREE.Group(),diagnostics:{batches:0,treeCount:1,collisionObjects:0}}),water:createWater,
 lighting:{environment:.31,exposure:1.03,sun:[22,55,-36],target:[6,0,-20],intensity:3.25,hemisphere:['#bdd7dc','#40443b',.31]},fog:['#304d54',30,136],shadowInterval:Infinity,
 diagnostics:(profile,root)=>({...root.children.find(o=>o.userData.caveDiagnostics)?.userData.caveDiagnostics,waterMeshCount:1,reflectionTargetCount:1,reflectionSize:profile.reflection,decorationColliders:0,giantTree:true,solidRoofThickness:3.1,scannedRockModels:2,paperCards:0,landmarks:['limestone-vault','clustered-flowstone','cenote-opening','left-rock-bank','lantern','banyan','submerged-rocks','aquatic-plants']})};
export const createRealistic=options=>createShared({...options,visual});
