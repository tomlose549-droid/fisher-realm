import * as T from '../../vendor/three.module.js';
import {surface,limb} from '../lake-woodland.js';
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

// Tile profiles taper at the stem and tip. Each row folds about the midrib.
// The tangent-space maps follow that fold while the broad normal follows the crown.
function sprayBatch(){
 const batch=surface(),directions=[],weights=[];
 function spray(start,center,a,size,rise,tile,shade,far,solid,rand){
   const across=V(-Math.sin(a),0,Math.cos(a)),out=V(Math.cos(a),0,Math.sin(a));
   const rows=solid?[[0,.02],[.29,.73],[.61,1],[.84,.66],[1,.01]]:
     far?[[0,.45],[.51,1],[1,.72]]:[[0,.23],[.32,.98],[.72,1],[1,.63]];
   const roll=rand()*.98-.49;
   const tint=rand()<.025?new T.Color(1.45,.81,.31):new T.Color(1,1,1);
   for(let j=0;j<rows.length;j++){
     const [t,w]=rows[j];
     for(let k=-1;k<=1;k++){
       const u=k*w*.5,lateral=u*size*(solid?.36:.96);
       const y=size*(rise*t+.22*Math.sin(t*Math.PI)-.16*t*t)+lateral*roll+Math.abs(lateral)*.32;
       const p=start.clone().addScaledVector(across,lateral).addScaledVector(out,t*size);
       p.y+=y;
       const radial=p.clone().sub(center);
       const exposure=T.MathUtils.clamp(.28+.52*radial.length()/size+.19*radial.y/size+.1*t,0,1);
       const ao=T.MathUtils.lerp(.42,1,exposure)*shade;
       const color=new T.Color(.55,.81,.88).lerp(new T.Color(1.38,1.08,.72),exposure).multiply(tint).multiplyScalar(ao);
       if(solid)color.multiply(new T.Color(k===0?0x6e9037:0x476e2b));
       const i=batch.vertex(p,(tile%2+.5+u*.985)*.5,((tile>>1)+.044+.938*t)*.5,color);
       directions.push(...radial.normalize().toArray());weights.push(t);
       if(j&&k>-1)batch.join(i,3);
     }
   }
 }
 function geometry(scope){
   if(!weights.length)return null;
   const g=batch.geometry(scope),n=g.attributes.normal,v=new T.Vector3(),dir=new T.Vector3();
   for(let i=0;i<n.count;i++){
     v.fromBufferAttribute(n,i);dir.fromArray(directions,i*3);
     if(v.dot(dir)<0)v.negate();
     v.lerp(dir,.72+.09*weights[i]).normalize();
     n.setXYZ(i,v.x,v.y,v.z);
   }
   g.setAttribute('tip',new T.Float32BufferAttribute(weights,1));
   return g;
 }
 return {spray,geometry};
}

// Generate reusable ten-metre trees. All primary limbs start on trunk nodes.
export function specimen(scope,lod,high,shrub,variant){
 const rand=rng(139+variant*931+(shrub?75:0)),wood=surface(),sprays=sprayBatch(),leaves=sprayBatch();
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
   const tips=far||shrub?1:near?(high?6:4):(high?3:2);
   for(let j=0;j<tips;j++){
     const dir=a+j*2.4,r=j===0?0:.68+rand()*.89;
     const tip=j===0?center:offset(center,dir,r,rand()*1.76-.67);
     if(j)limb(wood,[center,tip],[.042,.012],near?4:3);
     const cards=far||shrub?3:high?4:3;
     for(let k=0;k<cards;k++){
       const angle=dir+k*TAU/cards+rand()*.44;
       const size=(shrub?3.49:far?3.08:near?1.49:1.94)*(.77+.46*rand());
       sprays.spray(tip,center,angle,size,(k===0?.93:.19)+rand()*.93-.51,
         Math.floor(rand()*4),.69+.31*rand(),far||shrub,false,rand);
     }
     if(near&&!shrub&&j<(high?2:1)){
       const twig=offset(tip,dir,.92,.24+rand()*.36);
       limb(wood,[tip,twig],[.018,.005],4);
       for(let k=0;k<(high?9:6);k++){
         const stem=tip.clone().lerp(twig,.24+.76*k/(high?8:5));
         leaves.spray(stem,tip,dir+(k%2?1:-1)*(.45+rand()),.18+.17*rand(),rand()*.98-.28,0,1,false,true,rand);
       }
     }
   }
 }
 return [wood.geometry(scope),sprays.geometry(scope),leaves.geometry(scope)];
}

