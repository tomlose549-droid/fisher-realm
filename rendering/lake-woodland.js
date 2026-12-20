import * as T from '../vendor/three.module.js';
import {elevation,rng,MAP} from './config.js';
import {shorelinePoint} from '../maps/summer-pond.js';
import {meadowLayout} from './lake-meadow.js';

const TAU=Math.PI*2;
const point=(...p)=>new T.Vector3(...p);
const radial=(a,r,y)=>point(Math.cos(a)*r,y,Math.sin(a)*r);

// Three layers of trees and an uneven low fringe. The shallow opening on the
// opposite shore keeps the setting sun clear without cutting a slot in the trees.
export function woodlandLayout(){
 const random=rng(7729),trees=[];
 function add(x,z,height,kind){
   const distance=Math.hypot(x,z-MAP.spawn.position[2]);
   const lod=distance<15?0:distance<55?1:2;
   trees.push({x,z,y:elevation(x,z),height,kind,lod,variant:Math.floor(random()*3),
     rotation:TAU*random(),spread:.76+.49*random(),tint:random()});
 }
 for(const [n,lo,hi,size] of [[92,1.82,2.48,16],[72,1.38,1.8,11],[39,1.08,1.33,8]]){
   for(let i=0;i<n;i++){
     const a=TAU*(i+random())/n;
     const [x,,z]=shorelinePoint(a,lo+random()*(hi-lo));
     if(z>19&&z<50&&Math.abs(x)<16)continue;
     const gap=z<0?Math.exp(-(((x+6)/19)**2)):0;
     const h=size*(.66+.67*random())*(1-.72*gap)*(.91+.29*Math.sin(a*13));
     add(x,z,h,random()<.37?1:random()<.35?2:0);
   }
 }
 // Additional irregular far-bank crowns close the visible gaps while
 // preserving a lower skyline around the setting sun.
 for(let i=0;i<105;i++){
   const a=Math.PI+(i+random())/105*Math.PI;
   const [x,,z]=shorelinePoint(a,1.27+random()*.58);
   const opening=Math.exp(-(((x+6)/15)**2));
   add(x,z,(5+random()*7)*(1-.48*opening),random()<.35?1:0);
 }
 for(const [x,z,h,k] of [[-8,36,11,0],[7.7,37,13,1],[-15,31,10,2],[14,33,12,0],
   [-4,43,12,2],[4,48,14,0],[-12,46,16,1],[14,44,14,2]])add(x,z,h,k);
 for(let i=0;i<310;i++){
   const a=TAU*random(),[x,,z]=shorelinePoint(a,1.027+random()**2*.29);
   if(z>21&&Math.abs(x)<12)continue;
   add(x,z,(1.6+random()*3.6)*(.74+.28*Math.cos(a*19)),3);
 }
 // Behind the station the shoreline bends away, so fill the forest floor
 // independently of the radial strips and leave both chair sightlines clear.
 for(let i=0;i<175;i++){
   const x=(random()-.5)*52,z=34+random()**1.3*23;
   if(Math.hypot(x,z-32)<5)continue;
   add(x,z,Math.min((z-32)*.32,.5+random()**1.5*4.8),3);
 }
 // Close the gap between the meadow and the tree line beyond the right seat.
 for(let i=0;i<42;i++)add(18+random()*12,30+random()*14,2.7+random()*4,3);
 // Two staggered runs of saplings hide the exposed edge of the terrain
 // behind the grove. Leave the near meadow and chair approaches open.
 for(let i=0;i<52;i++)add((i%26-13)*2.1+random(),51+random()*6,4.1+random()*4,i%3?3:0);
 for(let i=0;i<28;i++)add((i%14-7)*1.53+random(),48+random()*3,1.5+random()*1.8,3);
 for(let i=0;i<96;i++){
   const [x,,z]=shorelinePoint(Math.PI+(i+random())/96*Math.PI,1.12+random()*.12);
   add(x,z,2.7+random()*2.9,3);
 }
 return trees;
}

