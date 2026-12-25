import * as THREE from '../vendor/three.module.js';
import {Reflector} from '../vendor/addons/objects/Reflector.js';
import {MAP,surfaceFactor,elevation} from './config.js';
import {shorelinePoint} from '../maps/summer-pond.js';
export function createWater(scope,profile){
 // Interpolate the unoccluded shore slope for distortion. Sampling displaced
 // scene depth to drive its own UV would split plants at depth discontinuities.
 const g=scope.own(new THREE.BufferGeometry()),p=[],bed=[],idx=[];
 const rings=[0,.45,.72,.8,.88,.93,.95,.97,.985,1,surfaceFactor];
 for(let j=0;j<rings.length;j++)for(let i=0;i<=224;i++){
   const [x,,z]=shorelinePoint(i/224*Math.PI*2,rings[j],MAP.water);
   const n=p.length/3;p.push(x,0,z);bed.push(Math.max(0,MAP.water.level-elevation(x,z)));
   if(i&&j)idx.push(n,n-1,n-225,n-1,n-226,n-225);
 }
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 g.setAttribute('bed',new THREE.Float32BufferAttribute(bed,1));g.setIndex(idx);
 return opticalWater(scope,profile,g,MAP.water.level);
}

export function opticalWater(scope,profile,g,level,riverColor,glare='1.',surface={}){
 const reflector=scope.own(new Reflector(scope.own(new THREE.PlaneGeometry(1,1)),{textureWidth:profile.reflection[0],textureHeight:profile.reflection[1],multisample:0,clipBias:.002}));reflector.rotation.x=-Math.PI/2;reflector.position.y=level;reflector.updateMatrixWorld(true);const reflect=reflector.onBeforeRender.bind(reflector);reflector.onBeforeRender=()=>{};
 const refraction=scope.own(new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true}));refraction.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
 const inversePlane=reflector.matrixWorld.clone().invert();const u={time:{value:0},reflection:{value:reflector.getRenderTarget().texture},mirrorMatrix:{value:new THREE.Matrix4()},sceneColor:{value:refraction.texture},sceneDepth:{value:refraction.depthTexture},resolution:{value:new THREE.Vector2(1,1)},vp:{value:new THREE.Matrix4()},invVP:{value:new THREE.Matrix4()},entry:{value:Array.from({length:4},()=>new THREE.Vector3(999,0,999))},daylight:{value:1},sunTint:{value:new THREE.Vector3(1,.9,.75)},high:{value:profile===undefined?0:profile.refractionScale>.7?1:0},sunDirection:{value:new THREE.Vector3(-.42,.82,.37)}};
 u.splashFronts={value:Array.from({length:4},()=>new THREE.Vector4())};
 u.splashCount={value:0};
 const vertex=`attribute float bed;varying float depth;varying vec3 world;varying vec4 mirror;uniform mat4 mirrorMatrix;void main(){depth=bed;vec4 p=modelMatrix*vec4(position,1.);world=p.xyz;mirror=mirrorMatrix*p;gl_Position=projectionMatrix*viewMatrix*p;}`;
 const fragment=`
 uniform float time,high,daylight;
 uniform vec4 splashFronts[4];
 uniform int splashCount;
 uniform sampler2D reflection,sceneColor,sceneDepth;
 uniform vec2 resolution;
 uniform vec3 sunDirection,sunTint,entry[4];
 uniform mat4 invVP,vp;
 varying float depth;
 varying vec3 world;
 varying vec4 mirror;
 vec3 pointAt(vec2 uv){
   vec4 p=invVP*vec4(vec3(uv,texture2D(sceneDepth,uv).x)*2.-1.,1.);
   return p.xyz/p.w;
 }
 vec2 slope(vec2 p,float t){
   vec4 a=vec4(dot(p,vec2(1.7,4.6)),dot(p,vec2(-2.8,3.4)),dot(p,vec2(.7,7.6)),dot(p,vec2(4.1,1.1)));
   vec4 w=sin(a+t*vec4(.96,-1.25,1.7,-1.08));
   return vec2(dot(w,vec4(.37,-.6,.13,.68)),dot(w,vec4(.8,.62,.45,.25)));
 }
 void main(){
   vec2 p=world.xz;
   vec3 eye=normalize(cameraPosition-world);
   vec2 screen=gl_FragCoord.xy/resolution;
   float dist=length(cameraPosition-world);
   vec2 d=slope(p,time)*.009+slope(p*3.4+1.2,time*2.1)*.0055;
   d+=slope(p*9.3,time*3.6)*.004*(1.-smoothstep(8.,36.,dist));
   if(high>.5)d+=.002*slope(p*18.7,time*4.7)*(1.-smoothstep(4.,18.,dist));
   for(int i=0;i<4;i++){
      vec2 r=p-entry[i].xz;float l=length(r);
      d+=r/max(.01,l)*sin(86.*l-time*6.)*.024*(1.-smoothstep(.02,.31,l));
   }
   // Displace both optical paths, including the dark trough behind a crest.
   for(int i=0;i<4;i++){
     if(i>=splashCount)break;
     vec4 front=splashFronts[i];
     vec2 off=p-front.xy;
     float r=length(off),gap=r-front.z;
     if(gap<.22&&gap>-.58){
       float a=gap+.026*sin(13.*off.x+time*3.)+.031*sin(17.*off.y);
       d+=off/max(.04,r)*sin(32.*a)*front.w*exp(-abs(a)*6.);
     }
   }
   ${surface.slope??''}
   vec3 n=normalize(vec3(d.x,1.,d.y));
   vec3 bottom=pointAt(screen);
   vec3 ray=refract(-eye,n,1./1.333);
   vec3 hit=world+ray*(min(depth,2.)/max(.1,-ray.y));
   vec4 clip=vp*vec4(hit,1.);
   vec2 bend=(clip.xy/clip.w*.5+.5)-screen;
   vec2 edge=min(screen,1.-screen);
   vec2 uv=screen+(bend/(1.+length(bend)*12.)+d*.07*smoothstep(0.,.18,depth))*smoothstep(0.,.09,min(edge.x,edge.y));
   vec3 q=pointAt(uv);
   if(q.y>=world.y){uv=screen;q=bottom;}
   float path=max(0.,world.y-q.y)/max(.1,-ray.y);
   ${riverColor??`vec3 tr=exp(-vec3(1.07,.51,.78)*path);
   vec3 body=mix(vec3(.026,.105,.076)*(.28+.72*daylight),texture2D(sceneColor,uv).rgb,tr);`}
   vec2 ref=mirror.xy/mirror.w+vec2(d.x,-d.y)*vec2(.17,.29);
   vec3 sky=texture2D(reflection,clamp(ref,.002,.998)).rgb;
   float ci=clamp(dot(eye,n),0.,1.),ct=sqrt(1.-(1.-ci*ci)/(1.333*1.333));
   vec2 rs=(vec2(ci,ct)-1.333*vec2(ct,ci))/(vec2(ci,ct)+1.333*vec2(ct,ci));
   float F=.5*dot(rs,rs);
   vec3 h=normalize(eye+sunDirection);
   float gloss=max(dot(n,h),0.);
   vec3 sparkle=sunTint*(4.6*pow(gloss,2500.)+.19*pow(gloss,115.));
   float shore=smoothstep(0.,.09,depth);
   ${surface.reflectedLight??''}
   vec3 water=mix(body,sky,F)+sparkle*(${glare})${surface.extraLight??''};
   gl_FragColor=vec4(mix(texture2D(sceneColor,screen).rgb,water,shore),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;
 const material=scope.own(new THREE.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,depthWrite:true}));const mesh=new THREE.Mesh(g,material);mesh.userData.lakeOptics=true;mesh.name='single-depth-water';mesh.position.y=level;mesh.renderOrder=2;
 let last=-Infinity,disposed=false,adaptive=1;
 return {mesh,refraction,uniforms:u,resetReflection(){last=-Infinity;},setAdaptive(value){adaptive=value;},resize(w,h){const scale=Math.min(1,1920/w,1080/h)*profile.refractionScale;refraction.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));u.resolution.value.set(w,h);},update(t){u.time.value=t;},render(renderer,scene,camera,time,measure,hidden=[]){if(disposed)return;u.vp.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);u.invVP.value.copy(u.vp.value).invert();const old=renderer.getRenderTarget(),visibility=hidden.map(o=>o.visible);mesh.visible=false;hidden.forEach(o=>o.visible=false);
 try{if(time-last>=profile.reflectionInterval/Math.max(.45,adaptive*adaptive)||time<last){measure('reflection',()=>reflect(renderer,scene,camera));u.mirrorMatrix.value.copy(reflector.material.uniforms.textureMatrix.value).multiply(inversePlane);last=time;}
 measure('refraction',()=>{const layers=camera.layers.mask,background=scene.background,autoShadow=renderer.shadowMap.autoUpdate,shadowDirty=renderer.shadowMap.needsUpdate;try{camera.layers.set(1);scene.background=null;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;renderer.setRenderTarget(refraction);renderer.render(scene,camera);}finally{camera.layers.mask=layers;scene.background=background;renderer.shadowMap.autoUpdate=autoShadow;renderer.shadowMap.needsUpdate=shadowDirty;}});}finally{renderer.setRenderTarget(old);mesh.visible=true;hidden.forEach((o,i)=>o.visible=visibility[i]);}},dispose(){disposed=true;refraction.depthTexture.dispose();}};
}
