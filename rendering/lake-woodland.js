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
   const lod=distance<23?0:distance<55?1:2;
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

function grow(kind,variant,lod,high,scope){
 const wood=surface(),leaves=surface(),random=rng(10031+kind*769+variant*331);
 const shrub=kind===3,cypress=kind===1,willow=kind===2;
 const detail=Math.min(2,lod+(high?0:1)+(shrub?1:0));
 const sides=shrub?3:[18,10,5][detail],n=shrub?4:cypress?12:8;
 const sway=.06+random()*.135,lean=random()*TAU;
 const trunk=[],radii=[];
 for(let i=0;i<=n;i++){
   const t=i/n;
   trunk.push(radial(lean+.48*Math.sin(t*6),sway*t+Math.sin(t*11)*.014,t*.9-(i===0?.042:0)));
   radii.push((.018*(1-t)**.83+.002)*(i===0?2.65:i===1?1.6:1)*(cypress?.8:1));
 }
 limb(wood,trunk,radii,sides);
 if(!shrub&&lod===0)for(let i=0;i<8;i++){
   const a=i*TAU/8+.32*random(),reach=.084+random()*.128;
   const centre=trunk[1].clone().lerp(trunk[2],random()*.8);
   limb(wood,[centre,radial(a,.032,.033),radial(a+.17,.052,.01),
     radial(a+.27,reach*.74,.004),radial(a+.23,reach,-.016)],[.011,.014,.011,.006,.002],8);
 }
 // Cover the leader even when the last lateral branch is viewed edge on.
 for(let i=0;i<3;i++)foliage(leaves,trunk[n-1],i*TAU/3,.18,.19,kind,.95,detail===2?1:2,-.18);
 const count=shrub?6:cypress?17:14;
 for(let i=0;i<count;i++){
   const a=i*2.399+random()*.9,t=i/count;
   const base=trunk[Math.floor(n*((shrub?.03:cypress?.19:.24)+t*(shrub?.86:cypress?.78:.68)))];
   const reach=(.63+random()*.52)*(cypress?.13*(1-.75*t):shrub?.28:(willow?.29:.32)*(1-.76*t*t));
   const rise=shrub?.05:cypress?.046:.048+.12*random();
   const elbow=base.clone().add(radial(a-.42,reach*.45,rise*(.5+.32*Math.cos(a*7))));
   const end=base.clone().add(radial(a,reach,rise));
   const radius=shrub?.01:cypress?.005:.009;
   if(lod===0&&!shrub){
     const fork=elbow.clone().add(radial(a-.7,reach*.42,.09));
     limb(wood,[elbow,elbow.clone().lerp(fork,.55).add(radial(a,.017,0)),fork],[.005,.003,.001],6);
     foliage(leaves,fork,a-.68,.235,.156,kind,.8,3,-.1);
   }
   if(lod===0&&!shrub){
     const curve=new T.CatmullRomCurve3([base,base.clone().lerp(elbow,.46).add(radial(a-.84,.022,.019)),elbow,
       elbow.clone().lerp(end,.52).add(radial(a+1,.014,.008)),end]);
     const path=curve.getPoints(high?10:6);
     limb(wood,path,path.map((_,j)=>.0015+radius*(1-j/(path.length-1))**1.6),high?8:5);
     const sprig=path[Math.floor(path.length*.4)];
     foliage(leaves,sprig,a+.84,.152,.096,kind,.68,2,.27);
   }else limb(wood,[base,elbow,end],[radius,radius*.58,.002],shrub||detail===2?3:5);
   const w=(cypress?.246:shrub?.78:.364)*(.76+.38*random())*(1-.43*t*t);
   const h=Math.max(.1,Math.min(1.06-end.y,w*(willow?.74:.53+random()*.29)));
   const tone=(.49+.53*t)*(.8+.41*random());
   foliage(leaves,end,a,w,h,kind,tone,detail===2?1:3,willow?.28:random()*.22);
   if(!shrub||detail<2){
     foliage(leaves,elbow,a+1.12,w*.95,h*1.1,kind,tone*.86,detail===2?1:2,-.18);
     if(lod<2&&!shrub)foliage(leaves,end,a-1.45,w*.83,h*.78,kind,tone,2,.14);
   }
 }
 return [wood.geometry(scope),leaves.geometry(scope)];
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
 const atlas=await assets.texture('map-assets/summer-pond/boughs.ktx2');
 atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
 const base={vertexColors:true,side:T.DoubleSide,roughness:.92};
 const grain=await assets.texture('map-assets/summer-pond/bark.ktx2');
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.colorSpace=T.SRGBColorSpace;grain.anisotropy=4;grain.repeat.set(1,.64);
 const bark=scope.own(new T.MeshStandardMaterial({...base,map:grain,bumpMap:grain,bumpScale:.05}));
 const leaf=scope.own(new T.MeshStandardMaterial({...base,map:atlas,alphaTest:.38}));
 const blades=await assets.texture('map-assets/summer-pond/sedge.ktx2');
 blades.colorSpace=T.SRGBColorSpace;blades.anisotropy=4;
 const grass=scope.own(new T.MeshStandardMaterial({...base,map:blades,alphaTest:.29,envMapIntensity:.46}));
 const tuftMaterial=scope.own(new T.MeshStandardMaterial({...base,roughness:.98,envMapIntensity:.24}));
 const high=profile.shadow===2048;
 wind(leaf,time,.009);wind(bark,time,.009);wind(grass,time,.038,'sedge');wind(tuftMaterial,time,.038,'blade');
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
   root.add(inst);instances+=entries.length;batches++;
 }
 const layout=woodlandLayout();
 for(const tree of layout){
   if(tree.kind===3){
     tree.variant=0;
     // Both distant shrub groups use the same geometry and shadow policy.
     if(tree.lod===2)tree.lod=1;
   }
   const key=tree.kind+'-'+tree.variant+'-'+tree.lod;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(tree);
 }
 for(const [key,entries] of groups){
   const {kind,variant,lod}=entries[0];
   const [wood,crown]=grow(kind,variant,lod,high,scope);
   batch('lake-bark-'+key,wood,bark,entries,lod===0);
   batch('lake-leaves-'+key,crown,leaf,entries,lod===0);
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
