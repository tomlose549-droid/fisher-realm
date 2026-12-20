import * as T from '../../vendor/three.module.js';
import {surface,limb,crownSurface,crownMaterials} from '../lake-woodland.js';
import {grove} from './terrain.js';
import {elevation,riverBank,rng,MAP} from './config.js';

const V=(x,y,z)=>new T.Vector3(x,y,z),TAU=Math.PI*2;
const offset=(p,a,r,h)=>p.clone().add(V(r*Math.cos(a),h,r*Math.sin(a)));
const distance=(x,z)=>Math.hypot(x-MAP.spawn.position[0],z-MAP.spawn.position[2]);

export function stands(profile){
 const rand=rng(1907),items=[];
 function add(x,z,h,width,shrub){
   const d=distance(x,z);
   if(d>84||d<2.45)return;
   if(shrub&&d<13)width=Math.min(width,(d-2.2)/h);
   const lod=d<profile.near?0:d<profile.mid?1:2;
   // Lift the low fork directly over the casting lane.
   const overhang=!shrub&&z===20&&x>0;
   items.push({x,z,h:overhang?11.3:h,width:overhang?.78:width,lod,shrub,
     angle:rand()*TAU,value:.75+.46*rand()});
 }
 for(const [x,z,h,w] of grove())add(x,z,h,w,false);
 for(let i=0;i<119;i++){
   const z=rand()*105-34,s=i%2?1:-1,x=riverBank(z,s)+s*(1.9+rand()*10);
   if(distance(x,z)>5.6)add(x,z,1.5+3.52*rand(),1.48,true);
 }
 // A second belt of young trees screens the landward edge of the tidal forest.
 for(const side of [-1,1]){
   for(let z=-38;z<70;z+=1.83+rand()){
     add(riverBank(z,side)+side*(11+rand()*11),z,2.8+rand()*2.5,1.63,true);
   }
   for(let j=0;j<4;j++)for(let z=-49;z<77;z+=3.1+rand()*2.8){
     const x=riverBank(z,side)+side*(5.4+j*4.4+rand()*2.9);
     add(x,z,(2.4+rand()*4.9)*(j===3?1.6:1),1.56,true);
   }
 }
 return items;
}

// Generate reusable ten-metre trees. All primary limbs start on trunk nodes.
export function specimen(scope,lod,high,shrub,variant){
 const rand=rng(139+variant*931+(shrub?75:0)),wood=surface(),sprays=crownSurface(shrub?3:variant%2,false,lod===2),leaves=crownSurface(0,true,false);
 const centerline=V(0,shrub?2.1:5.6,0);
 const envelope={origin:centerline,radius:shrub?5:4.3,height:shrub?2.2:4};
 const twigRand=rng(1133+variant);
 const detailRand=rng(987+variant);
 const nodes=[V(0,-.25,0),V(.05,.84,.03),V(-.14,2.2,.17),V(.19,3.46,.11),V(-.25,5.31,.24),V(.48,7.2,.16)];
 if(shrub)for(const p of nodes)p.y*=.45;
 const arc=(pts,radii,sides)=>{
   if(lod!==0){limb(wood,pts,radii,sides);return;}
   const curve=new T.CatmullRomCurve3(pts);
   const steps=2*(pts.length-1);
   limb(wood,curve.getPoints(steps),Array.from({length:steps+1},(_,i)=>i%2?
     (radii[(i-1)/2]+radii[(i+1)/2])*.5:radii[i/2]),sides);
 };
 arc(nodes,[.41,.29,.237,.18,.124,.052],lod===0?(high?11:8):5);
 const far=lod===2,near=lod===0;
 const count=far?6:shrub?6:near?(high?12:10):(high?9:7);
 for(let i=0;i<count;i++){
   const a=i*2.4+.64*rand(),u=i/count;
   const row=shrub?1+4*u:2+3*u;
   const b=i===count-1?nodes[5]:nodes[Math.floor(row)].clone().lerp(nodes[Math.ceil(row)],row%1);
   const len=(2.2+1.74*rand())*(1-.65*u**3)*(shrub?1.32:1);
   const lift=shrub?.37+rand()*1.31:.67+rand()*1.84;
   const center=offset(b,a,len,lift),joint=offset(b,a-.52+.77*rand(),len*.51,lift*.35+.28*rand());
   arc([b,joint,center],[.124*(1-.47*u),.074,.024],near?6:4);
   const tips=far?1:shrub?(near?(high?4:3):1):near?(high?7:5):(high?3:2);
   for(let j=0;j<tips;j++){
     const dir=a+j*2.4,r=j===0?0:.68+rand()*.89;
     const tip=j===0?center:offset(center,dir,r,rand()*1.76-.67);
     if(j){
       if(near)limb(wood,[center,offset(center,dir+.23,r*.48,(tip.y-center.y)*.42+.13),tip],[.044,.026,.009],4);
       else limb(wood,[center,tip],[.042,.012],3);
     }
     const cards=far||shrub&&!near?3:high?4:3;
     for(let k=0;k<cards;k++){
       const angle=dir+k*TAU/cards+rand()*.44;
       const size=(shrub?(near?2.36:3.45):far?3.24:near?1.46:2.08)*(.77+.46*rand());
       const tilt=(k===0?.94:.29)+rand()*.94-.52;
       envelope.shade=.85+.36*rand();
       sprays.spray(tip,center,angle,size,tilt,detailRand,envelope);
     }
     if(near&&j<(high?2:1)){
       // Alternate sides of a bowed terminal twig, keeping the bases attached.
       const elbow=offset(tip,dir-.24,.51,.25+twigRand()*.24);
       const twig=offset(elbow,dir+.33,.58,.12-twigRand()*.36);
       limb(wood,[tip,elbow,twig],[.021,.013,.004],4);
       const n=high?9:6;
       for(let k=0;k<n;k++){
         const u=.24+1.76*k/(n-1);
         const stem=u<1?tip.clone().lerp(elbow,u):elbow.clone().lerp(twig,u-1);
         leaves.spray(stem,tip,dir+(k%2?1:-1)*(.45+twigRand()),.16+.15*twigRand(),
           twigRand()*.98-.28,twigRand,envelope);
       }
     }
   }
 }
 return [wood.geometry(scope),sprays.geometry(scope),leaves.geometry(scope)];
}

