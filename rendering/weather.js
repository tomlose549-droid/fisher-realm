import * as THREE from '../vendor/three.module.js';
import {weatherRng,WEATHER_STYLE} from '../weather-rules.js';
import {isAperture,ceilingHeight,MAP as CAVE_MAP} from './cenote/config.js';
import {assetUrl} from '../release-assets.js';

export const DUSK_SKY='map-assets/weather/dusk-sky-v2.jpg';
export async function loadWeatherSky(weather,signal){
 if(weather.id!=='dusk')return null;
 try{const response=await fetch(assetUrl(DUSK_SKY),{signal});if(!response.ok)throw Error('Sky '+response.status);return await createImageBitmap(await response.blob());}
 catch(error){if(signal?.aborted)throw signal.reason??error;console.warn('晚霞贴图暂不可用，保留程序天空');return null;}
}

function skyTexture(kind,quality,random,skyImage,lake,cavern){
 const canvas=document.createElement('canvas');canvas.width=lake&&kind==='night'?2048:skyImage&&quality==='high'&&!cavern?2048:quality==='low'?512:1024;canvas.height=canvas.width/2;
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,s=WEATHER_STYLE[kind],g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,s.top);g.addColorStop(.5,s.horizon);g.addColorStop(1,s.ground);c.fillStyle=g;c.fillRect(0,0,w,h);
 if(skyImage){c.drawImage(skyImage,0,0,w,h);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.mapping=THREE.EquirectangularReflectionMapping;return texture;}
 // Soft layered cloud bands, never billboard geometry or additional per-frame passes.
 for(let i=0;i<(kind==='rain'?170:45);i++){const x=random()*w,y=h*(.16+random()*.33),rx=20+random()*w*.15,ry=2+random()*h*.025;c.save();c.translate(x,y);c.scale(rx,ry);const cloud=c.createRadialGradient(0,0,0,0,0,1);cloud.addColorStop(0,kind==='rain'?'rgba(33,48,62,.15)':kind==='dusk'?'rgba(255,198,164,.18)':'rgba(175,193,220,.035)');cloud.addColorStop(1,'rgba(60,70,85,0)');c.fillStyle=cloud;c.fillRect(-1,-1,2,2);c.restore();}
 const dir=new THREE.Vector3(...s.direction).normalize(),u=.5+Math.atan2(dir.z,dir.x)/(Math.PI*2),v=.5-Math.asin(dir.y)/Math.PI,x=u*w,y=v*h;
 if(kind==='night'){
  for(let i=0;i<900;i++){const sx=random()*w,sy=random()*h*.46;c.fillStyle=`rgba(220,232,255,${.15+random()*.65})`;c.fillRect(sx,sy,random()>.97?1.8:.8,lake?.58:.8);}
  const glow=c.createRadialGradient(x,y,1,x,y,w*.038);glow.addColorStop(0,'rgba(183,212,255,.20)');glow.addColorStop(1,'rgba(183,212,255,0)');c.fillStyle=glow;c.fillRect(x-w*.04,y-w*.04,w*.08,w*.08);c.fillStyle='#dfebf2';c.beginPath();c.ellipse(x,y,w*(lake?.0032:.006),h*(lake?.0064:.012),0,0,Math.PI*2);c.fill();
 }else if(kind==='dusk'){
  const glow=c.createRadialGradient(x,y,1,x,y,w*.12);glow.addColorStop(0,'rgba(255,218,144,.6)');glow.addColorStop(1,'rgba(255,175,115,0)');c.fillStyle=glow;c.fillRect(x-w*.12,y-w*.12,w*.24,w*.24);c.fillStyle='#ffe2a1';c.beginPath();c.ellipse(x,y,w*.007,h*.014,0,0,Math.PI*2);c.fill();
 }
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.mapping=THREE.EquirectangularReflectionMapping;return texture;
}

