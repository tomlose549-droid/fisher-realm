import * as T from '../../vendor/three.module.js';
import {MAP,elevation,rng,riverBank,amazonWaterMaxZ,inPlatform} from './config.js';
import {grassTuft,wind,surface,limb,crownSurface,crownMaterials} from '../lake-woodland.js';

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
 // A lower, uneven belt closes the daylight under the emergent trees,
 // especially beyond the bend where the far shore becomes visible.
 const under=(x,z,h)=>{
   if(Math.hypot(x-sx,z-sz)<15)return;
   const n=items.length;
   add(x,z,h,'bush');
   if(items.length>n)items[n].understory=true;
 };
 for(const side of [-1,1])for(let z=w.minZ;z<end;z+=2.1+random()*2.2){
   const edge=riverBank(z,side,w);
   under(edge+side*(1.3+random()*5),z,2.6+random()*4.6);
   under(edge+side*(7+random()*14),z,6.4+random()*8.2);
 }
 for(let x=w.basin.leftX;x<w.basin.rightX;x+=2.6+random()*2.5){
   under(x,end+1+random()*4,4+random()*6);
   under(x,end+6+random()*8,8+random()*6);
 }
 for(let i=0;i<68;i++){
   const z=sz-32+random()*64;
   under(riverBank(z,-1,w)-13-random()*20,z,5+random()*9);
 }
 return items;
}
export function vegetationGroups(profile){
 return {keys:['anthurium_botany_01:'+(profile.shadow===2048?0:1),'fern_02:'+(profile.shadow===2048?0:1),'rock_moss_set_01:1','tree_stump_01:1']};
}