export async function mangroves({assets,scope,profile,time,root}){
 const [bark,{card,blade,depths}]=await Promise.all([
   assets.texture('map-assets/summer-pond/bark.ktx2'),crownMaterials(assets,scope,time,'bynoe-harbour')]);
 bark.anisotropy=4;bark.colorSpace=T.SRGBColorSpace;bark.wrapS=bark.wrapT=T.RepeatWrapping;
 for(const m of [card,blade,...depths.values()])m.defines={...m.defines,TIDAL_TREE:1};
 const stem=scope.own(new T.MeshStandardMaterial({map:bark,bumpMap:bark,bumpScale:.044,vertexColors:true,roughness:.86,side:T.DoubleSide}));
 const list=[stem,card,blade],items=stands(profile),chunks=new Map(),library=new Map();
 for(const item of items){
   const {x,z,lod,shrub}=item;
   item.variant=lod===0?Math.floor(item.angle*3/TAU):lod;
   const key=[lod,shrub,item.variant,Math.floor((z+4)/32),x<0].join(':');
   if(!chunks.has(key))chunks.set(key,[]);
   chunks.get(key).push(item);
 }
 const o=new T.Object3D(),color=new T.Color();
 for(const entries of chunks.values()){
   const {lod,shrub,variant}=entries[0],key=[lod,shrub,variant].join(':');
   if(!library.has(key))library.set(key,specimen(scope,lod,profile.high,shrub,variant));
   library.get(key).forEach((g,j)=>{
     if(!g)return;
     const mesh=scope.own(new T.InstancedMesh(g,list[j],entries.length));
     entries.forEach(({x,z,h,width,angle,value},i)=>{
       o.position.set(x,elevation(x,z)-.07,z);o.rotation.y=angle;
       o.scale.set(h*width*.1,h*.1,h*width*.1);o.updateMatrix();
       mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,color.setRGB(value,value*.98,.84*value));
     });
     mesh.name=['mangrove-bark','mangrove-sprays','mangrove-leaves'][j]+'-'+lod;
     mesh.userData.leaf=j>0;mesh.userData.wet=j===0;mesh.castShadow=lod===0||(!shrub&&lod===1);mesh.receiveShadow=true;
     if(j)mesh.customDepthMaterial=depths.get(list[j]);
     root.add(mesh);
   });
 }
 return items;
}
