import * as T from '../../vendor/three.module.js';
import {MAP,elevation,rng,riverBank,amazonWaterMaxZ,inPlatform} from './config.js';
import {grassTuft,wind,surface,limb,foliage} from '../lake-woodland.js';

const vector=(a,r,y)=>new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
const tau=2*Math.PI;
export function placements(map=MAP){
 const random=rng(map.decorations?57407:92371),items=[],w=map.water,[sx,,sz]=map.spawn.position;
 const add=(x,z,height,kind)=>{
   if(inPlatform(x,z,1,map)||Math.hypot(x-sx,z-sz)<3.6)return;
   const distance=Math.hypot(x-sx,z-sz);
   const y=elevation(x,z,map);
   if(y<0||distance>260)return;
   let spread=.78+.44*random();
   if(kind==='bush'){
     // Keep an open casting corridor and leave room for individual fronds.
     height=Math.min(height,distance*.31);
     spread*=distance<18?.63:.8;
   }else if(kind==='canopy')spread*=distance<19?.71:.86;
   items.push({x,z,y,height,kind,rotation:random()*tau,spread,tint:random(),distance});
 };
 // Stagger the strata along the actual bank, including the outside of the bend.
 const end=amazonWaterMaxZ(w);
 for(const side of [-1,1]){
   for(const [row,step,h,depth] of [[0,3.7,4,1],[1,5.5,12,3],[2,8,21,9],[3,9,27,18],[4,11,31,32]]){
     for(let z=w.minZ;z<end;){
       const x=riverBank(z,side,w),slope=riverBank(z+1,side,w)-x;
       const d=depth+random()*(row+1)*1.7;
       add(x+side*d,z,h*(.62+.73*random()),row===0?'bush':'canopy');
       if(row===0&&Math.abs(z-sz)<95){
         for(let i=0;i<4;i++){
           const v=z+random()*4;
           add(riverBank(v,side,w)+side*(.3+random()*5),v,.37+random()*.55,'fern');
         }
       }
       z+=step*(.62+random()*.71)/Math.hypot(1,slope);
     }
   }
 }
 for(let x=w.basin.leftX;x<w.basin.rightX;x+=5){
   add(x,end+2+random()*6,9+random()*13,'canopy');
   add(x,end+15+random()*6,18+random()*16,'canopy');
 }
 // Overlapping low crowns hide the horizon under the tall trees.
 for(let i=0;i<420;i++){
   const z=sz+(random()-.5)*170,side=i%2?1:-1;
   add(riverBank(z,side,w)+side*(.85+random()*18),z,2+random()*7,'bush');
 }
 const edge=w.platform.minX;
 for(let i=0;i<60;i++){
   const x=edge-1.3-random()*9,z=sz-10+random()*20;
   add(x,z,1.3+random()*4,'bush');
 }
 return items;
}
export function vegetationGroups(profile){
 return {keys:['anthurium_botany_01:'+(profile.shadow===2048?0:1),'fern_02:'+(profile.shadow===2048?0:1),'rock_moss_set_01:1','tree_stump_01:1']};
}

// A flared base and a crooked leader with wide lateral forks. The leaf
// clusters attach to the wood in local space so wind cannot pull them apart.
function crown(scope,high,lod,variant,bush){
 const random=rng(2941+variant*735+(bush?877:0)),wood=surface(),leaf=surface();
 const n=lod===0?9:lod===1?5:2,stem=[],radius=[],a=random()*tau;
 for(let i=0;i<=n;i++){
   const t=i/n;
   stem.push(vector(a+.45*Math.sin(t*6),(.06+.028*variant)*t+.014*Math.sin(t*10),i?.87*t:-.044));
   radius.push((.003+.017*(1-t))*(i===0?2.9:i===1?1.3:1));
 }
 limb(wood,stem,radius,lod===0?10:4);
 if(lod===0&&!bush)for(let i=0;i<7;i++){
   const dir=i*tau/7+random()*.3;
   limb(wood,[stem[1],vector(dir,.031,.039),vector(dir+.16,.063,.012),vector(dir+.28,.142,-.033)],[.012,.018,.011,.002],6);
 }
 const count=bush?(lod===0?8:high?5:4):lod===0?(high?18:12):lod===1?(high?10:7):high?7:5;
 for(let i=0;i<count;i++){
   const t=i/count,dir=i*2.399+random()*.69;
   const base=stem[Math.floor(n*((bush?.08:.39)+t*(bush?.78:.55)))];
   const r=(bush?.46:.31)*(.72+.56*random())*(1-.55*t*t);
   const elbow=base.clone().add(vector(dir-.28,r*.53,.09));
   const end=elbow.clone().add(vector(dir+.31,r*.47,.03+.09*random()));
   const w=(bush?.59:.37)*(.84+.28*random()),h=w*(.55+.21*random());
   const shade=(.54+.44*t)*(.78+.44*random());
   if(lod<2)limb(wood,[base,elbow,end],[.011,.006,.001],lod===0?6:3);
   else if(!bush)limb(wood,[base,end],[.008,.002],3);
   foliage(leaf,end,dir,w,h,bush?(i%3?3:2):0,shade,lod===0?3:1,.18,[.024,.03]);
   foliage(leaf,lod===2?base:elbow,dir+1.61,w,h,bush?3:0,shade*.77,lod===0?2:1,-.17,[.024,.03]);
   if(lod===0||(high&&!bush&&lod===1)){
     const fork=elbow.clone().add(vector(dir-.88,r*.52,.064));
     limb(wood,[elbow,fork],[.005,.001],4);
     foliage(leaf,fork,dir-.95,w*.83,h,0,shade*.85,lod===0?2:1,.09,[.024,.03]);
     if(!bush&&i%3===0){
       const fall=(.55+.38*random())*elbow.y;
       const strand=Array.from({length:9},(_,j)=>elbow.clone().add(vector(dir+j*.93,.005*Math.sin(j),-j*fall/8)));
       limb(wood,strand,strand.map((_,j)=>.0017-.00012*j),3);
       for(let j=1;j<7;j+=2)foliage(leaf,strand[j],dir+j,.064,.045,2,.74,1,-.21,[.024,.03]);
     }
   }
 }
 for(let i=0;i<3;i++)foliage(leaf,stem[n-1],i*2.09,.34,.29,0,.98,lod===2?1:2,.08,[.024,.03]);
 return [wood.geometry(scope),leaf.geometry(scope)];
}