export function surface(){
 const p=[],uv=[],colors=[],indices=[];
 return {
   vertex(v,u,w,c){
     const index=p.length/3;
     p.push(v.x,v.y,v.z);uv.push(u,w);colors.push(c.r,c.g,c.b);return index;
   },
   join(i,n){indices.push(i-n-1,i-n,i,i-n-1,i,i-1);},
   geometry(scope){
     const g=scope.own(new T.BufferGeometry());
     for(const [name,a,size] of [['position',p,3],['uv',uv,2],['color',colors,3]])
       g.setAttribute(name,new T.Float32BufferAttribute(a,size));
     g.setIndex(indices);g.computeVertexNormals();return g;
   }
 };
}

// Curved tapered limbs. Each fork originates on the centre line of its parent.
export function limb(dst,nodes,radii,sides){
 let axis=point(1,0,0);
 for(let i=0;i<nodes.length;i++){
   const dir=nodes[Math.min(i+1,nodes.length-1)].clone().sub(nodes[Math.max(i-1,0)]).normalize();
   const across=dir.clone().cross(axis).normalize();
   axis=across.clone().cross(dir).normalize();
   for(let j=0;j<=sides;j++){
     const t=j/sides,a=t*TAU,r=radii[i]*(1+.07*Math.sin(a*5+i*.6));
     const pos=nodes[i].clone().addScaledVector(axis,r*Math.cos(a)).addScaledVector(across,r*Math.sin(a));
     const c=new T.Color(.92,.92,.89).multiplyScalar((i===0?.46:.86)+.13*Math.sin(9*a+i*.25));
     const k=dst.vertex(pos,t,i*.86,c);
     if(i&&j)dst.join(k,sides+1);
   }
 }
}

// The boughs bend away from the branch and fold down at the tips. Their bases
// match the four atlas stem positions in UV space. No camera tracking.
export function foliage(dst,start,a,width,height,tile,tone,segments,tilt,anchor){
 const rootU=anchor?.[0]??[.185,.19,.14,.13][tile],rootV=anchor?.[1]??[.045,.028,.065,.065][tile];
 const base=new T.Color(.73,.88,1.01).multiplyScalar(tone);
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
   const u=i/segments,v=j/segments,x=u-rootU,y=v-rootV;
   const s=x+tilt*y;
   const p=start.clone().add(radial(a,width*s,height*(y-.23*x*x-tilt*x)));
   p.add(radial(a+Math.PI/2,width*(.49*x*(1-x)+.17*y*y),0));
   const k=dst.vertex(p,(tile%2+.008+u*.984)*.5,((tile>>1)+.992-v*.984)*.5,
     base.clone().multiplyScalar(.48+.73*v));
   if(i&&j)dst.join(k,segments+1);
 }
}

