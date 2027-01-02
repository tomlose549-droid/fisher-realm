import * as T from '../../vendor/three.module.js';
import {ownTree} from '../resources.js';
import {shoal} from '../lake-habitat.js';

export function caveMinnows(high,time,daylight){
 return shoal(high,time,'cenote',daylight);
}

// The shoal splits into two loose groups with different turn rates. Orient the
// head along the tangent, including the small acceleration on the straight run.
export function swimPose(i,t,dummy){
 const group=i%2,j=Math.floor(i/2),b=j*2.4;
 const phase=t*(group?.27:.34)+j*.34+group*2.1;
 const a=phase+.18*Math.sin(phase*2+b),rx=group?1.73:1.44,rz=group?.9:.76;
 const x=(group?-18.72:-20.26)+rx*Math.cos(a)+.31*Math.cos(b);
 const z=(group?16.48:18.84)+rz*Math.sin(a)+.31*Math.sin(b);
 const depth=(group?.19+.016*j:.25+.029*j)+.037*Math.sin(a*2+b);
 dummy.position.set(x,-depth,z);
 dummy.rotation.set(.13*Math.cos(a),Math.atan2(rz*Math.cos(a),rx*Math.sin(a)),.038*Math.sin(b+a*2),'YXZ');
 dummy.scale.setScalar(.206+.019*((i*3)%5));
 dummy.updateMatrix();
}

export function habitat(root,scope,high,time,water){
 const fish=ownTree(scope,caveMinnows(high,time,water.uniforms.daylight)),dummy=new T.Object3D();
 root.add(fish);
 return t=>{
   for(let i=0;i<fish.count;i++){
     swimPose(i,t,dummy);
     fish.setMatrixAt(i,dummy.matrix);
   }
   fish.instanceMatrix.needsUpdate=true;
 };
}
