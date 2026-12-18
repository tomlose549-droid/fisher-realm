import * as T from '../../vendor/three.module.js';
import {opticalWater} from '../water.js';
import {crossSections} from './config.js';

// Optical attenuation is independent of the catching zones. The sediment
// front meanders along the channel, then diffuses into the downstream bay.
const junction=`
 float s=world.x-1.9*sin(world.z*.115)-.74*sin(world.z*.43+time*.07);
 float silt=smoothstep(-8.,7.,s+4.+.5*sin(s*1.8+world.z*.4));
 vec3 absorb=mix(vec3(.86,1.17,1.74),vec3(1.06,1.32,2.12),silt);
 vec3 scatter=mix(vec3(.064,.048,.024),vec3(.215,.141,.061),silt);`;
const flooded=`
 float silt=.45+.21*sin(world.z*.39+world.x*.2)+.14*cos(world.x*.87);
 vec3 absorb=vec3(.83,.68,1.32);
 vec3 scatter=mix(vec3(.038,.081,.032),vec3(.104,.078,.029),silt);`;
export function createWater(scope,profile,map){
 const g=scope.own(new T.BufferGeometry()),positions=[],depth=[],indices=[];
 crossSections(map,false,(x,y,z,i,j,n)=>{
   const k=depth.length;
   positions.push(x,0,z);depth.push(Math.max(0,-y));
   if(i&&j)indices.push(k-n-1,k-1,k,k-n-1,k,k-n);
 });
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('bed',new T.Float32BufferAttribute(depth,1));g.setIndex(indices);
 return opticalWater(scope,profile,g,map.water.level,(map.decorations?flooded:junction)+`
   vec3 tr=exp(-absorb*path);
   vec3 body=mix(scatter*(.19+.81*daylight),texture2D(sceneColor,uv).rgb,tr);`);
}