// In tree-local coordinates. A spray's ridge follows its stem. The narrower
// top and bottom rows match the silhouette in build-lake-leaves.py.
const crownRows=[[0,.13],[.31,1],[.69,1],[1,.48]];
const distantRows=[[0,.36],[.49,1],[1,.74]];
const bladeRows=[[0,.04],[.31,.87],[.59,1],[.82,.64],[1,.015]];
const clamp01=x=>Math.max(0,Math.min(1,x));
export function crownSurface(kind,solid,far,warp=null){
 const dst=surface(),directions=[],tips=[];
 const rows=solid?bladeRows:far?distantRows:crownRows;
 function spray(base,center,angle,size,rise,random,envelope=null){
   const side=radial(angle+Math.PI/2,1,0),axis=radial(angle,1,0);
   const width=solid?[.47,.14,.21,.53][kind]:[1,.86,.68,1.07][kind];
   // World-space branches and ten-metre specimens supply a local crown
   // envelope. Unit-sized instances keep the original tree coordinates.
   const origin=envelope?.origin??point(0,kind===3?.42:.63,0);
   const radiusXZ=envelope?.radius??(kind===1?.23:.4);
   const radiusY=envelope?.height??.8;
   const roll=(random()-.5)*1.46,bow=.13+.16*random(),curl=(random()-.5)*.39;
   const old=random()<(far?.003:.012),hue=.89+random()*.20;
   for(let j=0;j<rows.length;j++){
     const [t,w]=rows[j];
     for(let k=-1;k<=1;k++){
       const u=k*w*.5,lateral=u*size*width;
       const pos=base.clone().addScaledVector(axis,size*t)
         .addScaledVector(side,lateral+size*curl*t*t);
       pos.y+=size*(rise*t+bow*Math.sin(t*Math.PI)-.17*t*t)+
         lateral*roll*(.7+.54*t)+Math.abs(lateral)*.31;
       if(warp)warp(pos);
       const local=pos.clone().sub(center),radius=local.length();
       const broad=pos.clone().sub(origin);
       // Account for the main stem, lower crown and the inside of each fork.
       const sky=envelope?clamp01(.52+.5*broad.y/radiusY):clamp01((pos.y-(kind===3?.03:.2))*1.26);
       const edge=clamp01(Math.hypot(broad.x,broad.z)/radiusXZ);
       const exposed=clamp01(.41*sky+.39*edge+.31*clamp01(radius/size)+.11*t-.13);
       const ao=.37+.63*exposed;
       const tint=new T.Color(.53,.68,.81).lerp(new T.Color(1.29,1.07,.73),exposed);
       tint.r*=hue;
       if(old)tint.multiply(new T.Color(1.69,.83,.54));
       if(solid)tint.multiply(new T.Color(k===0?0x779444:0x597937));
       const i=dst.vertex(pos,solid?k:(kind%2+.5+u)*.5,solid?t:((kind>>1)+.045+.91*t)*.5,
         tint.multiplyScalar(ao*(envelope?.shade??1)));
       if(j&&k>-1)dst.join(i,3);
       // Blend a local envelope with the wider canopy at fork junctions.
       broad.normalize();
       if(radius<1e-6)local.copy(broad);
       const dir=local.normalize().lerp(broad,far?.58:.42);
       dir.y+=(far?.17:.08)+.23*sky;
       dir.normalize();
       directions.push(dir.x,dir.y,dir.z);tips.push(t);
     }
   }
 }
 function geometry(scope){
   if(!tips.length)return null;
   const g=dst.geometry(scope),normal=g.attributes.normal;
   const v=point(),dir=point();
   for(let i=0;i<normal.count;i++){
     v.fromBufferAttribute(normal,i);dir.fromArray(directions,i*3);
     if(v.dot(dir)<0)v.negate();
     v.lerp(dir,solid?.65:.73+.12*tips[i]).normalize();
     normal.setXYZ(i,v.x,v.y,v.z);
   }
   g.setAttribute('tip',new T.Float32BufferAttribute(tips,1));
   return g;
 }
 return {spray,geometry};
}

