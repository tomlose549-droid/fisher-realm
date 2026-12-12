import * as T from '../../vendor/three.module.js';
import {riverBank,riverCenter,elevation,rng} from './config.js';
export function grove(){
 const r=rng(831),points=[];
 for(const s of [-1,1])for(let j=0;j<4;j++){
  for(let z=-93;z<84;z+=2.6+r()*5.1){
   let x=riverBank(z,s)+s*(.65+j*4+r()*2.7);
   if(s===1&&z>19&&z<30&&x<14)continue;
   points.push([x,z,5.5+r()*7+j*1.8,.72+r()*.5]);
  }
 }
 for(const [s,z,h] of [[1,20,9.1],[1,28,8],[-1,20,8],[-1,15,9.4],[1,10,10.3]])points.push([riverBank(z,s)+s*.58,z,h,1.02]);
 return points;
}
export function terrain(scope,ground,low=false){
 const root=new T.Group(),r=rng(83);
 ground.vertexColors=true;
 if(!low){ground.normalScale.setScalar(.9);ground.roughness=.86;}
 const stops=[-105,-32,6,16,32,50,90],step=low?[2,1,.48,.48,1,2]:[1,.48,.21,.11,.42,1];
 for(let k=0;k<step.length;k++)for(let s of [-1,1]){
  const g=scope.own(new T.BufferGeometry()),p=[],uv=[],idx=[],colors=[];
  const n=Math.ceil((stops[k+1]-stops[k])/step[k]),m=low?6:k===3?25:11,N=m*2+1;
  for(let i=0;i<=n;i++){
   const z=T.MathUtils.lerp(stops[k],stops[k+1],i/n),edge=riverBank(z,s),center=riverCenter(z);
   for(let j=-m;j<=m;j++){
    const u=j/m,x=j<0?T.MathUtils.lerp(edge,center,u*u):edge+s*(u*1.75+22*u**3);
    const y=elevation(x,z),shade=(.82+.18*Math.sin(z*.8+x*1.3)+.06*r())*(.49+.51*T.MathUtils.smoothstep(y,0,.54));
    p.push(x,y,z);uv.push((x*.92+z*.38)/2.3,(z*.92-x*.38)/2.3);
    colors.push(shade,shade*.95,shade*.87);
    if(i&&j>-m){const a=i*N+j+m;if(s>0)idx.push(a-N-1,a-1,a,a-N-1,a,a-N);else idx.push(a-N-1,a,a-1,a-N-1,a-N,a);}
   }
  }
  const attr=(name,values,width)=>g.setAttribute(name,new T.Float32BufferAttribute(values,width));
  attr('position',p,3);attr('color',colors,3);attr('uv',uv,2);g.setIndex(idx);g.computeVertexNormals();
  const mesh=new T.Mesh(g,ground);mesh.receiveShadow=true;mesh.layers.enable(1);root.add(mesh);
 }
 return root;
}
// Tapered branching roots, grounded in the same sampled bank as the mud.
export function roots(scope,low=false,base=null){
 const random=rng(329),P=[],C=[],I=[],uv=[],sides=low?4:6;
 function limb(start,bend,end,rad,tone){
  const curve=new T.QuadraticBezierCurve3(start,bend,end),steps=low?3:5;
  const axes=curve.computeFrenetFrames(steps,false);
  for(let i=0;i<=steps;i++){
   const u=i/steps,center=curve.getPointAt(u);
   for(let j=0;j<sides;j++){
    const a=j*2*Math.PI/sides,d=rad*(1-u*.82)*(.84+random()*.27);
    const pt=center.clone().addScaledVector(axes.normals[i],d*Math.sin(a)).addScaledVector(axes.binormals[i],d*Math.cos(a));
    uv.push(j/sides, u*2.4);const v=P.length/3,b=tone*(.7+random()*.44)*T.MathUtils.clamp(pt.y+.58,.47,1);
    P.push(...pt.toArray());C.push(b*4.8,b*4.5,b*4.3);
    if(i){const w=j===sides-1?v-j:v+1;I.push(v-sides,w-sides,v,w-sides,w,v);}
   }
  }
  return curve;
 }
 const V=T.Vector3;
 for(const [x,z,h] of grove()){
  const dist=Math.hypot(x-9.35,z-25);
  if(dist>31||Math.abs(x-riverCenter(z))>12)continue;
  const y=elevation(x,z),count=low?5:dist<12?16:8;
  limb(new V(x,y-.28,z),new V(x,y+2,z),new V(x-.55,y+h*.68,z),.23,.09);
  for(let i=0;i<count;i++){
   const a=random()*6.28,dx=Math.sin(a),dz=Math.cos(a),l=.65+random()*2.6,ex=x+dx*l,ez=z+dz*l;
   const start=new V(x-.07,y+.39+random()*h*.16,z),end=new V(ex,elevation(ex,ez)-.15,ez);
   const bend=new V(x+dx*l*.77,y+.46+random()*.51,z+dz*l*.72);
   const tone=.043+random()*.067;
   const curve=limb(start,bend,end,.026+random()*.053,tone);
   if(!low)for(let j=0;j<(dist<13?2:1);j++){
    const top=curve.getPoint(.25+random()*.48),tx=top.x+random()*1.9-.95,tz=top.z+random()*1.9-.95;
    limb(top,new V(tx,top.y*.8,tz),new V(tx,elevation(tx,tz)-.12,tz),.02+random()*.044,tone);
   }
  }
 }
 if(!low)for(let i=0;i<265;i++){
  const z=19+random()*7,x=riverBank(z,1)+random()*3.5,y=elevation(x,z);
  const ex=x+random()*.88-.44,ez=z+random()*.88-.44;
  limb(new V(x,y-.013,z),new V(x,y+.046,z),new V(ex,elevation(ex,ez),ez),random()*.009+.002,.024+random()*.048);
 }
 const g=scope.own(new T.BufferGeometry());
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.computeVertexNormals();
 const mesh=new T.Mesh(g,scope.own(new T.MeshStandardMaterial({map:base?.map??null,normalMap:base?.normalMap??null,vertexColors:true,side:T.DoubleSide,roughness:.97})));
 mesh.castShadow=true;mesh.receiveShadow=true;mesh.layers.enable(1);return mesh;
}
export const props=({scope,ground})=>roots(scope,false,ground);
