import * as T from '../../vendor/three.module.js';
import {surface,limb,crownSurface} from '../lake-woodland.js';
import {height,rng} from './config.js';

const vec=(x,y,z)=>new T.Vector3(x,y,z);
const offset=(p,a,w,h)=>p.clone().add(vec(Math.cos(a)*w,h,Math.sin(a)*w));
const tau=Math.PI*2;

// The three resolutions share every fork and rosette centre. Subdivide each
// span independently so reducing the number of rings never moves its joints.
function branch(wood,points,radii,sides,steps){
 const path=new T.CatmullRomCurve3(points),nodes=[],widths=[];
 for(let i=1;i<points.length;i++)for(let k=0;k<steps;k++){
   const t=k/steps;
   nodes.push(path.getPoint((i-1+t)/(points.length-1)));
   widths.push(T.MathUtils.lerp(radii[i-1],radii[i],t));
 }
 limb(wood,[...nodes,points.at(-1)],[...widths,radii.at(-1)],sides);
}

function roots(wood,base,stem,detail,seed,prop){
 const rand=rng(seed);
 for(let j=0;j<(prop?8:6);j++){
   const a=j*2.4+rand()*.45,span=.48+.46*rand();
   const start=base.clone().lerp(stem,prop?.48+.47*rand():.21+.17*rand());
   const knee=offset(base,a-.14,span*.41,0),toe=offset(base,a,span,0);
   knee.y=height(knee.x,knee.z)+(prop?.33:.09)+rand()*.075;
   toe.y=height(toe.x,toe.z)-.09;
   const elbow=offset(start.clone().lerp(knee,.57),a+.32,.08,prop?.093:-.04);
   branch(wood,[start,elbow,knee,toe],prop?[.061,.048,.038,.02]:[.13,.103,.069,.019],5+detail*2,1+detail);
 }
}

// Alternate fine ascending sprays with wind-swept, trailing outer tips.
function sheoak({wood,sprays,tips},side,detail){
 const seed=side>0?27319:11083,rand=rng(seed);
 const point=(x,y,z)=>vec(x*side,y,z);
 const x=side>0?4.86:4.64,z=side>0?21.8:21.55;
 const foot=point(x,height(x*side,z)-.16,z);
 const trunk=[foot,point(x-.08,1.12,z+.13),point(x-.29,2.05,z-.07),
   point(x-.21,2.71,z-.16),point(x-.48,3.37,z-.26),point(x-.46,4.14,z-.48),
   point(x-.89,4.93,z-.62),point(x-.83,5.73,z-.92),point(x-1.04,6.27,z-1.02)];
 const steps=detail+1;
 branch(wood,trunk,[.32,.201,.169,.141,.116,.087,.053,.03,.008],[7,11,15][detail],steps);
 roots(wood,foot,trunk[1],detail,seed+1,false);
 const wind=rng(seed+2),needles=rng(seed+3);
 const envelope={origin:trunk[6],radius:2.6,height:1.72};
 function cluster(p,a,w,tone){
   const center=offset(p,a,-.31*w,-.09*w);
   envelope.shade=tone*1.2;
   for(let j=0;j<(detail===2?4:3);j++){
     const dir=a+[.08,1.84,-1.42,2.81][j]+wind()*.42;
     const slope=[.39,-.28,.05,-.42][j]+wind()*.33;
     sprays.spray(p,center,dir,w*(.65+wind()*.35),slope,wind,envelope);
   }
   if(needles()<.42){
     const end=offset(p,a,.46*w,-.17*w);
     limb(wood,[p,end],[.007,.002],4);
     const count=detail===2?9:5;
     for(let i=0;i<count;i++){
       const stem=p.clone().lerp(end,.24+.76*i/(count-1));
       tips.spray(stem,p,a+(i%2?-1:1)*(.27+.74*needles()),.17+.14*needles(),-.49+needles()*.71,needles,envelope);
     }
   }
 }
 // Landward forks spread into the forest. Lower seaward limbs frame the bay.
 const limbs=[[2,6.33,4.56,22.68],[3,3.21,3.86,20.43],[3,5.89,3.77,19.43],
   [4,3.88,5.07,23.14],[4,6.44,5.51,21.11],[5,3.16,4.64,19.44],
   [5,5.08,5.72,18.74],[6,6.12,6.17,22.15],[6,2.76,5.72,21.62],
   [7,4.24,6.39,19.34],[7,2.93,6.18,20.07]];
 for(const [index,tx,ty,tz] of limbs){
   const p=trunk[index],end=point(tx+rand()*.39-.19,ty+rand()*.38-.2,tz+rand()*.52-.26);
   const a=Math.atan2(end.z-p.z,end.x-p.x),bend=(rand()-.5)*.66;
   const joints=[p,offset(p.clone().lerp(end,.28),a+1.57,bend,.17),
     offset(p.clone().lerp(end,.59),a+1.57,bend-.14,.08),
     offset(p.clone().lerp(end,.82),a+1.57,-bend*.35,.12),end];
   const radius=.1-index*.01;
   branch(wood,joints,[radius,radius*.76,radius*.43,radius*.21,.006],4+detail*2,steps);
   for(let k=0;k<5;k++){
     const b=a+(k%2?1:-1)*(.41+rand()*1.09);
     const start=joints[[1,2,2,3,4][k]],len=.38+rand()*.57;
     const tip=offset(start,b,len,rand()*.65-.28);
     const fork=offset(start.clone().lerp(tip,.52),b+.92,.11,.14);
     branch(wood,[start,fork,tip],[.021,.011,.003],4+detail,steps);
     const size=.53+rand()*.43,light=.67+rand()*.43;
     cluster(tip,b,size,light);
     cluster(fork,b-1.38,size*.91,light*.89);
     const lateral=offset(fork,b+1.42,.26+len*.29,.13);
     if(detail||k%2===0){
       limb(wood,[fork,lateral],[.009,.003],4);
       cluster(lateral,b+.73,size*.85,light);
     }
   }
 }
 for(let i=0;i<5;i++)cluster(trunk.at(-1),i*2.4,1.15,.97);
}