function grow(kind,variant,lod,high,scope){
 const near=lod===0,far=lod===2,shrub=kind===3,cypress=kind===1,willow=kind===2;
 const wood=surface(),sprays=crownSurface(kind,false,far),blades=crownSurface(kind,true,false);
 const seed=10031+kind*769+variant*331,random=rng(seed);
 const n=shrub?5:12,sway=(cypress?.023:.055)+random()*.072,lean=random()*TAU;
 const trunk=[],radii=[];
 for(let i=0;i<=n;i++){
   const t=i/n;
   trunk.push(radial(lean+.53*Math.sin(t*5),sway*t+.014*Math.sin(t*10),t*(shrub?.62:.88)-(i?0:.045)));
   radii.push(((shrub?.014:.023)*(1-t)**.85+.002)*(i===0?1.95:i===1?1.22:1));
 }
 limb(wood,trunk,radii,near?(high?16:10):far?4:7);
 if(near&&!shrub)for(let i=0;i<8;i++){
   const a=i*TAU/8+.32*random(),reach=.084+random()*.128;
   const centre=trunk[1].clone().lerp(trunk[2],random()*.8);
   limb(wood,[centre,radial(a,.032,.033),radial(a+.17,.052,.01),
     radial(a+.27,reach*.74,.004),radial(a+.23,reach,-.016)],[.011,.014,.011,.006,.002],high?8:5);
 }
 const count=shrub?(far?5:7):cypress?18:14;
 for(let i=0;i<count;i++){
   // Separate streams keep the skeleton unchanged when omitting fine detail.
   const forkSeed=seed+Math.imul(i+1,72133),t=i/(count-1);
   const a=i*2.399+random()*.94;
   const base=trunk[Math.round(n*(1-(1-t)*(shrub?.86:cypress?.81:.73)))];
   const reach=(.65+random()*.57)*(shrub?.31:cypress?.153:.284)*(1-.88*t**(cypress?1.3:3));
   const end=base.clone().add(radial(a,reach,(shrub?.11:.045)+random()*(cypress?.054:.112)));
   const elbow=base.clone().add(radial(a-.49+.48*random(),reach*.53,.026+random()*.052));
   const radius=(shrub?.009:.012)*(1-.57*t);
   let path;
   if(near){
     const curve=new T.CatmullRomCurve3([base,elbow,end]),steps=high?6:4;
     path=curve.getPoints(steps);
     limb(wood,path,path.map((_,j)=>.0016+radius*(1-j/steps)**1.4),high?7:5);
   }else limb(wood,[base,elbow,end],[radius,.56*radius,.002],far?3:4);
   const forks=shrub?(near?3:far?2:3):near?(high?9:6):far?(high?5:4):high?6:4;
   const scale=(shrub?.344:cypress?.179:.222)*(1-.34*t*t);
   for(let j=0;j<forks;j++){
     const rand=rng(forkSeed+Math.imul(j,100003));
     const dir=a+j*2.4;
     const pos=.18+.81*rand();
     const origin=near?path[Math.round((.31+pos*.69)*(path.length-1))]:elbow.clone().lerp(end,pos);
     const tip=j?origin.clone().add(radial(dir,scale*(.45+.45*rand()),scale*(rand()*1.24-.32))):end;
     if(j&&near){
       const joint=origin.clone().lerp(tip,.47).add(radial(dir+.94,scale*.103,.012));
       limb(wood,[origin,joint,tip],[radius*.38,radius*.21,.00076],4);
     }else if(j)limb(wood,[origin,tip],[radius*(far?.26:.36),.001],3);
     const size=scale*(far?.84:near?.615:.77)*(.77+.41*rand())*(high?1:1.09);
     const cards=near&&high?4:3;
     for(let k=0;k<cards;k++){
       const angle=dir+k*2.4+.62*rand();
       let lift=(k===0?.72:.18)+rand()*.64-.39;
       if(willow&&k>0)lift-=.82;
       sprays.spray(tip,end,angle,size*(.85+.29*rand()),lift,rand);
     }
     if(near&&j<(shrub?1:high?4:2)){
       const twig=tip.clone().add(radial(dir,scale*.91,scale*(willow?-.51:.19)));
       limb(wood,[tip,twig],[.0022,.00042],4);
       const pairs=high?5:3;
       for(let k=0;k<pairs*2;k++){
         const stem=tip.clone().lerp(twig,.13+.87*k/(pairs*2-1));
         const length=(shrub?.032:.012)*(.74+.55*rand());
         blades.spray(stem,tip,dir+(k%2?1:-1)*(.48+.94*rand()),length,rand()-.34,rand);
       }
     }
   }
 }
 return [wood.geometry(scope),sprays.geometry(scope),blades.geometry(scope)];
}

