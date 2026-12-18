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
     mist.value.set(({day:'#659599',rain:'#73969c',dusk:'#775d4e',night:'#274263'})[id]);
     density.value*=.85;
   }
   film.warm.value=id==='dusk'?(cavern?.32:1):0;
   water.resetReflection();
 };
}

export function shoal(high,time,river=false,cave=false){
 const p=[],c=[],indices=[],n=high?12:8;
 function vertex(x,y,z,color){p.push(x,y,z);c.push(...new T.Color(color).toArray());}
 // Small olive-silver freshwater baitfish, with a forked tail and a dark lateral stripe.
 const rings=[[-.5,.005],[-.44,.067],[-.33,.105],[-.14,.12],[.06,.103],[.23,.06],[.31,.026],[.35,.025]];
 rings.forEach(([x,r],i)=>{
   for(let j=0;j<n;j++){
     const a=j*2*Math.PI/n,y=Math.sin(a);
     if(cave)vertex(x,y*r*.88,Math.cos(a)*r*.5,y>.4?0x536d72:y<-.38?0xe5e3d6:Math.abs(y)<.1?0x8b9395:0xb9cdca);
     else if(river)vertex(x,y*r*1.32,Math.cos(a)*r*.52,y>.4?0x374839:y<-.38?0xdbc490:x>.22?0x983920:Math.abs(y)<.1?0x283129:0xc3ad64);
     else vertex(x,y*r,Math.cos(a)*r*.57,y>.4?0x576443:y<-.38?0xd5ceab:Math.abs(y)<.1?0x394b39:0x9caa83);
     if(i){const k=i*n+j,l=i*n+(j+1)%n;indices.push(k-n,k,l,l,l-n,k-n);}
   }
 });
 function fin(...pts){for(const [x,y,z=0] of pts){indices.push(p.length/3);vertex(x,y,z,cave?0x95a8a1:0x756f38);}}
 for(const sign of [-1,1]){
   fin([.29,.02*sign],[.51,.143*sign],[.43,0]);
   fin([.29,.02*sign],[.43,0],[.29,-.02*sign]);
   fin([-.26,0,.055*sign],[-.1,-.09,.088*sign],[-.15,-.04,.05*sign]);
   for(let i=0;i<8;i++){
     for(const j of [-1,i,i+1]){
       indices.push(p.length/3);
       vertex(-.37+(j<0?0:.024*Math.cos(j*.785)),.026+(j<0?0:.024*Math.sin(j*.785)),.059*sign,0x0e1414);
     }
   }
 }
 fin([-.04,.094],[.055,.199],[.17,.067]);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(indices);g.computeVertexNormals();
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.16,side:T.DoubleSide});
 m.onBeforeCompile=s=>{
   s.uniforms.swim=time;s.vertexShader='uniform float swim;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    transformed.z+=.12*pow(position.x+.5,2.)*sin(swim*11.+position.x*6.+float(gl_InstanceID)*2.);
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