function precipitation({root,context,cave,quality,random,time}){
 const count=quality==='low'?400:quality==='medium'?850:1500,ringCount=quality==='low'?28:quality==='medium'?56:96;
 const [px,,pz]=context.spawn.position,water=context.waterLevel,resources=[],hits=[];
 function drops(n,drips){
  const geo=new THREE.InstancedBufferGeometry(),quad=new THREE.PlaneGeometry(1,1);geo.index=quad.index.clone();for(const [k,v]of Object.entries(quad.attributes))geo.setAttribute(k,v.clone());quad.dispose();
  const data=new Float32Array(n*4),extra=new Float32Array(n*2);let actual=0;
  for(let i=0;i<n*20&&actual<n;i++){
   const x=cave?6+(random()-.5)*76:px+(random()-.5)*90,z=cave?-20+(random()-.5)*90:pz+(random()-.5)*90-25;
   const opening=isAperture(6+(x-6)/.86,-20+(z+20)/.86);
   if(cave&&(drips?opening:!opening))continue;
   if(cave&&!context.isWater(x,z,.98))continue;
   const top=cave?(drips?(quality==='low'?CAVE_MAP.landmarks.opening[1]-5:ceilingHeight(x,z)-.8):40):24;
   data.set([x,z,random(),top],actual*4);extra.set([drips?7:17+random()*7,drips?.10:.65+random()*.35],actual*2);actual++;
   if(context.isWater(x,z,.985))hits.push([x,z,random()]);
  }
  geo.setAttribute('drop',new THREE.InstancedBufferAttribute(data,4));geo.setAttribute('fall',new THREE.InstancedBufferAttribute(extra,2));geo.instanceCount=actual;
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time,level:{value:water}},vertexShader:`uniform float time;uniform float level;attribute vec4 drop;attribute vec2 fall;varying vec2 rainUv;void main(){rainUv=uv;float height=max(1.,drop.w-level);vec3 world=vec3(drop.x,level+mod(drop.z*height-time*fall.x,height),drop.y);vec4 mv=viewMatrix*vec4(world,1.);mv.xy+=position.xy*vec2(.018,fall.y);gl_Position=projectionMatrix*mv;}`,fragmentShader:'varying vec2 rainUv;void main(){float alpha=sin(rainUv.y*3.14159)*(1.-abs(rainUv.x*2.-1.));gl_FragColor=vec4(.73,.84,.9,alpha*.48);}' });
  if(context.id==='summer-pond'&&quality!=='low')material.fragmentShader=material.fragmentShader.replace('alpha*.48','clamp(alpha,0.,1.)*.4');
  const mesh=new THREE.Mesh(geo,material);mesh.name=drips?'weather-cave-drips':'weather-rain';mesh.frustumCulled=false;mesh.renderOrder=6;root.add(mesh);resources.push(geo,material);return actual;
 }
 const rain=drops(cave?Math.floor(count*.65):count,false),drips=cave?drops(Math.floor(count*.12),true):0;
 const geometry=new THREE.InstancedBufferGeometry(),quad=new THREE.PlaneGeometry(1,1);geometry.index=quad.index.clone();for(const [k,v]of Object.entries(quad.attributes))geometry.setAttribute(k,v.clone());quad.dispose();const instances=new Float32Array(ringCount*3);
 for(let i=0;i<ringCount;i++)instances.set(hits[i%Math.max(1,hits.length)]??[px,pz,random()],i*3);
 geometry.setAttribute('hit',new THREE.InstancedBufferAttribute(instances,3));geometry.instanceCount=hits.length?ringCount:0;
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{time,level:{value:water+.018}},vertexShader:'uniform float time;uniform float level;attribute vec3 hit;varying vec2 ringUv;varying float phase;void main(){ringUv=uv;phase=fract(time*.85+hit.z);float size=.14+phase*.65;vec3 p=vec3(hit.x+position.x*size,level,hit.y+position.y*size);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',fragmentShader:'varying vec2 ringUv;varying float phase;void main(){float d=length(ringUv*2.-1.);float a=(1.-smoothstep(.025,.085,abs(d-.80)))*(1.-phase)*.30;gl_FragColor=vec4(.76,.88,.88,a);}' });const rings=new THREE.Mesh(geometry,material);rings.name='weather-rain-rings';rings.frustumCulled=false;rings.renderOrder=5;root.add(rings);resources.push(geometry,material);
 return {rain,drips,rings:geometry.instanceCount,hitPositions:hits,dispose(){resources.forEach(r=>r.dispose());}};
}