export async function vegetation({assets,manifest,scope,profile,time},map=MAP){
 const root=new T.Group(),m=new T.Object3D(),high=profile.shadow===2048;
 const random=rng(44771),[sx,,sz]=map.spawn.position,items=placements(map);
 const tex=await Promise.all(['amazon-confluence/canopy','summer-pond/bark','summer-pond/sedge'].map(id=>assets.texture('map-assets/'+id+'.ktx2')));
 for(const t of tex){t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;}
 tex[1].wrapS=tex[1].wrapT=T.RepeatWrapping;
 const material=values=>scope.own(new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.91,...values}));
 const bark=material({map:tex[1],bumpMap:tex[1],bumpScale:.058});
 const leaf=material({map:tex[0],alphaTest:.33,color:'#cceac7'});
 const small=material({envMapIntensity:.36}),sedge=material({map:tex[2],alphaTest:.34});
 wind(leaf,time,.007);wind(bark,time,.007);wind(small,time,.042,'blade');wind(sedge,time,.048,'sedge');
 let batches=0,instances=0;
 function batch(name,geo,mat,entries,shadow,green){
   if(!entries.length)return;
   const mesh=scope.own(new T.InstancedMesh(geo,mat,entries.length));
   mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.userData.leaf=green;
   entries.forEach(({x,y,z,rotation,height:h,spread,tint},i)=>{
     m.position.set(x,y,z);m.rotation.y=rotation;m.scale.set(h*spread,h,h*spread);m.updateMatrix();
     mesh.setMatrixAt(i,m.matrix);mesh.setColorAt(i,new T.Color(.67+.53*tint,.8+.35*tint,1.14-.51*tint));
   });
   root.add(mesh);batches++;instances+=mesh.count;
 }
 const groups=new Map();
 for(const p of items.filter(o=>o.kind!=='fern')){
   const bush=p.kind==='bush';
   const lod=p.distance<(bush?9:high?17:12)?0:p.distance<(bush?24:high?55:39)?1:2;
   const variant=Math.floor(random()*(bush?1:lod===2?2:3));
   const key=[p.kind,lod,variant].join('-');
   if(!groups.has(key))groups.set(key,{lod,variant,bush,entries:[]});
   groups.get(key).entries.push(p);
 }
 for(const [key,{lod,variant,bush,entries}] of groups){
   const [trunk,leaves]=crown(scope,high,lod,variant,bush);
   batch('river-trunk-'+key,trunk,bark,entries,lod===0,false);
   batch('river-crown-'+key,leaves,leaf,entries,lod<2,true);
 }
 const entries={fern_02:[],anthurium_botany_01:[],rock_moss_set_01:[],tree_stump_01:[]};
 for(const p of items.filter(o=>o.kind==='fern'&&o.distance<(high?29:20))){
   if(p.distance>9&&p.tint<.59)continue;
   entries[p.distance<17&&random()<.46?'anthurium_botany_01':'fern_02'].push({...p,y:p.y-.068});
 }
 const ground=[],tall=[],fringe=[];
 for(let i=0;i<3400;i++){
   const side=i%4? -1:1,z=sz+(random()-.5)*135;
   const d=.15+random()**2*7,x=riverBank(z,side,map.water)+side*d;
   const dist=Math.hypot(x-sx,z-sz);
   if(inPlatform(x,z,.1,map)||dist>84)continue;
   const height=.18+random()*.53,base={x,y:elevation(x,z,map),z,height,rotation:random()*tau,tint:random(),spread:1};
   if(i%119===0&&d>1&&dist<50)entries.tree_stump_01.push({...base,height:1.23,y:base.y-.23});
   if(i%37===0&&dist<27)entries.rock_moss_set_01.push({...base,y:base.y-.13});
   if(dist<11&&i%12===0)entries.anthurium_botany_01.push({...base,y:base.y-.06});
   if(dist<15)tall.push(base);
   else fringe.push({...base,spread:1.4,height:height*1.32});
 }
 const edge=map.water.platform.minX;
 for(let i=0;i<120;i++){
   const x=edge-.5-random()*4,z=sz-8+random()*16;
   const base={x,y:elevation(x,z,map)-.07,z,height:.26+.72*random(),rotation:random()*tau,tint:random(),spread:1};
   if(i%13===0)entries.fern_02.push(base);
   else tall.push({...base,y:base.y+.07});
 }
 // Lower rosettes grow along damp pockets, clear of both seats.
 for(let i=0;i<(map.decorations?42:12);i++){
   const z=sz-5+random()*10,x=map.decorations?riverBank(z,-1,map.water)-.09-random()*.62:edge-.6-random()*1.2;
   const y=elevation(x,z,map);
   if(y<.03||Math.hypot(x-sx,z-sz)<1)continue;
   entries.anthurium_botany_01.push({x,y:y-.04,z,height:.12+random()*.24,rotation:random()*tau,tint:random(),spread:.93});
 }
 for(let i=0;i<(high?940:520);i++){
   const x=sx-random()*(map.decorations?7:15)+1,z=sz+random()*18-9,y=elevation(x,z,map);
   if(y<.02||(!map.decorations&&inPlatform(x,z,0,map)))continue;
   const h=(.085+.22*random())*(.77+.36*Math.sin(x+Math.sin(z*2)));
   ground.push({x,y,z,height:h,spread:1.27,tint:random(),rotation:random()*tau});
 }
 // Arching pinnate fronds and a slender rooted stem form small river palms.
 const palm=surface(),petiole=surface(),palms=[];
 const head=new T.Vector3(.13,.72,0);
 limb(petiole,[new T.Vector3(0,-.09,0),new T.Vector3(.035,.38,0),head],[.034,.025,.016],7);
 for(let i=0;i<10;i++)foliage(palm,head,i*2.4,.52+.13*Math.sin(i*7),.24+.18*i/10,1,.85,high?4:3,-.06,[.024,.03]);
 for(let i=0;i<95;i++){
   const z=sz+(random()-.5)*104,side=i%3? -1:1,x=riverBank(z,side,map.water)+side*(.48+random()*4);
   if(inPlatform(x,z,.6,map))continue;
   const dist=Math.hypot(x-sx,z-sz);
   palms.push({x,y:elevation(x,z,map),z,rotation:random()*tau,height:Math.min(dist*.32,1.5+random()*5),spread:1,tint:random()});
 }
 batch('palm-stems',petiole.geometry(scope),bark,palms,true,false);
 batch('palm-fronds',palm.geometry(scope),leaf,palms,true,true);
 batch('bank-grass',grassTuft(scope,high,false,true),small,ground,false,true);
 batch('bank-sedges',grassTuft(scope,high,true),small,tall,false,true);
 batch('river-fringe',fringeMesh(scope),sedge,fringe,false,true);
 const {keys}=vegetationGroups(profile);
 for(const key of keys){
   const [id,lod]=key.split(':'),model=await assets.model(manifest,id,Number(lod)),parts=[];
   const plant=id.includes('fern')||id.includes('anthurium');
   model.scene.traverse(o=>{if(o.isMesh)parts.push(o);});
   parts.forEach((part,j)=>{
     const geo=scope.own(part.geometry.clone().applyMatrix4(part.matrixWorld));
     geo.computeBoundingBox();
     const b=geo.boundingBox,c=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
     const h=id.startsWith('rock')?Math.max(s.x,s.y,s.z):s.y;
     geo.translate(-c.x,-b.min.y,-c.z).scale(1/h,1/h,1/h);
     const mat=part.material;
     mat.side=T.DoubleSide;mat.roughness=.88;mat.envMapIntensity=.64;
     if(plant){mat.alphaTest=.43;mat.transparent=false;wind(mat,time,.026);}
     batch('river-'+id,geo,mat,entries[id].filter((_,i)=>i%parts.length===j),!plant||id==='anthurium_botany_01',plant);
   });
 }
 return {root,diagnostics:{treeCount:items.filter(o=>o.kind==='canopy').length,batches,instances,lodLevels:3,models:keys,collisionObjects:0}};
}

function fringeMesh(scope){
 const s=surface();
 for(let i=0;i<2;i++)for(let y=0;y<=1;y++)for(let j=0;j<3;j++){
   const x=j-1,v=vector(i*1.98,x*(.58+.3*y),y*1.37-.18).add(vector(i*1.98+1.57,.26*x*x+.26*y,0));
   const k=s.vertex(v,j/2,1-y,new T.Color(.42,.65,.37).multiplyScalar(.43+.54*y));
   if(j&&y)s.join(k,3);
 }
 return s.geometry(scope);
}
