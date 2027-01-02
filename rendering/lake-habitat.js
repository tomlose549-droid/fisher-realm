import * as T from '../vendor/three.module.js';
import {MAP,elevation,rng} from './config.js';
import {ownTree} from './resources.js';
import {WEATHER_STYLE} from '../weather-rules.js';

// Height, near-water vapour and material response share one weather state.
export function lakeLight(root,water,film,time,scope,daySun,cavern=false){
 const mist={value:new T.Color()},density={value:0},sun=water.uniforms.sunDirection;
 // Warm solar aureole remains behind the treeline and is visible to the mirror.
 const halo=new T.Mesh(new T.SphereGeometry(285,32,16),new T.ShaderMaterial({
   uniforms:{keyDir:sun},side:T.BackSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:`varying vec3 dir;void main(){
     dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
   }`,
   fragmentShader:`varying vec3 dir;uniform vec3 keyDir;void main(){
     float r=length(normalize(dir)-keyDir);
     float l=3.5*(1.-smoothstep(.012,.015,r))+.95*exp(-r*27.)+.39*exp(-r*6.);
     gl_FragColor=vec4(vec3(1.,.84,.69)*l,1.);
   }`
 }));
 halo.name='dusk-aureole';halo.renderOrder=-1;root.add(ownTree(scope,halo));
 const seen=new Set(),foliageMaterials=new Map();
 root.traverse(o=>{
   const m=o.material;
   if(!m||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshBasicMaterial))return;
   seen.add(m);
   const gravel=o.name==='gravel';
   const shore=o.userData.wet||o.name==='shore-and-lakebed'||o.name.includes('rock_moss')||o.name==='gravel';
   const leaf=o.userData.leaf||o.name.includes('fern')||o.name.startsWith('lake-leaves')||o.name==='pond-grass';
   if(leaf&&m.isMeshStandardMaterial)foliageMaterials.set(m,m.roughness);
   const hook=m.onBeforeCompile,key=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>key+':lake-air:'+gravel+shore+':'+leaf;
   m.onBeforeCompile=function(shader,...args){
     hook.call(this,shader,...args);
     Object.assign(shader.uniforms,{lakeTime:time,mist,density,keyDir:sun,daylight:water.uniforms.daylight});
     shader.vertexShader='varying vec3 lakePos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
       #include <project_vertex>
       lakePos=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
     `);
     shader.fragmentShader=`varying vec3 lakePos;
       uniform vec3 mist,keyDir; uniform float lakeTime,density,daylight;
     `+shader.fragmentShader;
     if(shore)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       float level=lakePos.y-(${water.mesh.position.y.toFixed(4)});
       vec2 p=lakePos.xz;
       float wet=1.-smoothstep(.025,.21+.06*sin(p.x*3.+sin(p.y*7.)),level);
       roughnessFactor=mix(roughnessFactor,.18,wet*smoothstep(-.1,.01,level));
       diffuseColor.rgb*=1.-.38*wet;
       vec2 q=p*7.+.65*sin(p.yx*5.+lakeTime*1.2);
       float net=abs(sin(q.x+lakeTime)+sin(q.y*1.3-lakeTime*.7)+sin(dot(q,vec2(.7,.56))));
       diffuseColor.rgb*=1.+daylight*.85*exp(-net*6.)*smoothstep(0.,.15,-level)*exp(min(0.,level)*1.5);
     `);
     shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
       #include <fog_fragment>
       float d=length(cameraPosition-lakePos);
       float veil=exp(-.16*max(lakePos.y,0.));
       float vapor=exp(-abs(lakePos.y)*1.3)*(.5+.5*sin(lakePos.x*.22+lakeTime*.09+sin(lakePos.z*.37)));
       float rim=pow(max(0.,dot(normalize(lakePos-cameraPosition),keyDir)),6.);
       #ifdef LAKE_LEAF
         gl_FragColor.rgb+=diffuseColor.rgb*vec3(.56,.65,.18)*rim*daylight;
       #endif
       gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,1.-exp(-density*max(0.,d-7.)*(.24+.53*veil+.52*vapor+.43*rim)));
     `);
     if(gravel)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 speck=floor(lakePos*490.);
        float fleck=fract(sin(dot(speck,vec3(13.41,22.23,17.32)))*4256.);
        diffuseColor.rgb*=.65+.45*fleck+.23*sin(dot(lakePos,vec3(130.,47.,144.)));
      `);
     if(leaf)shader.fragmentShader='#define LAKE_LEAF\n'+shader.fragmentShader;
   };
 });
 return id=>{
   // Environment lighting is already weather-dependent. A lower roughness
   // in rain makes the same leaves catch the changing sky more strongly.
   for(const [material,original] of foliageMaterials)
     material.roughness=id==='rain'?Math.min(original,.42):original;
   halo.visible=!cavern&&id==='dusk';
   const style=WEATHER_STYLE[id],u=water.uniforms;
   sun.value.set(...(style?.direction??daySun??[-38,62,33])).normalize();
   density.value=({day:.0018,rain:.006,night:.0028,dusk:.0034})[id];
   mist.value.set(id==='dusk'?'#f6c3a3':style?.horizon??'#cadfed');
   u.daylight.value=({day:1,rain:.08,dusk:.65,night:0})[id];
   u.sunTint.value.set(...({day:[1,.93,.79],rain:[0,0,0],dusk:[1.9,1.03,.43],night:[.1,.16,.24]})[id]);
   if(cavern){
     mist.value.set(({day:'#659599',rain:'#73969c',dusk:'#6d6561',night:'#274263'})[id]);
     density.value*=.85;
   }
   film.warm.value=id==='dusk'?(cavern?.32:1):0;
   water.resetReflection();
 };
}

