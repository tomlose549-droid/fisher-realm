import * as THREE from '../../vendor/three.module.js';
import {createRealistic as createShared} from '../scene.js';
import {MAP,PROFILES} from './config.js';
import {createBed,createGeology} from './geology.js';
import {createWater} from './water.js';
import {shoal} from '../lake-habitat.js';
import {ownTree} from '../resources.js';

function habitat(root,scope,high,time){
 const fish=ownTree(scope,shoal(high,time,false,true)),dummy=new THREE.Object3D();
 root.add(fish);
 return t=>{
   for(let i=0;i<fish.count;i++){
     const a=t*.23+i*.41+Math.floor(i/6)*2,b=i*2.4;
     dummy.position.set(-18.6+2.2*Math.cos(a)+Math.cos(b),-.45-.043*i+.08*Math.sin(a*2),15.6+1.5*Math.sin(a)+1.25*Math.sin(b));
     dummy.rotation.y=Math.atan2(1.5*Math.cos(a),2.2*Math.sin(a));
     dummy.scale.setScalar(.13+(i%5)*.016);
     dummy.updateMatrix();fish.setMatrixAt(i,dummy.matrix);
   }
   fish.instanceMatrix.needsUpdate=true;
 };
}
const visual={cavern:true,habitat,MAP,PROFILES,CHAIRS:[],manifest:'map-assets/sac-actun/manifest.json',terrain:createBed,props:createGeology,
 vegetation:async()=>({root:new THREE.Group(),diagnostics:{batches:0,treeCount:1,collisionObjects:0}}),water:createWater,
 lighting:{environment:.28,exposure:1.03,sun:[18,55,-8],target:[6,0,-20],intensity:4.1,hemisphere:['#bdd7dc','#40443b',.31]},fog:['#2c5057',24,125],shadowInterval:Infinity,
 diagnostics:(profile,root)=>({...root.children.find(o=>o.userData.caveDiagnostics)?.userData.caveDiagnostics,waterMeshCount:1,reflectionTargetCount:1,reflectionSize:profile.reflection,decorationColliders:0,giantTree:true,solidRoofThickness:3.1,scannedRockModels:2,paperCards:0,landmarks:['limestone-vault','clustered-flowstone','cenote-opening','left-rock-bank','submerged-wood','lantern','ancient-tree','submerged-rocks','aquatic-plants']})};
export const createRealistic=options=>createShared({...options,visual});