function materials(scope,atlas,relief,tissue,bark,time){
 const own=m=>scope.own(m);
 for(const t of [atlas,relief,tissue,bark])t.anisotropy=4;
 atlas.colorSpace=bark.colorSpace=T.SRGBColorSpace;
 relief.colorSpace=tissue.colorSpace=T.NoColorSpace;
 bark.wrapS=bark.wrapT=T.RepeatWrapping;
 const stem=own(new T.MeshStandardMaterial({map:bark,vertexColors:true,roughness:.86,side:T.DoubleSide}));
 const card=own(new T.MeshStandardMaterial({map:atlas,normalMap:relief,normalScale:new T.Vector2(.35,.35),
   roughnessMap:tissue,roughness:1,envMapIntensity:.56,aoMap:tissue,aoMapIntensity:.56,alphaTest:.32,side:T.DoubleSide,vertexColors:true}));
 const solid=own(new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.6,vertexColors:true}));
 const wind=shader=>{
   shader.uniforms.breeze=time;
   shader.vertexShader='attribute float tip;uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float phase=position.x*.87+position.z+instanceMatrix[3].x;
     transformed.x+=.032*tip*tip*sin(breeze*1.57+phase);
     transformed.y+=.016*tip*sin(breeze*2.43+phase*.8);
   `);
 };
 for(const m of [card,solid]){
   m.onBeforeCompile=shader=>{
     wind(shader);
     // The tissue map packs cavity, roughness and transmittance in RGB.
     shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
       '#include <roughnessmap_fragment>\n roughnessFactor=clamp(.374+roughnessFactor*.67,.51,.93);'
     ).replace('#include <opaque_fragment>',`
       #ifdef USE_ROUGHNESSMAP
         float permeability=texture2D(roughnessMap,vRoughnessMapUv).b;
       #else
         float permeability=.52;
       #endif
       vec3 viewLight=mat3(viewMatrix)*keyDir;
       float through=pow(max(0.,dot(-normalize(vViewPosition),viewLight)),3.);
       outgoingLight+=diffuseColor.rgb*permeability*daylight*(.19+1.28*through)*vec3(1.08,1.,.53);
       #include <opaque_fragment>
     `);
   };
   m.customProgramCacheKey=()=> 'bynoe-tissue-v1';
 }
 const depth=[null,...[card,solid].map(m=>{
   const d=own(new T.MeshDepthMaterial({map:m.map,alphaTest:m.alphaTest,side:T.DoubleSide,depthPacking:T.RGBADepthPacking}));
   d.onBeforeCompile=wind;return d;
 })];
 return {list:[stem,card,solid],depth};
}

export async function mangroves({assets,scope,profile,time,root}){
 const textures=await Promise.all(['sprays','relief','tissue','bark'].map(n=>
   assets.texture('map-assets/'+(n==='bark'?'summer-pond':'bynoe-harbour')+'/'+n+'.ktx2')));
 const {list,depth}=materials(scope,...textures,time),items=stands(profile),chunks=new Map(),library=new Map();
 for(const item of items){
   const {x,z,lod,shrub}=item;
   const key=[lod,shrub,Math.floor((z+4)/32),x<0].join(':');
   if(!chunks.has(key))chunks.set(key,[]);
   chunks.get(key).push(item);
 }
 const o=new T.Object3D(),color=new T.Color();
 for(const entries of chunks.values()){
   const {lod,shrub}=entries[0],key=lod+':'+shrub;
   if(!library.has(key))library.set(key,specimen(scope,lod,profile.high,shrub,shrub?2:lod));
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
     if(depth[j])mesh.customDepthMaterial=depth[j];
     root.add(mesh);
   });
 }
 return items;
}