// Local baitfish silhouettes and markings. These are scenery, independent of loot.
const shoalStyles={
 pond:    {height:1,   fork:.40,back:0x425836,side:0xb0c493,flash:0xffecae,fin:0xb9954c},
 river:   {height:1.29,fork:.41,back:0x4f5030,side:0xe2b56c,flash:0xffde8f,fin:0xdf5931},
 forest:  {height:1.16,fork:.42,back:0x254346,side:0xb88757,flash:0x73f7e6,fin:0xde6742},
 cenote:  {height:1.05,fork:.43,back:0x2b686c,side:0x93cfc8,flash:0xbffff9,fin:0xe9a453},
 estuary: {height:.93, fork:.42,back:0x364e45,side:0xb0bfae,flash:0xffe097,fin:0x9c9262},
 island:  {height:.82, fork:.39,back:0x20516a,side:0x8dc1d1,flash:0xd1fbff,fin:0x435675}
};

// One RGBA atlas per active scene. Keep a gutter between the opaque flanks
// and the translucent fin webbing so mip filtering cannot cut into the belly.
function shoalAtlas(kind){
 const {height,back,side,flash,fin}=shoalStyles[kind];
 const w=256,h=128,data=new Uint8ClampedArray(w*h*4);
 const rgb=hex=>[hex>>16,(hex>>8)&255,hex&255];
 const dark=rgb(back),silver=rgb(side),glow=rgb(flash),ray=rgb(fin);
 const belly=rgb(0xfff1cf),ink=rgb(0x122430),gold=rgb(0xe2b668),pupil=rgb(0x040910);
 const blend=(a,b,f)=>a+(b-a)*f,step=T.MathUtils.smoothstep;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const k=(w*j+i)*4,u=(i+.5)/w,v=(j+.5)/h;
   if(j<32){
     const t=j/31,angle=Math.atan2(u-.5,.22*t+.02);
     const rib=Math.pow(Math.abs(Math.cos(angle*22)),12);
     for(let c=0;c<3;c++)data[k+c]=blend(ray[c],belly[c],.17*t+.35*rib);
     data[k+3]=255*(.7-.3*t+.3*rib);
     continue;
   }
   const x=u*.85-.5,y=(v-.625)*.42;
   const flank=y+.014*Math.cos(5*x)-.008,band=Math.abs(flank);
   const row=y*height*68,col=x*39+.5*Math.floor(row);
   const arch=col+.85*(row-Math.floor(row)-.5)**2;
   const scales=step(x,-.26,-.18)*(1-step(x,.21,.33))*(1-step(Math.abs(y),.076,.123));
   const glint=Math.pow(.5+.5*Math.cos(arch*6.283),5)*(.63+.37*Math.sin(23*col+row*8));
   const bar=kind==='estuary'?Math.pow(.5+.5*Math.cos(310*y),4)*.26:0;
   const stripe=(kind==='forest'?.016:.008);
   const spot=(kind==='river'||kind==='forest')?1-step(Math.hypot(x-.265,y*height),.018,.033):0;
   const operculum=Math.abs(x+.255+4*y*y);
   const eyeY=(y-.026)*height,eye=Math.hypot(x+.384,eyeY);
   const jaw=Math.abs(y+.004+.018*Math.sin((x+.5)*20));
   const iris=.45+.37*Math.cos(eyeY*120)+.14*Math.cos(16*Math.atan2(eyeY,x+.384));
   for(let c=0;c<3;c++){
     let value=blend(silver[c],dark[c],step(y,.008,.091));
     value=blend(value,belly[c],step(-y,.006,.087));
     value=blend(value,ink[c],(.72*(1-step(band,.005,.015))+bar)*step(x,-.31,-.17));
     value=blend(value,glow[c],(1-step(Math.abs(flank-.015),.002,stripe))*step(x,-.43,-.22));
     value=blend(value,ink[c],spot);
     value+=scales*(64*glint-10+9*Math.sin(arch*6.283));
     value-=49*(1-step(operculum,0,.007))*(1-step(Math.abs(y),.045,.084));
     if(x<-.21){
       value*=1-.62*(1-step(jaw,.001,.005))*(1-step(x,-.45,-.41));
       value+=22*Math.cos(56*operculum)*(1-step(operculum,.009,.036));
       value-=26*(1-step(eye,.027,.046));
     }
     if(eye<.031){
       const rim=blend(silver[c],gold[c],iris);
       value=blend(pupil[c],rim*iris,step(eye,.016,.02));
       value=blend(value,ink[c],step(eye,.024,.028));
       value+=228*(1-step(Math.hypot(x+.391,eyeY-.008),.002,.006));
     }
     data[k+c]=value;
   }
   data[k+3]=255;
 }
 const tex=new T.DataTexture(new Uint8Array(data.buffer),w,h);
 tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;
 tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex;
}