// A reversible visual layer around either classic or PBR views. No input, game state or render loop.
export function createMapWeather({scene,renderer,context,roots,weather,seed,quality,skyImage=null}){
 const root=new THREE.Group();root.name='weather-effects-'+weather.id;
 if(weather.id==='day')return {update(){},dispose(){},diagnostics:()=>({id:'day',name:weather.name,rain:0,drips:0,rings:0,extraDrawCalls:0})};
 const style=WEATHER_STYLE[weather.id],random=weatherRng(seed),cave=context.id==='sac-actun',undo=[],time={value:0};let closed=false,sky=null,env=null,rain=null;
 const previous={background:scene.background,environment:scene.environment,fog:scene.fog,environmentIntensity:scene.environmentIntensity,backgroundIntensity:scene.backgroundIntensity,backgroundBlurriness:scene.backgroundBlurriness},rotation=scene.backgroundRotation.clone(),envRotation=scene.environmentRotation.clone();
 function dispose(){if(closed)return;closed=true;root.removeFromParent();rain?.dispose();for(const fn of undo.reverse())fn();Object.assign(scene,previous);scene.backgroundRotation.copy(rotation);scene.environmentRotation.copy(envRotation);env?.dispose();sky?.dispose();root.clear();}
 try{
  sky=skyTexture(weather.id,quality,random,skyImage,context.id==='summer-pond'&&quality!=='low',cave);scene.background=sky;scene.backgroundRotation.set(0,0,0);scene.backgroundIntensity=1;scene.backgroundBlurriness=0;
  if(renderer.isWebGLRenderer){const generator=new THREE.PMREMGenerator(renderer);try{env=generator.fromEquirectangular(sky);scene.environment=env.texture;scene.environmentRotation.set(0,0,0);}finally{generator.dispose();}}
  scene.environmentIntensity=(previous.environmentIntensity??1)*style.environment;
  const near=cave?38:weather.id==='rain'?45:75,far=cave?145:weather.id==='rain'?180:250;scene.fog=new THREE.Fog(style.horizon,near,far);
  if(context.id.startsWith('amazon-')&&quality!=='low'){
    scene.fog.far=weather.id==='rain'?215:335;
    scene.fog.color.multiplyScalar(weather.id==='dusk'?.55:.8);
  }
  const sheltered=cave&&quality!=='low';
  if(sheltered)scene.fog=new THREE.Fog(({dusk:'#57473e',night:'#15253b',rain:'#385158'})[weather.id],22,weather.id==='rain'?96:126);
  const patched=new Set();
  for(const owner of roots)owner.traverse(o=>{
   if(o.userData.weatherSky||o.userData.weatherCloud){const was=o.visible;o.visible=false;undo.push(()=>o.visible=was);}
   if(o.isLight){
    const intensity=o.intensity,color=o.color.clone(),ground=o.groundColor?.clone(),position=o.position.clone(),cast=o.castShadow;
    // Warm local lanterns remain useful at night; opening bounce light follows the sky.
    const local=o.isPointLight&&o.distance<15;
    if(!local){o.intensity*=o.isDirectionalLight?style.direct:style.fill;o.color.set(o.isDirectionalLight?style.sun:style.ambient);if(o.groundColor)o.groundColor.set(weather.id==='night'?'#263646':weather.id==='dusk'?'#946b57':'#56685f');
     if(o.isDirectionalLight){const direction=new THREE.Vector3(...style.direction);o.position.copy(o.target.position).add(direction);if(weather.id==='rain')o.castShadow=false;o.shadow.needsUpdate=true;}}
    if(sheltered&&!local&&weather.id==='dusk'&&!o.isDirectionalLight){
      o.color.set(o.isPointLight?'#ffce96':'#c4c4cf');
      if(o.groundColor)o.groundColor.set('#5a5753');
    }
    undo.push(()=>{o.intensity=intensity;o.color.copy(color);if(ground)o.groundColor.copy(ground);o.position.copy(position);o.castShadow=cast;});
   }
   for(const m of [].concat(o.material??[])){
    if(patched.has(m))continue;
    if(weather.id==='night'&&m.isMeshStandardMaterial){
     patched.add(m);const oldHook=m.onBeforeCompile,oldKey=m.customProgramCacheKey;
     // A gentle albedo-based fill preserves actual texture/color detail in deep shadow.
     // Reuse the already sampled diffuseColor: no duplicate texture or extra texture lookup.
     m.onBeforeCompile=function(shader,...args){oldHook.call(this,shader,...args);shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=max(diffuseColor.rgb,vec3(.05,.06,.075))*'+(sheltered?'vec3(.036,.061,.09);':'vec3(.20,.25,.32);'));};
     m.customProgramCacheKey=()=>oldKey.call(m)+':night-albedo-fill-v2'+sheltered;m.needsUpdate=true;
     undo.push(()=>{m.onBeforeCompile=oldHook;m.customProgramCacheKey=oldKey;m.needsUpdate=true;});continue;
    }
    if(!m.isShaderMaterial||o.userData.lakeOptics)continue;
    const water=o.userData.weatherWater||m.uniforms.mirrorMap||m.uniforms.reflection,beam=o.userData.weatherBeam||o.name==='bounded-opening-sunbeams';
    if(!water&&!beam)continue;patched.add(m);
    const oldHook=m.onBeforeCompile,oldKey=m.customProgramCacheKey,light=new THREE.Vector3(...style.water);if(beam)light.multiplyScalar(style.beams);
    m.onBeforeCompile=function(shader,...args){oldHook.call(this,shader,...args);shader.uniforms.weatherLight={value:light};shader.fragmentShader='uniform vec3 weatherLight;\n'+shader.fragmentShader;
     const tint='gl_FragColor.rgb*=weatherLight;\n';if(shader.fragmentShader.includes('#include <tonemapping_fragment>'))shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',tint+'#include <tonemapping_fragment>');
     else {shader.fragmentShader=shader.fragmentShader.replace(/void\s+main\s*\(/,'void weatherMain(')+'\nvoid main(){weatherMain();'+tint+'}';}};
    m.customProgramCacheKey=()=>oldKey.call(m)+':weather:'+weather.id;m.needsUpdate=true;
    const direction=m.uniforms.sunDir??m.uniforms.sunDirection,oldDirection=direction?.value.clone();if(direction)direction.value.set(...style.direction).normalize();
    undo.push(()=>{m.onBeforeCompile=oldHook;m.customProgramCacheKey=oldKey;m.needsUpdate=true;if(direction)direction.value.copy(oldDirection);});
   }
  });
  const fill=new THREE.HemisphereLight(style.ambient,weather.id==='night'?'#273c46':'#5e6761',cave?.28:.20);fill.layers.enable(1);root.add(fill);scene.add(root);
  if(weather.id==='night'){const nearFill=new THREE.PointLight('#b7cbea',12,18,2);nearFill.position.set(context.spawn.position[0],context.spawn.position[1]+1.8,context.spawn.position[2]);nearFill.layers.enable(1);root.add(nearFill);}
  if(weather.id==='rain')rain=precipitation({root,context,cave,quality,random,time});
  const passHidden=root.children.filter(o=>o.isMesh),passVisibility=passHidden.map(o=>o.visible);
  renderer.shadowMap.needsUpdate=true;
  return {update(t){time.value=t;},hideReflection(){passHidden.forEach((o,i)=>{passVisibility[i]=o.visible;o.visible=false;});},restoreReflection(){passHidden.forEach((o,i)=>o.visible=passVisibility[i]);},diagnostics:()=>({id:weather.id,name:weather.name,skySource:skyImage?DUSK_SKY:'procedural',albedoFill:weather.id==='night',elapsed:time.value,rain:rain?.rain??0,drips:rain?.drips??0,rings:rain?.rings??0,caveShelter:cave,extraDrawCalls:rain?(cave?3:2):0,environmentTargets:env?1:0}),dispose};
 }catch(error){dispose();throw error;}
}
