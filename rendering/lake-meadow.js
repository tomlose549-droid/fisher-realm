import * as T from '../vendor/three.module.js';
import {MAP,CHAIRS,elevation,rng} from './config.js';
import {shorelinePoint} from '../maps/summer-pond.js';

const tau=2*Math.PI;
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const [,,station]=MAP.spawn.position;

// One continuous field for turf, exposed soil and rooted vegetation. The
// paths meander between the seats and fade into the surrounding meadow.
export function coverAt(x,z){
 const u=Math.abs(x),v=z-station;
 const patch=.5+.19*Math.sin(2*x+Math.sin(3*z))+.15*Math.cos(2.4*z+x)
   +.13*Math.sin(5*x-4*z)+.08*Math.sin(11*z+7*x)+.05*Math.cos(24*x-17*z);
 const trail=Math.abs(v+.26*u-.35*Math.sin(x*1.24)-.16*Math.cos(2*x));
 const lane=smooth(.015,.84,trail+.72*(patch-.5))+smooth(9,11,u);
 const cast=smooth(.19,1.16,u+patch*.62+.18*Math.sin(3*z))+smooth(-.55,.4,v);
 const seats=Math.min(...CHAIRS.map(c=>Math.hypot(x-c.x,z-c.z)));
 return Math.min(1,lane,cast,smooth(.57,1.44,seats)) * smooth(.03,.86,patch+.23);
}

export function meadowLayout(high,foreground){
 const short=[],long=[],fringe=[],random=rng(7623);
 const add=(arr,x,z,h,spread,tint,rotation)=>arr.push({
   x,z,y:elevation(x,z),rotation,height:h,spread,tint
 });
 // The same samples survive in both tiers. Density falls with projected
 // size, whilst the clump footprint increases to fill the space between.
 for(let i=0;i<5900;i++){
   const a=random()*tau,d=.68+random()**.86*12.4;
   const x=Math.cos(a)*d,z=station+Math.sin(a)*d,y=elevation(x,z);
   const cover=coverAt(x,z),strength=cover*smooth(.015,.24,y);
   const roll=random(),size=random(),tone=random(),turn=random()*tau;
   const stand=random(),keep=random();
   if(y<.025||roll>strength*(1-.88*smooth(4,12,d))||(!high&&keep>.82))continue;
   const wet=1-smooth(.23,.46,y);
   const tall=stand<.09+.25*wet+.15*smooth(3,7,d);
   const h=(.55+.65*size)*(.55+.51*cover)*(tall?.35:.15)*(.88+.36*smooth(2,7,d));
   add(tall?long:short,x,z,h,(tall?.9:1.43)*(.86+.42*tone),tone,turn);
 }
 // Small colonies around the anchor plants extend the wet shore onto land.
 for(const site of foreground){
   long.push({...site,spread:.96,tint:site.variant/3});
   for(let i=0;i<23;i++){
     const a=random()*tau,r=random()*.91;
     const x=site.x+Math.cos(a)*r,z=site.z+Math.sin(a)*r;
     if(elevation(x,z)<.055||coverAt(x,z)<.25)continue;
     add(i%4?short:long,x,z,site.height*(1-.62*r)*(.35+.59*random()),1.1,random(),a);
   }
 }
 // Broken stands at the waterline, plus a staggered second layer inland.
 for(let i=0;i<440;i++){
   const a=tau*random(),bank=i<295;
   const height=(.62+.32*Math.cos(a*17)+.36*random())*(bank?.92:1.28);
   for(let j=0;j<8;j++){
     const [x,,z]=shorelinePoint(a+random()*.083,1.015+random()**1.5*(bank?.075:.31));
     const d=Math.hypot(x,z-station),h=height*(.47+.79*random());
     const tint=random(),rotation=random()*tau;
     if(d<5||(!high&&j>5))continue;
     const fade=smooth(5,16,d);
     if(d<14&&coverAt(x,z)<.28)continue;
     add(fringe,x,z,h*(.44+.71*fade),1.1+.41*fade,tint,rotation);
   }
 }
 for(let i=0;i<1180;i++){
   const x=(random()-.5)*40,z=28+random()*22,d=Math.hypot(x,z-station);
   if(d<4.8||coverAt(x,z)<.28||elevation(x,z)<.045)continue;
   const h=(.25+.62*random())*(.6+.67*smooth(6,17,d)),turn=random()*tau,tint=random();
   if(high||i%4)add(fringe,x,z,h,1.42,tint,turn);
 }
 // A softer, lower inner mass around the taller blades. Keep the closest
 // metre entirely geometric, especially when looking straight down.
 for(const plant of [...short,...long]){
   const {x,z,height,spread,rotation,tint}=plant,d=Math.hypot(x,z-station);
   if(d<1.68||height<.098||coverAt(x,z)<.3)continue;
   add(fringe,x,z,height*(.47+.58*smooth(1.68,3.7,d)),spread*1.06,tint,rotation+.5);
 }
 return {short,long,fringe};
}