function shoalShape(high,{height,fork}){
 const p=[],uv=[],stroke=[],indices=[],n=high?12:8;
 function vertex(x,y,z,u,v,paddle=0){
   p.push(x,y*height,z);uv.push(u,v);stroke.push(paddle);
   return p.length/3-1;
 }
 // X runs from snout to tail. Separately taper the dorsal ridge, belly and cheeks.
 const rings=[[-.5,.011,.009,.011],[-.466,.045,.044,.037],[-.4,.076,.073,.054],
   [-.337,.093,.092,.062],[-.262,.108,.105,.065],[-.16,.12,.112,.061],
   [-.046,.122,.103,.052],[.078,.105,.077,.041],[.18,.067,.05,.029],
   [.258,.039,.032,.02],[.31,.028,.026,.014],[.35,.032,.031,.009]];
 for(const [i,[x,top,bottom,width]] of rings.entries()){
   for(let j=0;j<n;j++){
     const a=j*2*Math.PI/n,s=Math.sin(a),y=s*(s>0?top:bottom);
     const k=vertex(x,y,Math.cos(a)*width*(1-.18*s*s),(x+.5)/.85,.625+y/.42);
     if(i){const l=i*n+(j+1)%n;indices.push(k-n,k,l,l,l-n,k-n);}
   }
 }
 const last=(rings.length-1)*n;
 for(let i=1;i<n-1;i++)indices.push(0,i,i+1,last,last+i+1,last+i);
 // A single indexed batch, with the membrane roots buried in the body.
 function fan(root,outline,paddle=0){
   const base=vertex(...root,.5,.016);
   for(const [i,point] of outline.entries()){
     const k=vertex(...point,.02+.96*i/(outline.length-1),.218,paddle);
     if(i)indices.push(base,k-1,k);
   }
 }
 fan([.305,0,0],[[.34,.032,0],[.433,.1,0],[.504,.132,0],[.489,.091,0],
   [fork+.019,.032,0],[fork,0,0],[fork+.019,-.032,0],[.489,-.091,0],
   [.504,-.132,0],[.433,-.1,0],[.34,-.032,0]]);
 fan([.013,.084,0],[[-.101,.113,0],[-.016,.192,0],[.022,.178,0],
   [.064,.148,0],[.12,.119,0],[.103,.086,0]]);
 fan([.135,-.045,0],[[.05,-.071,0],[.119,-.129,0],[.17,-.108,0],[.226,-.068,0],[.203,-.03,0]]);
 for(const side of [-1,1]){
   fan([-.241,-.012,.055*side],[[-.234,-.049,.061*side],[-.166,-.094,.099*side],
     [-.105,-.079,.12*side],[-.072,-.048,.13*side],[-.097,-.04,.117*side],[-.206,-.018,.064*side]],side);
   fan([-.075,-.076,.023*side],[[-.1,-.084,.022*side],[-.033,-.146,.042*side],
     [.012,-.154,.049*side],[.037,-.128,.045*side],[-.014,-.081,.021*side]],.32*side);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('paddle',new T.Float32BufferAttribute(stroke,1));
 g.setIndex(indices);g.computeVertexNormals();
 return g;
}

export function shoal(high,time,kind='pond',daylight={value:1}){
 const g=shoalShape(high,shoalStyles[kind]);
 const m=new T.MeshStandardMaterial({map:shoalAtlas(kind),roughness:.37,metalness:.19,
   side:T.DoubleSide,transparent:true,depthWrite:true});
 m.forceSinglePass=true;
 m.onBeforeCompile=s=>{
   s.uniforms.swimTime=time;s.uniforms.fishLight=daylight;
   s.vertexShader='uniform float swimTime; attribute float paddle;\n'+s.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    float id=float(gl_InstanceID);
    float cycle=swimTime*(2.4+.08*mod(id,4.))+id*2.17;
    float drive=smoothstep(-.82,.56,cos(cycle));
    float beat=swimTime*(14.+.83*mod(id,6.))+1.55*sin(cycle)+2.61*id;
    float u=position.x+.5;
    float wave=beat-6.7*u;
    float force=.023+.085*drive;
    float offset=force*u*u*sin(wave);
    float slope=force*u*(2.*sin(wave)-6.7*u*cos(wave));
    objectNormal.xz=mat2(1.,slope,-slope,1.)*objectNormal.xz;
   `).replace('#include <begin_vertex>',`
    #include <begin_vertex>
    transformed.z+=offset+.029*paddle*sin(.62*beat+.37*sign(paddle));
    transformed.x-=slope*position.z+.023*u*u*u*drive+.018*abs(paddle)*cos(.62*beat);
    transformed.y+=.006*sin(cycle)+.012*abs(paddle)*cos(.62*beat);
   `);
   s.fragmentShader='uniform float fishLight;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float grazed=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
    float silver=1.-smoothstep(.025,.18,abs(vMapUv.y-.65));
    totalEmissiveRadiance+=diffuseColor.rgb*(.23+.77*fishLight)*(.065+silver*(.13+.42*grazed*grazed));
   `);
 };
 const fish=new T.InstancedMesh(g,m,high?12:6);
 fish.name='ambient-shoal';fish.layers.set(1);fish.frustumCulled=false;
 return fish;
}