// Staggered buttresses, high lateral forks and low, spreading riverbank shrubs.
// All coordinates are local to a unit-height tree, including the vine anchors.
function crown(scope,high,lod,variant,bush){
 const near=lod===0,far=lod===2,seed=2941+variant*735+(bush?877:0);
 const rand=rng(seed),wood=surface(),tile=bush?3:variant%2;
 const leaf=crownSurface(tile,false,far),tips=crownSurface(tile,true,false);
 const creeper=crownSurface(2,true,false);
 const n=far?5:near?12:8,stem=[],radius=[],lean=rand()*tau;
 for(let i=0;i<=n;i++){
   const t=i/n;
   stem.push(vector(lean+.57*Math.sin(t*6),(.055+.03*variant)*t+.019*Math.sin(t*10),i?(bush?.58:.87)*t:-.044));
   radius.push((.0027+(bush?.012:.019)*(1-t)**.88)*(i===0?2.42:i===1?1.24:1));
 }
 limb(wood,stem,radius,near?(high?13:9):far?4:6);
 if(near&&!bush)for(let i=0;i<7;i++){
   const dir=i*tau/7+rand()*.45,reach=.089+.082*rand();
   limb(wood,[stem[1].clone().lerp(stem[2],rand()*.87),vector(dir,.033,.056),
     vector(dir+.13,reach*.51,.016),vector(dir+.26,reach,-.031)],[.014,.019,.012,.002],high?8:5);
 }
 const count=bush?(far?5:7):near?16:far?9:13;
 for(let i=0;i<count;i++){
   const t=i/(count-1),a=i*2.399+rand()*.73;
   const base=stem[Math.round(n*((bush?.16:.42)+t*(bush?.84:.58)))];
   const r=(bush?.39:.32)*(.69+.53*rand())*(1-.75*t**3);
   const elbow=base.clone().add(vector(a-.35+rand()*.3,r*.51,.048+.046*rand()));
   const end=elbow.clone().add(vector(a+.3,r*.51,(bush?.14:.088)*(.35+rand())));
   const radius=(bush?.009:.012)*(1-.61*t);
   const path=near?new T.CatmullRomCurve3([base,elbow,end]).getPoints(high?6:4):[base,elbow,end];
   limb(wood,path,path.map((_,j)=>.0012+radius*(1-j/(path.length-1))**1.29),near?(high?7:5):3);
   const forks=bush?(near?3:far?1:2):near?(high?9:6):far?(high?3:2):(high?5:4);
   const scale=(bush?.39:variant===1?.265:.239)*(1-.32*t*t);
   for(let j=0;j<forks;j++){
     const roll=rng(seed+Math.imul(i+1,58471)+Math.imul(j,37517));
     const dir=a+2.4*j,anchor=path[Math.round((.42+.58*roll())*(path.length-1))];
     const tip=j?anchor.clone().add(vector(dir,scale*(.34+.48*roll()),scale*(roll()-.23))):end;
     if(j){
       const mid=anchor.clone().lerp(tip,.5).add(vector(dir+.74,.085*scale,.014));
       if(near)limb(wood,[anchor,mid,tip],[radius*.47,radius*.28,.0007],4);
       else limb(wood,[anchor,tip],[radius*.32,.001],3);
     }
     const size=scale*(near?.65:far?1.21:.89)*(.76+.46*roll())*(high?1:1.12);
     for(let k=0;k<(high&&near?4:3);k++){
       const angle=dir+k*2.4+.64*roll(),lift=(k===0?.83:.23)+.72*roll()-.42;
       leaf.spray(tip,end,angle,size*(.83+.28*roll()),lift,roll);
     }
     if(near&&j<(bush?1:high?4:2)){
       const twig=tip.clone().add(vector(dir,scale*.92,scale*(roll()-.47)));
       limb(wood,[tip,twig],[.0023,.0005],4);
       const length=(bush?.055:.017)*(.78+.45*roll()),pairs=high?5:3;
       for(let k=0;k<pairs*2;k++){
         const pivot=tip.clone().lerp(twig,.15+.85*k/(pairs*2-1));
         tips.spray(pivot,tip,dir+(k%2?1:-1)*(.43+.82*roll()),length,roll()-.36,roll);
       }
     }
   }
   if(!bush&&!far&&i%(near?3:5)===0){
     const vine=rng(seed+827*i),drop=elbow.y*(.43+.47*vine()),steps=near?14:8;
     const strand=Array.from({length:steps+1},(_,j)=>
       elbow.clone().add(vector(a+j*.83,.008*Math.sin(j*.48),-drop*j/steps)));
     limb(wood,strand,strand.map((_,j)=>.0018-.00135*j/steps),near?5:3);
     for(let j=1;j<steps;j++){
       const center=strand[j].clone().add(vector(a+j*2.4,-.012,-.017));
       creeper.spray(strand[j],center,a+j*2.4,.009+.013*vine(),-.17-.62*vine(),vine);
     }
   }
 }
 return [wood.geometry(scope),leaf.geometry(scope),tips.geometry(scope),creeper.geometry(scope)];
}

// The rachis and individual leaflets share the same arch. Leaflets at the
// tip are shorter, more upright and closer to the direction of the rachis.
function palmGeometry(scope,high,near){
 const wood=surface(),blades=surface(),tip=[],rand=rng(9104);
 const head=new T.Vector3(.12,.72,0);
 limb(wood,[new T.Vector3(0,-.09,0),new T.Vector3(.033,.37,0),head],[.028,.019,.012],near?9:5);
 const count=near?(high?21:15):9,segments=near&&high?4:3;
 for(let i=0;i<(near?11:9);i++){
   const a=i*2.4+.51*rand(),rise=.24+.54*i/11+.16*rand(),length=.38+.22*rand();
   const bend=.56+.22*rand(),sweep=.46*rand()-.23,shade=.52+.43*rand();
   const arch=Array.from({length:count+1},(_,j)=>{
     const t=j/count;
     return head.clone().add(vector(a+sweep*t,t*length,rise*t-bend*t*t));
   });
   limb(wood,arch,arch.map((_,j)=>.006-.005*j/count),near?4:3);
   for(let j=2;j<=count;j++)for(const side of [-1,1]){
     const f=j/count,angle=a+side*(1.37-.93*f+.19*rand())+sweep*f;
     const len=(.054+.164*Math.sin(Math.PI*f))*(.68+.51*rand());
     const droop=.47+.52*rand(),twist=rand()-.5;
     for(let k=0;k<=segments;k++){
       const t=k/segments,middle=arch[j].clone().add(vector(angle+t*twist*.35,len*t,len*(.24*t-droop*t*t)));
       const width=(near?.012:.023)*(.024+.976*Math.sin(Math.PI*t)**.65);
       for(let e=-1;e<=1;e++){
         const point=middle.clone().add(vector(angle+Math.PI/2,e*width,width*(Math.abs(e)*.32+twist*e)));
         const color=new T.Color(e?0x305133:0x46672b).multiplyScalar(shade*(.55+.52*t+.19*f));
         const index=blades.vertex(point,e,t,color);
         if(k&&e>-1)blades.join(index,3);
         tip.push(t);
       }
     }
   }
 }
 const leaves=blades.geometry(scope);
 leaves.setAttribute('tip',new T.Float32BufferAttribute(tip,1));
 return [wood.geometry(scope),leaves];
}

