import * as T from '../../vendor/three.module.js';
import {opticalWater} from '../water.js';
import {MAP,riverBank,elevation,rng} from './config.js';
import {shoal} from '../lake-habitat.js';
import {ownTree} from '../resources.js';

// Keep more depth samples in the first two metres of each mud shelf.
export function createWater(scope,profile){
 const g=scope.own(new T.BufferGeometry()),p=[],idx=[],bed=[];
 const {minZ,maxZ,level}=MAP.water;
 const sections=[0,.005,.015,.035,.065,.105,.17,.27,.5,.73,.83,.895,.935,.965,.985,.995,1];
 const n=sections.length;
 for(let i=0;i<=1040;i++){
   const z=T.MathUtils.lerp(minZ,maxZ,i/1040),a=riverBank(z,-1),b=riverBank(z,1);
   for(const t of sections){
     const x=T.MathUtils.lerp(a,b,t),j=bed.length;
     p.push(x,0,z);bed.push(Math.max(0,level-elevation(x,z)));
     if(i&&t>0)idx.push(j-n-1,j-1,j,j-n-1,j,j-n);
   }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('bed',new T.Float32BufferAttribute(bed,1));g.setIndex(idx);
 return opticalWater(scope,profile,g,level,`
   vec3 tr=exp(-vec3(1.61,1.48,2.65)*path);
   vec3 scatter=mix(vec3(.187,.143,.071),vec3(.084,.085,.051),smoothstep(.2,2.6,path));
   vec3 body=mix(scatter*(.18+.82*daylight),texture2D(sceneColor,uv).rgb,tr);
 `,'1.',{
   slope:'d=d*.74+.003*slope(p*vec2(3.1,7.3)+vec2(time*.16,0.),time*1.45);',
   reflectedLight:'sky*=mix(vec3(1.),vec3(.73,.84,.76),daylight);'
 });
}

export function habitat(root,scope,high,time){
 const fish=ownTree(scope,shoal(high,time,true)),o=new T.Object3D(),rand=rng(661);
 const colors=fish.geometry.attributes.color;
 for(let i=0;i<colors.count;i++){
   const l=colors.getY(i);
   colors.setXYZ(i,.93*l,1.08*l,1.03*l);
 }
 const spots=Array.from({length:fish.count},(_,i)=>({
   u:i*.49, speed:.22+rand()*.07,size:.106+rand()*.082,offset:rand()*.62
 }));
 root.add(fish);
 return t=>{
   spots.forEach(({u,speed,size,offset},i)=>{
     const a=u+t*speed,z=22.1+1.64*Math.cos(a)-offset;
     const x=riverBank(z,1)-2.8-offset+.54*Math.sin(a);
     const dz=-1.64*Math.sin(a);
     const slope=(riverBank(z+.03,1)-riverBank(z-.03,1))/.06;
     o.position.set(x,Math.max(elevation(x,z)+.11,-.18-offset*.28-.055*Math.sin(a*2)),z);
     o.rotation.set(0,Math.atan2(dz,-.54*Math.cos(a)-slope*dz),0);
     o.scale.setScalar(size);o.updateMatrix();fish.setMatrixAt(i,o.matrix);
   });
   fish.instanceMatrix.needsUpdate=true;
 };
}