export function habitat(root,scope,high,time){
 const random=rng(805),group=new T.Group(),dummy=new T.Object3D(),tint=new T.Color();
 const stone=new T.IcosahedronGeometry(1,high?1:0),v=stone.attributes.position;
 for(let k=0;k<v.count;k++){
   const x=v.getX(k),y=v.getY(k),z=v.getZ(k);
   const f=1+.18*Math.sin(x*8+y*12-z*6);
   v.setXYZ(k,x*f,y*f,z*f);
 }
 stone.computeVertexNormals();
 const rocks=new T.InstancedMesh(stone,
   new T.MeshStandardMaterial({roughness:.81}),high?1400:680);
 rocks.name='gravel';rocks.layers.enable(1);rocks.receiveShadow=true;
 for(let i=0;i<rocks.count;i++){
   const x=random()*16-8,z=23+random()*6.5,r=.011+.068*random()**3;
   dummy.position.set(x,elevation(x,z)-r*.18,z);
   dummy.scale.set(r*1.4,r*.52,r);dummy.rotation.set(random()*.4,random()*6,random()*.5);
   dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);
   rocks.setColorAt(i,tint.setHSL(.07+.12*random(),.11+.19*random(),.02+random()*.069));
 }
 const p=[],idx=[],colors=[],flow=[],steps=high?8:5;
 const flora=rng(51209);
 for(let i=0;i<(high?100:58);i++){
   const x=random()*15-7.5,z=22.4+random()*5.3;
   const size=.18+.75*flora()**1.5,drift=.19+.3*flora(),olive=flora();
   for(let j=0;j<(high?22:12);j++){
     const a=random()*6.28,dx=Math.cos(a),dz=Math.sin(a);
     const bx=x+dx*random()*.24,bz=z+dz*random()*.24,by=elevation(bx,bz)-.045;
     const h=Math.min(MAP.water.level-.08-by,size*(.4+.72*random()));
     const width=.008+.011*flora(),curve=.13+flora()*.59;
     if(h<.15)continue;
     for(let k=0;k<=steps;k++){
       const u=k/steps,w=(1-u*u)*width,bend=h*u*u*curve;
       const twist=a+u*1.3;
       const b=p.length/3;
       for(const side of [-1,1]){
         p.push(bx+dx*bend+side*Math.sin(twist)*w+h*u*u*drift,by+u*h,bz+dz*bend-side*Math.cos(twist)*w);
         flow.push(u*u*h);
         colors.push(.017+(.044+.086*olive)*u,.039+.12*u,.011+.018*u);
       }
       if(k)idx.push(b-2,b-1,b,b-1,b+1,b);
     }
   }
 }
 const grassGeo=new T.BufferGeometry();
 grassGeo.setAttribute('position',new T.Float32BufferAttribute(p,3));grassGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3));grassGeo.setIndex(idx);grassGeo.computeVertexNormals();
 const grass=new T.Mesh(grassGeo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.8}));
 grassGeo.setAttribute('flow',new T.Float32BufferAttribute(flow,1));
 grass.material.onBeforeCompile=shader=>{
   shader.uniforms.sway=time;
   shader.vertexShader='uniform float sway; attribute float flow;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\ntransformed.x+=flow*.086*sin(sway*1.45+position.z*2.+position.x);');
 };
 grass.layers.set(1);grass.name='pond-grass';grass.receiveShadow=true;
 const fish=shoal(high,time);group.add(rocks,grass,fish);root.add(ownTree(scope,group));
 const routes=Array.from({length:fish.count},(_,i)=>({phase:i%2*Math.PI+random()*.85,z:25.15+random()*1.38,size:.143+.106*random()}));
 return t=>routes.forEach(({phase,z,size},i)=>{
   const a=phase+t*(.145+.003*i),x=3.2*Math.sin(a),w=z+Math.cos(a)*.36;
   const bed=elevation(x,w);
   dummy.position.set(x,T.MathUtils.lerp(bed,MAP.water.level,.67+.12*Math.sin(a*3+i)),w);
   dummy.rotation.set(0,Math.atan2(-.36*Math.sin(a),-3.2*Math.cos(a)),0);
   dummy.scale.setScalar(size);dummy.updateMatrix();fish.setMatrixAt(i,dummy.matrix);
   if(i===fish.count-1)fish.instanceMatrix.needsUpdate=true;
 });
}