// R stores meadow cover, G soft contact shadows under the actual roots.
// At the edge of the station this blends into the distance material.
function stationField(scope,meadow){
 const side=384,scale=side/32,data=new Uint8Array(side*side*2);
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){
   const x=(i+.5)/scale-16,z=(j+.5)/scale+station-16;
   data[(j*side+i)*2]=Math.round(255*coverAt(x,z));
 }
 for(const group of Object.values(meadow))for(const {x,z,spread,height} of group){
   const u=(x+16)*scale-.5,v=(z-station+16)*scale-.5,r=Math.max(1.55,scale*height*spread*.79);
   for(let j=Math.max(0,Math.ceil(v-r));j<=Math.min(side-1,v+r);j++)
     for(let i=Math.max(0,Math.ceil(u-r));i<=Math.min(side-1,u+r);i++){
       const k=(j*side+i)*2+1;
       const w=Math.max(0,1-((i-u)**2+(j-v)**2)/(r*r));
       data[k]=Math.max(data[k],Math.round(255*w*w));
     }
 }
 const field=scope.own(new T.DataTexture(data,side,side,T.RGFormat));
 field.magFilter=field.minFilter=T.LinearFilter;field.needsUpdate=true;
 return field;
}

export async function meadowSurface(material,assets,scope,meadow){
 const [albedo,normal,arm]=await Promise.all(['diff_2k','nor_gl_1k','arm_1k'].map(
   name=>assets.texture('map-assets/summer-pond/textures/sparse_grass_'+name+'.ktx2')));
 albedo.colorSpace=T.SRGBColorSpace;
 for(const map of [albedo,normal,arm]){
   map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
 }
 const field=stationField(scope,meadow);
 material.customProgramCacheKey=()=> 'lake-ground-cover';
 material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{sod:{value:albedo},sodNormal:{value:normal},sodARM:{value:arm},
     groundField:{value:field},stationZ:{value:station}});
   // lakeLight supplies lakePos and applies the wet edge after this blend.
   shader.fragmentShader=`uniform sampler2D sod,sodNormal,sodARM,groundField;
     uniform float stationZ;
   `+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 ground=lakePos.xz;
     vec2 local=ground-vec2(0.,stationZ);
     vec2 field=texture2D(groundField,.5+local/32.).rg;
     float distant=smoothstep(12.,15.8,length(local));
     float growth=mix(field.r,.78+.18*sin(ground.x+sin(ground.y)),distant);
     vec2 st=ground*.5+.046*sin(ground.yx*2.3)+.11*sin(ground*.61);
     vec3 turf=texture2D(sod,st).rgb;
     vec2 soil=texture2D(sodARM,st).rg;
     float boundary=min(lakePos.y*2.,lakePos.y+.05*sin(ground.x*3.+ground.y)+.17*(soil.r-.8));
     float amount=smoothstep(.024,.26,boundary)*(.55+.45*smoothstep(.02,.71,growth+turf.g-.06));
     turf*=mix(vec3(.84,1.05,1.14),vec3(.58,1.34,.86),growth);
     turf*=mix(.55,1.,soil.r)*(1.-.53*field.g*(1.-distant));
     vec3 mineral=texture2D(map,st*1.56).rgb;
     float grain=clamp(dot(mineral,vec3(1.55,2.4,.89)),.45,1.55);
     diffuseColor.rgb=mix(diffuseColor.rgb,turf,amount)*mix(1.,grain,
       .54*smoothstep(.08,.3,lakePos.y)*(1.-growth));
   `).replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,soil.g,amount);
   `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 turfN=texture2D(sodNormal,st).rgb*2.-1.;
     turfN.xy*=.71;
     normal=normalize(mix(normal,tbn*turfN,amount));
   `);
 };
}