export async function crownMaterials(assets,scope,time,folder='summer-pond'){
 const [color,normal,tissue]=await Promise.all(['crowns','crowns-normal','crowns-tissue'].map(name=>
   assets.texture('map-assets/'+folder+'/'+name+'.ktx2')));
 color.colorSpace=T.SRGBColorSpace;
 normal.colorSpace=tissue.colorSpace=T.NoColorSpace;
 for(const t of [color,normal,tissue])t.anisotropy=4;
 const options={side:T.DoubleSide,vertexColors:true,envMapIntensity:.38};
 const card=scope.own(new T.MeshStandardMaterial({...options,map:color,alphaTest:.31,
   normalMap:normal,normalScale:new T.Vector2(.48,.48),aoMap:tissue,aoMapIntensity:.57,
   roughnessMap:tissue,roughness:1}));
 const blade=scope.own(new T.MeshStandardMaterial({...options,roughness:.67}));
 const depths=new Map();
 function sway(shader){
   shader.uniforms.gustTime=time;
   shader.vertexShader='attribute float tip; uniform float gustTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     #if defined(USE_INSTANCING) && defined(TIDAL_TREE)
       float phase=dot(instanceMatrix[3].xz,vec2(.41,.29))+gustTime*1.24;
       transformed.x+=.032*tip*tip*sin(phase+position.x*.87+position.z);
       transformed.y+=.016*tip*sin(phase*1.87+position.x);
     #elif defined(USE_INSTANCING)
     float phase=dot(instanceMatrix[3].xz,vec2(.41,.29))+gustTime*1.24;
     transformed.x+=position.y*position.y*.009*(sin(phase)+.28*sin(phase*2.7+position.z*5.));
     transformed.y+=.00165*tip*tip*sin(phase*2.1+position.x*31.+position.z*17.);
     #else
       float phase=dot(position.xz,vec2(.52,.31))+gustTime*1.21;
       transformed.x+=.023*tip*tip*sin(phase);
       transformed.y+=.008*tip*sin(phase*2.3+position.z*1.7);
     #endif
   `);
 }
 for(const m of [card,blade]){
   const depth=scope.own(new T.MeshDepthMaterial({map:m.map,alphaTest:m.alphaTest,
     depthPacking:T.RGBADepthPacking,side:T.DoubleSide}));
   depth.onBeforeCompile=sway;
   depths.set(m,depth);
   m.customProgramCacheKey=()=> 'okeechobee-crown-v1';
   m.onBeforeCompile=shader=>{
     sway(shader);
     // Both faces share the outward crown normal. Texture RGB stores
     // fine-scale occlusion, roughness and transmission respectively.
     shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
       #include <normal_fragment_begin>
       normal*=faceDirection;
       #ifdef USE_NORMALMAP_TANGENTSPACE
         // Three has already built the tangent frame from the flipped normal.
         tbn[2]=normal;
         float detail=1.-.82*smoothstep(12.,54.,length(vViewPosition));
         tbn[0]*=detail;
         tbn[1]*=detail;
       #endif
     `
     ).replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       #ifdef USE_ROUGHNESSMAP
         roughnessFactor=.24+.73*roughnessFactor;
       #endif
     `).replace('#include <opaque_fragment>',`
       #ifdef USE_ROUGHNESSMAP
         float permeable=texture2D(roughnessMap,vRoughnessMapUv).b;
       #else
         float permeable=.55;
       #endif
       float through=pow(max(0.,dot(normalize(lakePos-cameraPosition),keyDir)),3.);
       // Radial normals can face away even on a front-facing triangle.
       // Limit grazing specular on the unlit side while retaining wet highlights.
       float facing=smoothstep(.0,.54,dot(normal,normalize(vViewPosition)));
       outgoingLight=totalDiffuse+totalSpecular*(.035+.42*facing);
       vec3 direct=daylight*(.07+.68*through)*vec3(1.14,1.,.51);
       // Diffuse skylight through the thin outer leaves in low sun or rain.
       vec3 scattered=mix(vec3(.045,.068,.117),vec3(.18,.155,.108),smoothstep(.0,.65,daylight));
       outgoingLight+=diffuseColor.rgb*permeable*(direct+scattered*(1.-daylight));
       #include <opaque_fragment>
     `);
   };
 }
 return {card,blade,depths};
}

// Folded undergrowth between the blades and in the distance. Suppress
// isolated seed heads where mip filtering would drop their thin stems.
function sedges(scope,high){
 const dst=surface(),columns=high?2:1;
 for(let i=0;i<2;i++){
   const a=i*1.83;
   for(let j=0;j<=1;j++)for(let k=0;k<=columns;k++){
     const u=k/columns,v=j,x=u-.5;
     const pos=radial(a,x*(1.06+v*.65),v*(1.21-.22*i)-.145);
     pos.add(radial(a+1.57,.68*x*x+.38*v-.1,0));
     const c=new T.Color(.34,.48,.41).multiplyScalar(.47+.57*v);
     const id=dst.vertex(pos,i?1-u:u,1-v,c);
     if(k&&j)dst.join(id,columns+1);
   }
 }
 const g=dst.geometry(scope);
 const normals=g.attributes.normal;
 for(let i=0;i<normals.count;i++){
   const n=point(normals.getX(i),.62,normals.getZ(i)).normalize();
   normals.setXYZ(i,n.x,n.y,n.z);
 }
 return g;
}

// Stagger individual roots across a patch. The low mat mixes broad creeping
// leaves and fresh shoots, whilst the taller grass arches and twists.
export function grassTuft(scope,high,tall,close=false){
 const random=rng(tall?29867:close?13447:5389),pos=[],colors=[],normals=[],uv=[],index=[];
 const count=tall?(high?15:10):close?(high?13:10):(high?11:8);
 for(let i=0;i<count;i++){
   const broad=!tall&&i%5===0;
   const a=i*2.4+.85*random(),twist=1.72*(random()-.5);
   const ground=radial(a,Math.sqrt(random())*(tall?.32:.61),-.125);
   const h=(.61+random()*.66)*(broad?.71:1);
   const reach=(.21+.76*random())*(tall?1:.71);
   const w=(.012+.017*random())*(broad?2.4:tall?1:1.36);
   const color=new T.Color().setHSL(broad?.24:.189+.05*random(),.54+random()*.19,.041+.067*random());
   if(i===3)color.set('#736032');
   const segments=tall||close?(high?4:3):2;
   for(let j=0;j<=segments;j++){
     const t=j/segments,dir=a+twist*t;
     const centre=ground.clone().add(radial(a+twist*.4*t,reach*t*(.19+.81*t),h*t*(1.55-.55*t)-reach*.51*t**3));
     const width=w*(broad?.18+.89*Math.sin(t*Math.PI):1-.64*t);
     const k=pos.length/3;
     for(const side of j===segments?[0]:[-1,1]){
       const v=centre.clone().add(radial(dir+Math.PI/2,side*width,side*twist*width*.57));
       const normal=radial(dir+side*.42,.7-.44*t,.87+.27*t).normalize();
       const c=color.clone().multiplyScalar((.22+.75*t)*(1+side*.22));
       uv.push(side,t);
       pos.push(v.x,v.y,v.z);colors.push(c.r,c.g,c.b);normals.push(normal.x,normal.y,normal.z);
     }
     if(j)index.push(k-2,k-1,k);
     if(j&&j<segments)index.push(k-1,k+1,k);
   }
 }
 const g=scope.own(new T.BufferGeometry());
 for(const [key,data] of [['position',pos],['color',colors],['normal',normals]])
   g.setAttribute(key,new T.Float32BufferAttribute(data,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);return g;
}

export function wind(material,time,amount,type='tree'){
 material.customProgramCacheKey=()=> 'lake-wind-'+amount+type;
 material.onBeforeCompile=shader=>{
   shader.uniforms.gustTime=time;
   // Both sides receive diffuse skylight from the top of the patch.
   if(type!=='tree')shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
     '#include <normal_fragment_begin>\nnormal*=faceDirection;');
   if(type==='sedge'){
     // The strip represents many leaves facing different directions.
     // Attenuate coherent specular flashes from its shared normal.
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
       outgoingLight=totalDiffuse+.17*totalSpecular;
       #include <opaque_fragment>
     `).replace('#include <alphatest_fragment>',`
       diffuseColor.a*=smoothstep(.28,.5,vMapUv.y+.05*sin(vMapUv.x*38.));
       #include <alphatest_fragment>
     `);
   }
   if(type==='blade'){
     shader.vertexShader='varying vec2 blade;\n'+shader.vertexShader.replace('#include <uv_vertex>',
       '#include <uv_vertex>\nblade=uv;');
     shader.fragmentShader='varying vec2 blade;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       float ridge=abs(blade.x);
       float vein=1.-smoothstep(.02,.13+fwidth(ridge),ridge);
       diffuseColor.rgb*=.84+.21*vein+.07*cos(19.*ridge);
       diffuseColor.rgb*=mix(vec3(.84,.96,.72),vec3(1.05,1.,.87),blade.y);
     `);
   }
   shader.vertexShader='uniform float gustTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float phase=dot(instanceMatrix[3].xz,vec2(.41,.29))+gustTime*1.24;
    transformed.x+=position.y*position.y*${amount}*(sin(phase)+.28*sin(phase*2.7+position.z*5.));
   `);
 };
}