// Screw-pine leaves emerge in a spiral. Older leaves fold over, lose green
// pigment and form a short skirt, while new growth stays upright at the bud.
function rosette(blades,bud,scale,detail,seed){
 const rand=rng(seed),n=[31,69,106][detail],steps=[5,9,13][detail],columns=detail?3:2;
 for(let i=0;i<n;i++){
   const age=i/n,angle=2.39996*i+rand()*.29;
   const dry=age>.9;
   const length=scale*(.46+.71*Math.sin(age*2.73))*(.72+rand()*.56);
   const width=(.02+rand()*.017)*scale;
   const start=1.48-age*1.05+(rand()-.5)*.55;
   const bend=.22+age**1.6*2.05+rand()*.79;
   const turn=rand()*.88-.44,twist=rand()*1.8-.9;
   const lean=vec(.17*(seed%2?1:-1),0,.05);
   const mid=offset(bud,angle,.026+age*.045,.094-.2*age);
   const color=new T.Color().setHSL(dry?.073+rand()*.032:.178+rand()*.075,
     .38+rand()*.31,dry?.074+rand()*.087:.085+rand()*.142-.039*age);
   for(let j=0;j<=steps;j++){
     const t=j/steps,a=angle+turn*t,tilt=start-bend*t**1.28;
     if(j)mid.addScaledVector(vec(Math.cos(tilt)*Math.cos(a),Math.sin(tilt),Math.cos(tilt)*Math.sin(a)),length/steps);
     const half=width*(.68+.53*Math.sin(t*Math.PI))*(1-.89*t**3.1);
     const across=vec(-Math.sin(a),0,Math.cos(a));
     const up=vec(-Math.sin(tilt)*Math.cos(a),Math.cos(tilt),-Math.sin(tilt)*Math.sin(a));
     for(let k=0;k<columns;k++){
       const s=2*k/(columns-1)-1;
       const v=mid.clone().addScaledVector(lean,t*t).addScaledVector(across,s*half)
         .addScaledVector(up,half*(Math.abs(s)*.4+s*twist*(.6+t)));
       const tint=color.clone().multiplyScalar((.46+.68*t+.15*Math.sin(t*Math.PI))*(s===0?1.23:1+s*.15));
       const index=blades.vertex(v,s,t,tint);
       if(j&&k)blades.join(index,columns);
     }
   }
 }
}

