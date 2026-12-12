import * as THREE from '../../vendor/three.module.js';
import {Reflector} from '../../vendor/addons/objects/Reflector.js';
import {MAP,riverBank} from './config.js';
export function createWater(scope,profile){
 const g=scope.own(new THREE.BufferGeometry()),p=[],idx=[],segments=1560;
 for(let i=0;i<=segments;i++){const z=MAP.water.minZ+(MAP.water.maxZ-MAP.water.minZ)*i/segments;p.push(riverBank(z,-1,MAP.water),0,z,riverBank(z,1,MAP.water),0,z);if(i){const n=i*2;idx.push(n,n+1,n-2,n+1,n-1,n-2);}}
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
 const reflector=scope.own(new Reflector(scope.own(new THREE.PlaneGeometry(1,1)),{textureWidth:profile.reflection[0],textureHeight:profile.reflection[1],multisample:0,clipBias:.002}));reflector.rotation.x=-Math.PI/2;reflector.position.y=MAP.water.level;reflector.updateMatrixWorld(true);const reflect=reflector.onBeforeRender.bind(reflector);reflector.onBeforeRender=()=>{};
 const refraction=scope.own(new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true}));refraction.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
 const inversePlane=reflector.matrixWorld.clone().invert();const u={time:{value:0},reflection:{value:reflector.getRenderTarget().texture},mirrorMatrix:{value:new THREE.Matrix4()},sceneColor:{value:refraction.texture},sceneDepth:{value:refraction.depthTexture},resolution:{value:new THREE.Vector2(1,1)},nearFar:{value:new THREE.Vector2(.06,420)},high:{value:profile===undefined?0:profile.refractionScale>.5?1:0},sunDirection:{value:new THREE.Vector3(-.42,.82,.37)}};
 const vertex=`varying vec3 world;varying vec4 mirror;uniform mat4 mirrorMatrix;void main(){vec4 p=modelMatrix*vec4(position,1.);world=p.xyz;mirror=mirrorMatrix*p;gl_Position=projectionMatrix*viewMatrix*p;}`;
 const fragment=`precision highp float;uniform float time;uniform float high;uniform sampler2D reflection;uniform sampler2D sceneColor;uniform sampler2D sceneDepth;uniform vec2 resolution;uniform vec2 nearFar;uniform vec3 sunDirection;varying vec3 world;varying vec4 mirror;
 float linearDepth(float z){float n=nearFar.x,f=nearFar.y;return n*f/(f-z*(f-n));}
 float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }
 void main(){
  vec2 p=world.xz;float t=time*.55;
  vec2 flow=vec2(p.x+.45*p.y,p.y-.32*p.x);
  float a=noise(flow*vec2(2.,5.)+vec2(t,t*.8));
  float b=noise(flow*vec2(5.,14.)+vec2(-t,t*1.8)+a);
  float c=noise(flow*vec2(14.,28.)+vec2(2.*t,-t)+b);
  vec3 normal=normalize(vec3((a-.5)*.075+(c-.5)*.04,1.,(b-.5)*.095+(c-.5)*.05));
  vec3 eye=normalize(cameraPosition-world);vec2 screen=gl_FragCoord.xy/resolution;
  vec2 offset=normal.xz*.058;float here=linearDepth(gl_FragCoord.z);
  if(linearDepth(texture2D(sceneDepth,screen+offset).r)<here+.01)offset=vec2(0.);
  vec2 uv=clamp(screen+offset,.001,.999);
  float depth=max(0.,linearDepth(texture2D(sceneDepth,uv).r)-here);
  // Blend neighbouring depth samples at the shallow shelf.
  float adjacent=max(0.,linearDepth(texture2D(sceneDepth,clamp(uv+.003*vec2(a,b),.001,.999)).r)-here);
  depth=mix(depth,adjacent,.33);
  vec3 under=texture2D(sceneColor,uv).rgb;
  vec3 scatter=mix(vec3(.335,.26,.136),vec3(.215,.185,.105),smoothstep(.2,5.,depth));
  vec3 water=mix(under,scatter,1.-exp(-depth*2.15));
  vec2 reflected=mirror.xy/mirror.w+normal.xz*vec2(.31,.57);
  vec3 env=texture2D(reflection,clamp(reflected,.002,.998)).rgb;
  env=mix(env,vec3(.64,.69,.78),.065+.065*smoothstep(1.,10.,depth));
  float F=.215+.65*pow(1.-max(dot(eye,normal),0.),2.8);
  vec3 color=mix(water,env,F*smoothstep(0.,.12,depth));
  float ripples=noise(vec2(flow.x*4.1,flow.y*23.+b*1.8)-t);
  float moving=smoothstep(.05,.9,depth);
  color+=moving*(.033*(ripples-.48)+.03*(a-.48)+.017*(c-.5));
  color+=vec3(.125,.126,.119)*moving*smoothstep(.69,.95,ripples)*smoothstep(.34,.8,b);
  color+=vec3(.9,.84,.66)*pow(max(0.,dot(reflect(-sunDirection,normal),eye)),270.)*.4;
  gl_FragColor=vec4(color,1.);

 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`;
 const material=scope.own(new THREE.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,depthWrite:true}));const mesh=new THREE.Mesh(g,material);mesh.name='single-depth-water';mesh.position.y=MAP.water.level;mesh.renderOrder=2;
 const previous=new THREE.Matrix4(),matrix=new THREE.Matrix4();let dirty=true,lastEnvironment;let last=-Infinity,disposed=false,adaptive=1;
 return {mesh,refraction,setAdaptive(value){adaptive=value;},resize(w,h){dirty=true;refraction.setSize(Math.max(1,Math.round(w*profile.refractionScale)),Math.max(1,Math.round(h*profile.refractionScale)));u.resolution.value.set(w,h);},update(t){u.time.value=t;},render(renderer,scene,camera,time,measure,hidden=[]){if(disposed)return;u.nearFar.value.set(camera.near,camera.far);const old=renderer.getRenderTarget(),visibility=hidden.map(o=>o.visible);mesh.visible=false;hidden.forEach(o=>o.visible=false);
 camera.updateMatrixWorld();matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 dirty=dirty||!matrix.equals(previous)||scene.environment!==lastEnvironment;lastEnvironment=scene.environment;
 try{if((dirty&&time-last>.075)||time-last>=profile.reflectionInterval/Math.max(.45,adaptive*adaptive)||time<last){measure('reflection',()=>reflect(renderer,scene,camera));u.mirrorMatrix.value.copy(reflector.material.uniforms.textureMatrix.value).multiply(inversePlane);last=time;}
 if(dirty)measure('refraction',()=>{const layers=camera.layers.mask,background=scene.background,autoShadow=renderer.shadowMap.autoUpdate,shadowDirty=renderer.shadowMap.needsUpdate;try{camera.layers.set(1);scene.background=null;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;renderer.setRenderTarget(refraction);renderer.render(scene,camera);previous.copy(matrix);dirty=false;}finally{camera.layers.mask=layers;scene.background=background;renderer.shadowMap.autoUpdate=autoShadow;renderer.shadowMap.needsUpdate=shadowDirty;}});}finally{renderer.setRenderTarget(old);mesh.visible=true;hidden.forEach((o,i)=>o.visible=visibility[i]);}},dispose(){disposed=true;refraction.depthTexture.dispose();}};
}