export async function plantWoodland(root,assets,scope,profile,time,foreground){
 const {card,blade,depths}=await crownMaterials(assets,scope,time);
 const base={vertexColors:true,side:T.DoubleSide,roughness:.92};
 const grain=await assets.texture('map-assets/summer-pond/bark.ktx2');
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.colorSpace=T.SRGBColorSpace;grain.anisotropy=4;grain.repeat.set(1,.64);
 const bark=scope.own(new T.MeshStandardMaterial({...base,map:grain,bumpMap:grain,bumpScale:.05}));
 const blades=await assets.texture('map-assets/summer-pond/sedge.ktx2');
 blades.colorSpace=T.SRGBColorSpace;blades.anisotropy=4;
 const grass=scope.own(new T.MeshStandardMaterial({...base,map:blades,alphaTest:.29,envMapIntensity:.46}));
 const tuftMaterial=scope.own(new T.MeshStandardMaterial({...base,roughness:.98,envMapIntensity:.24}));
 const high=profile.shadow===2048;
 wind(bark,time,.009);wind(grass,time,.038,'sedge');wind(tuftMaterial,time,.038,'blade');
 const m=new T.Object3D(),groups=new Map();
 let instances=0,batches=0;
 function batch(name,geometry,mat,entries,shadow){
   const inst=scope.own(new T.InstancedMesh(geometry,mat,entries.length));
   inst.name=name;inst.castShadow=shadow;inst.receiveShadow=true;
   entries.forEach(({x,y,z,rotation,height,spread,tint},i)=>{
     m.position.set(x,y,z);m.rotation.y=rotation;m.scale.set(spread*height,height,spread*height);
     m.updateMatrix();inst.setMatrixAt(i,m.matrix);
     inst.setColorAt(i,new T.Color(.73+tint*.53,.81+tint*.35,1.23-tint*.56));
   });
   if(depths.has(mat))inst.customDepthMaterial=depths.get(mat);
   root.add(inst);instances+=entries.length;batches++;
 }
 const layout=woodlandLayout();
 for(const tree of layout){
   if(tree.kind===3&&tree.lod>0)tree.variant=0;
   const key=tree.kind+'-'+tree.variant+'-'+tree.lod;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(tree);
 }
 for(const [key,entries] of groups){
   const {kind,variant,lod}=entries[0];
   const [wood,crown,tips]=grow(kind,variant,lod,high,scope);
   // Split large rings into view sectors so the back bank can be culled
   // without allocating another copy of the tree or affecting reflections.
   const sectors=lod===0||entries.length<10?1:kind===3?8:4;
   const parts=Array.from({length:sectors},()=>[]);
   for(const entry of entries){
     const a=Math.atan2(entry.z-MAP.spawn.position[2],entry.x);
     parts[Math.floor((a/TAU+1)*sectors)%sectors].push(entry);
   }
   parts.forEach((part,index)=>{
     if(!part.length)return;
     const group=key+'-'+index;
     batch('lake-bark-'+group,wood,bark,part,lod===0);
     batch('lake-leaves-'+group,crown,card,part,lod===0);
     if(tips)batch('lake-leaves-tip-'+group,tips,blade,part,true);
   });
 }
 const meadow=meadowLayout(high,foreground);
 batch('lake-leaves-sedges',sedges(scope,high),grass,meadow.fringe,false);
 const near=[],mid=[];
 for(const plant of meadow.short)
   (Math.hypot(plant.x,plant.z-MAP.spawn.position[2])<3.45?near:mid).push(plant);
 batch('lake-leaves-tuft-near',grassTuft(scope,high,false,true),tuftMaterial,near,false);
 batch('lake-leaves-tuft-mid',grassTuft(scope,high,false),tuftMaterial,mid,false);
 batch('lake-leaves-tuft-long',grassTuft(scope,high,true),tuftMaterial,meadow.long,false);
 return {trees:layout.filter(t=>t.kind!==3).length,batches,instances,meadow};
}