function pandanus({wood,blades},side,detail){
 const seed=side===1?89237:10804,steps=detail+1;
 const point=(x,y,z)=>vec(side*x,y,z);
 const foot=point(5.02,height(side*5.02,20.98)-.13,20.98);
 const fork=point(4.81,1.19,20.84),upper=point(4.83,1.74,20.65);
 branch(wood,[foot,point(4.94,.64,21.03),fork,upper],[.205,.16,.14,.104],7+detail*3,steps);
 roots(wood,foot,fork,detail,seed,true);
 const heads=side>0?
   [[3.91,1.96,20.52,.93],[4.56,2.67,20.19,1.05],[5.39,2.26,20.71,.88]]:
   [[3.83,2.15,20.36,.84],[4.76,2.48,20.6,1.11],[5.43,1.88,20.18,.95]];
 heads.forEach(([x,y,z,scale],i)=>{
   const bud=point(x,y,z),start=i===0?fork:upper;
   const elbow=point(x*.64+4.84*.36,start.y+(y-start.y)*.29,z+.19);
   const neck=point(x+.055,y-Math.min(.32,(y-start.y)*.4),z+.04);
   // Old leaf bases form small ridges in the stem itself.
   const rings=[start,elbow,neck],radii=[.098,.082,.078];
   if(detail)for(let k=1;k<=5;k++){
     const t=k/6,r=.078+.031*t;
     rings.push(neck.clone().lerp(bud,t-.048),neck.clone().lerp(bud,t));
     radii.push(r+.005,r);
   }
   branch(wood,[...rings,bud],[...radii,.115],6+detail*3,steps);
   rosette(blades,bud,scale,detail,seed+i*31);
 });
}

// UV runs from -1 to 1 across the folded blade, and 0 to 1 along its length.
// Fade the fine parallel fibres below pixel resolution so they never flicker.
function bladeMaterial(scope,green){
 // Capture wind before the shared scene wraps each material with atmosphere.
 const mat=scope.own(green.clone()),wind=green.onBeforeCompile;
 mat.roughness=.66;
 mat.onBeforeCompile=shader=>{
   wind.call(mat,shader);
   shader.vertexShader='varying vec2 bladeUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nbladeUV=uv;');
   shader.fragmentShader='varying vec2 bladeUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float u=bladeUV.x,t=bladeUV.y;
     float rib=1.-smoothstep(.01,.115,abs(u));
     float fibre=sin(24.*u+sin(5.*t))*.12+sin(67.*u+t)*.08;
     float detail=1.-smoothstep(.045,.32,fwidth(u));
     diffuseColor.rgb*=1.+.27*rib+fibre*detail;
     float edge=smoothstep(.83,1.,abs(u));
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.52,1.12,.67),edge);
   `);
 };
 return mat;
}

export function shorelineTrees(scope,root,detail,bark,{card,blade,depths},green){
 const parts={wood:surface(),sprays:crownSurface(2,false,false),tips:crownSurface(1,true,false),blades:surface()};
 for(const side of [-1,1]){
   sheoak(parts,side,detail);
   pandanus(parts,side,detail);
 }
 for(const [key,material,name] of [['wood',bark,'shore-branches'],['sprays',card,'sheoak-canopy'],['tips',blade,'sheoak-tips'],['blades',detail?bladeMaterial(scope,green):green,'shore-rosettes']]){
   const mesh=new T.Mesh(parts[key].geometry(scope),material);
   mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.leaf=key!=='wood';
   if(depths.has(material))mesh.customDepthMaterial=depths.get(material);
   root.add(mesh);
 }
}