export async function vegetation({assets,manifest,scope,profile,time},map=MAP,epiphytes=[]){
 const root=new T.Group(),m=new T.Object3D(),high=profile.shadow===2048;
 const random=rng(44771),[sx,,sz]=map.spawn.position,items=placements(map);
 const {card,blade,depths}=await crownMaterials(assets,scope,time,'amazon-confluence');
 card.color.setRGB(.84,.86,1.02);
 const [grain,blades]=await Promise.all(['bark','sedge'].map(id=>assets.texture('map-assets/summer-pond/'+id+'.ktx2')));
 for(const t of [grain,blades]){t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;}
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 const material=values=>scope.own(new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.91,...values}));
 const bark=material({map:grain,bumpMap:grain,bumpScale:.058});
 const small=material({envMapIntensity:.36}),sedge=material({map:blades,alphaTest:.34});
 wind(bark,time,.009);wind(small,time,.042,'blade');wind(sedge,time,.048,'sedge');
 let batches=0,instances=0;
 function batch(name,geo,mat,entries,shadow,green){
   if(!geo||!entries.length)return;
   const mesh=scope.own(new T.InstancedMesh(geo,mat,entries.length));
   mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.userData.leaf=green;
   entries.forEach(({x,y,z,rotation,height:h,spread,tint},i)=>{
     m.position.set(x,y,z);m.rotation.y=rotation;m.scale.set(h*spread,h,h*spread);m.updateMatrix();
     mesh.setMatrixAt(i,m.matrix);mesh.setColorAt(i,new T.Color(.67+.53*tint,.8+.35*tint,1.14-.51*tint));
   });
   if(depths.has(mat))mesh.customDepthMaterial=depths.get(mat);
   root.add(mesh);batches++;instances+=mesh.count;
 }
 const groups=new Map();
 for(const p of items.filter(o=>o.kind!=='fern')){
   const bush=p.kind==='bush';
   const lod=p.distance<15?0:p.distance<55?1:2;
   const variant=p.understory?0:Math.floor(random()*(bush?(lod===0?3:1):lod===2?2:3));
   const key=[p.kind,lod,variant].join('-');
   if(!groups.has(key))groups.set(key,{lod,variant,bush,entries:[]});
   groups.get(key).entries.push(p);
 }
 for(const [key,{lod,variant,bush,entries}] of groups){
   const [trunk,leaves,tips,vines]=crown(scope,high,lod,variant,bush);
   // View sectors cull the unseen reaches of the river while preserving
   // the same full silhouette for the reflected camera.
   const sectors=lod===0?1:lod===1?4:8;
   const parts=Array.from({length:sectors},()=>[]);
   for(const p of entries){
     const angle=Math.atan2(p.z-sz,p.x-sx);
     parts[Math.floor((angle/tau+1)*sectors)%sectors].push(p);
   }
   parts.forEach((part,i)=>{
     const name=key+'-'+i;
     batch('river-trunk-'+name,trunk,bark,part,lod===0,false);
     batch('river-crown-'+name,leaves,card,part,lod<2,true);
     batch('river-tips-'+name,tips,blade,part,true,true);
     batch('river-vines-'+name,vines,blade,part,lod===0,true);
   });
 }
 if(epiphytes.length){
   const rosette=crownSurface(2,false,false),seed=rng(5482),origin=new T.Vector3();
   for(let j=0;j<(high?5:3);j++)rosette.spray(origin,origin,j*2.4,.7+seed()*.33,.2+seed()*.86,seed);
   batch('epiphyte',rosette.geometry(scope),card,epiphytes,true,true);
   root.children.at(-1).layers.enable(1);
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
 // Consume the same placement stream on both tiers so the palms never
 // move when changing quality. Only the smallest ground blades thin out.
 for(let i=0;i<940;i++){
   const x=sx-random()*(map.decorations?7:15)+1,z=sz+random()*18-9,y=elevation(x,z,map);
   if(y<.02||(!map.decorations&&inPlatform(x,z,0,map)))continue;
   const h=(.085+.22*random())*(.77+.36*Math.sin(x+Math.sin(z*2)));
   const p={x,y,z,height:h,spread:1.27,tint:random(),rotation:random()*tau};
   if(high||i<520)ground.push(p);
 }
 // Sloping land beneath the first line of trunks. The lower sprays
 // emerge from a common root rather than a bare pedestal.
 const understory=[],fans=[],underRand=rng(map.decorations?312:555);
 for(let i=0;i<520;i++){
   const z=sz+(underRand()-.5)*53,d=.75+underRand()*19;
   const x=riverBank(z,-1,map.water)-d,y=elevation(x,z,map);
   const dist=Math.hypot(x-sx,z-sz);
   if(inPlatform(x,z,.43,map)||dist<3.8||y<.02)continue;
   const height=Math.min(dist*.21,.46+underRand()**1.3*3.58);
   if(inPlatform(x,z,1.35*height,map))continue;
   understory.push({x,y:y-.04,z,height,rotation:underRand()*tau,spread:.83+.45*underRand(),tint:underRand()});
 }
 for(let i=0;i<160;i++){
   const z=sz+(underRand()-.5)*29,x=riverBank(z,-1,map.water)-.36-underRand()*6.5;
   const y=elevation(x,z,map),dist=Math.hypot(x-sx,z-sz);
   if(inPlatform(x,z,.12,map)||dist<2.3||y<.03)continue;
   const height=Math.min(.12*dist,.17+.63*underRand());
   fans.push({x,y:y-.036,z,height,rotation:underRand()*tau,spread:.67+.41*underRand(),tint:underRand()});
 }
 for(const [label,solid,plants] of [['thicket',false,understory],['rosettes',true,fans]]){
   const cluster=crownSurface(solid?2:0,solid,false),origin=new T.Vector3();
   const count=solid?(high?13:9):(high?8:6);
   for(let i=0;i<count;i++){
     const rise=i%3===0?1.38:.41+.46*underRand();
     cluster.spray(origin,origin,i*2.4,.43+.36*underRand(),rise,underRand);
   }
   const geometry=cluster.geometry(scope);
   if(solid){
     const {color}=geometry.attributes;
     for(let i=0;i<color.count;i++)
       color.setXYZ(i,.37*color.getX(i),.49*color.getY(i),.78*color.getZ(i));
   }
   batch('river-'+label,geometry,solid?blade:card,plants,true,true);
 }
 const palms=[[],[]];
 for(let i=0;i<95;i++){
   const z=sz+(random()-.5)*104,side=i%3? -1:1,x=riverBank(z,side,map.water)+side*(.48+random()*4);
   if(inPlatform(x,z,.6,map))continue;
   const dist=Math.hypot(x-sx,z-sz);
   palms[dist<15?0:1].push({x,y:elevation(x,z,map),z,rotation:random()*tau,height:Math.min(dist*.32,1.5+random()*5),spread:1,tint:random()});
 }
 palms.forEach((plants,lod)=>{
   const [stems,fronds]=palmGeometry(scope,high,lod===0);
   batch('palm-stems-'+lod,stems,bark,plants,true,false);
   batch('palm-fronds-'+lod,fronds,blade,plants,true,true);
 });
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
