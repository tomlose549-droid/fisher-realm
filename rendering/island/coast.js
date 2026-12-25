import * as T from '../../vendor/three.module.js';
import {X,Z,sample,height,rng} from './config.js';
import {shoal} from '../lake-habitat.js';
import {ownTree} from '../resources.js';

// Consume the same grid for both passes. Drop submerged bottom beyond sight
// and dry water triangles; mixed shoreline triangles meet the plane at y=0.
export function grid(scope,sea,read=sample){
 const p=[],depth=[],uv=[],color=[],idx=[],n=X.length;
 for(let j=0;j<Z.length;j++)for(let i=0;i<n;i++){
   const x=X[i],z=Z[j],y=read(i,j),k=j*n+i;
   p.push(x,sea?0:y,z);
   depth.push(-y);
   if(!sea){
     uv.push(x*.54+.035*Math.sin(z*1.8),z*.54+.041*Math.cos(x*2.4));
     const f=.78+.13*Math.sin(x*.7+z*.86)+.065*Math.sin(x*3-z*5);
     const tide=T.MathUtils.smoothstep(y,-.42,.28);
     const inland=T.MathUtils.smoothstep(y,.65,1.38);
     color.push((1.39+.24*tide-1.24*inland)*f,(1.43-.034*tide-1.04*inland)*f,(1.4-.18*tide-.91*inland)*f);
   }
   if(!i||!j)continue;
   const a=k-n-1,b=k-n,c=k-1;
   if(sea?Math.max(depth[a],depth[b],depth[c],depth[k])<=0:Math.min(depth[a],depth[b],depth[c],depth[k])>3.9)continue;
   idx.push(a,c,b,b,c,k);
 }
 const g=scope.own(new T.BufferGeometry());
 g.setIndex(idx);
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 if(sea)g.setAttribute('bed',new T.Float32BufferAttribute(depth,1));
 else{
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setAttribute('color',new T.Float32BufferAttribute(color,3));
   g.computeVertexNormals();
 }
 return g;
}
export function terrain(scope,mat){
 mat.vertexColors=true;mat.roughness=.89;
 mat.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 sand=(cameraPosition-vViewPosition*mat3(viewMatrix)).xz;
     float rib=sin(58.*sand.y+4.*sin(2.4*sand.x+1.7*sand.y)+sin(11.*sand.x));
     diffuseColor.rgb*=1.+ .12*rib*(1.-smoothstep(3.,10.,length(vViewPosition)));
   `);
 };
 const bed=new T.Mesh(grid(scope,false),mat);
 bed.name='shore-and-lakebed';bed.layers.enable(1);bed.receiveShadow=true;
 return bed;
}
export function gravel(scope,profile){
 const random=rng(8187),o=new T.Object3D(),tint=new T.Color();
 const stones=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
   new T.MeshStandardMaterial({roughness:.84}),[240,1850,3200][profile.detail]);
 stones.name='gravel';stones.layers.enable(1);stones.receiveShadow=true;
 for(let i=0;i<stones.count;i++){
   const x=(random()-.5)*17,z=12+random()*14;
   const r=.003+random()**4*(.017+.047*Math.min(1,Math.abs(x)/4));
   o.position.set(x,height(x,z)-.14*r,z);o.scale.set(1.24*r,.6*r,r);
   o.rotation.set(random()*.45,random()*6,random()*.3);o.updateMatrix();
   stones.setMatrixAt(i,o.matrix);
   stones.setColorAt(i,tint.setHSL(.052+.07*random(),.09+.26*random(),.045+random()**2*.37));
 }
 return ownTree(scope,stones);
}
export function habitat(root,scope,high,time){
 const fish=ownTree(scope,shoal(high,time)),o=new T.Object3D();
 const c=fish.geometry.attributes.color;
 for(let i=0;i<c.count;i++){
   const l=c.getY(i);
   c.setXYZ(i,l*.79,l*1.03,l*1.14);
 }
 root.add(fish);
 return t=>{
   for(let i=0;i<fish.count;i++){
     const a=t*(.21+i*.004)+i*.31;
     const x=2.3*Math.sin(a)+.31*(i%3-1),z=16.7+1.12*Math.cos(a)-.14*(i%4);
     o.position.set(x,height(x,z)*(.54+.06*Math.sin(a*3)),z);
     o.rotation.set(0,Math.atan2(-1.12*Math.sin(a),-2.3*Math.cos(a)),0);
     o.scale.setScalar(.128+.021*(i%4));o.updateMatrix();fish.setMatrixAt(i,o.matrix);
   }
   fish.instanceMatrix.needsUpdate=true;
 };
}
