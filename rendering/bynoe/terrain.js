import * as T from '../../vendor/three.module.js';
import {MAP,classic,riverBank,riverCenter,elevation,rng} from './config.js';
export function grove({riverBank}=MAP.water){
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
 const water=low?classic:MAP.water,{riverBank,riverCenter}=water;
 const root=new T.Group(),r=rng(83);
 ground.vertexColors=true;
 if(!low){ground.normalScale.setScalar(.65);ground.roughness=.88;}
 const stops=[-105,-32,6,16,32,50,90],step=low?[2,1,.48,.48,1,2]:[1,.48,.21,.11,.42,1];
 for(let k=0;k<step.length;k++)for(let s of [-1,1]){
  const g=scope.own(new T.BufferGeometry()),p=[],uv=[],idx=[],colors=[];
  const n=Math.ceil((stops[k+1]-stops[k])/step[k]),m=low?6:23,N=m*2+1;
  for(let i=0;i<=n;i++){
   const z=T.MathUtils.lerp(stops[k],stops[k+1],i/n),edge=riverBank(z,s),center=riverCenter(z);
   for(let j=-m;j<=m;j++){
    const u=j/m,x=j<0?T.MathUtils.lerp(edge,center,u*u):edge+s*(u*1.75+22*u**3);
    const y=elevation(x,z,water),shade=(.82+.18*Math.sin(z*.8+x*1.3)+.06*r())*(.49+.51*T.MathUtils.smoothstep(y,0,.54));
    p.push(x,y,z);uv.push((x*.92+z*.38)/2.3,(z*.92-x*.38)/2.3);
    colors.push(shade,shade*.95,shade*.87);
    if(i&&j>-m){const a=i*N+j+m;if(s>0)idx.push(a-N-1,a-1,a,a-N-1,a,a-N);else idx.push(a-N-1,a,a-1,a-N-1,a-N,a);}
   }
  }
  const attr=(name,values,width)=>g.setAttribute(name,new T.Float32BufferAttribute(values,width));
  attr('position',p,3);attr('color',colors,3);attr('uv',uv,2);g.setIndex(idx);g.computeVertexNormals();
  const mesh=new T.Mesh(g,ground);mesh.receiveShadow=true;mesh.layers.enable(1);if(!low)mesh.userData.wet=true;root.add(mesh);
 }
 return root;
}
// Prop roots fan out from the trunk and split again at mud level.
export async function props({scope,assets,profile}){
 const {surface,limb}=await import('../lake-woodland.js');
 const {stands}=await import('./mangroves.js');
 const bark=await assets.texture('map-assets/summer-pond/bark.ktx2');
 bark.colorSpace=T.SRGBColorSpace;bark.wrapS=bark.wrapT=T.RepeatWrapping;
 const wood=surface(),rand=rng(6456),V=(...x)=>new T.Vector3(...x);
 function arc(pts,r,n,sides){
   const line=new T.CatmullRomCurve3(pts);
   limb(wood,line.getPoints(n),Array.from({length:n+1},(_,i)=>r*(1-.73*i/n+.26*Math.exp(-i))),sides);
 }
 for(const {x,z,h,angle,width,shrub} of stands(profile)){
   const dist=Math.hypot(x-9.35,z-25);
   if(shrub||dist>37||Math.abs(x-riverBank(z,x<riverCenter(z)?-1:1))>4.5)continue;
   const near=dist<15,base=elevation(x,z)-.07;
   const count=near?(profile.high?11:8):5;
   for(let i=0;i<count;i++){
     const a=angle+i*2.4+.37*rand(),r=(.76+rand()*1.76)*Math.min(h/9,1.28);
     const lift=(.52+1.21*rand())*h/10,thick=(.066+.058*rand())*width*h/10;
     const point=(d,y,turn=0)=>V(x+Math.cos(a+turn)*d,base+y,z+Math.sin(a+turn)*d);
     const end=point(r,0);end.y=elevation(end.x,end.z)-.13;
     const knee=point(.72*r,lift*(.43+.32*rand()),rand()*.31-.155);
     const toe=end.clone().lerp(knee,.45);toe.x+=.122*Math.sin(a);toe.z-=.125*Math.cos(a);
     arc([point(0,lift),point(.34*r,lift*.79,.21),knee,toe,end],thick,near?9:5,near?7:4);
     if(near){
       const tip=point(r+.19+rand()*.55,0,rand()-.5);tip.y=elevation(tip.x,tip.z)-.12;
       const fork=knee.clone().lerp(tip,.4);fork.y+=.16;
       arc([knee,fork,tip],thick*.43,5,4);
     }
   }
 }
 const mat=scope.own(new T.MeshStandardMaterial({map:bark,color:0xb79e89,roughness:.86,vertexColors:true,side:T.DoubleSide}));
 const mesh=new T.Mesh(wood.geometry(scope),mat);
 mesh.name='mangrove-prop-roots';mesh.castShadow=mesh.receiveShadow=mesh.userData.wet=true;
 mesh.layers.enable(1);
 return mesh;
}
