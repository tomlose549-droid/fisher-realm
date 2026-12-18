import * as THREE from '../../vendor/three.module.js';
import {MAP,waterSurface} from './config.js';
import {habitatBed} from './habitat.js';
import {opticalWater} from '../water.js';

export function createWater(scope,profile){
 const {p,idx}=waterSurface(),level=MAP.water.level;
 const g=scope.own(new THREE.BufferGeometry()),bed=[];
 for(let i=0;i<p.length;i+=3)bed.push(Math.max(0,level-habitatBed(p[i],p[i+2])));
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 g.setAttribute('bed',new THREE.Float32BufferAttribute(bed,1));
 g.setIndex(idx);
 // The shaft lights the water column locally, away from the sheltered bank.
 return opticalWater(scope,profile,g,level,`
   vec2 offset=(p-vec2(6.,-20.))/vec2(14.,17.);
   float pool=exp(-dot(offset,offset)*1.45);
   vec3 scatter=(vec3( .006,.086,.128)+vec3( .005,.44,.37)*pool)*(.34+.66*daylight);
   vec3 transmission=exp(-vec3(.39,.135,.098)*path);
   vec3 body=mix(scatter,texture2D(sceneColor,uv).rgb,transmission);
 `,'pool');
}
