import * as T from '../../vendor/three.module.js';
import {Reflector} from '../../vendor/addons/objects/Reflector.js';
import {opticalWater} from '../water.js';
import {classicRipples} from '../classic-outdoors.js';
import {classicSample} from './config.js';
import {grid} from './coast.js';

// Turquoise channel, amber tidal flats and a narrow line of broken wavelets.
const lagoon=`
 float coast=smoothstep(6.,32.,dist);
 float tide=sin(p.x*2.5+p.y*7.+time*1.55+sin(p.x*5.));
 float film=1.-smoothstep(.0,.042,abs(depth-.032-.015*tide));
 float glint=pow(max(0.,dot(normalize(vec3(d.x*3.,1.,d.y*3.)),normalize(eye+vec3(.58,.23,-.93)))),1350.);
 vec3 foam=(film*max(0.,tide)*.14+glint*1.25)*sunTint;
`;
const transmission=lagoon+`
 vec3 absorb=vec3(1.92,1.01,.92);
 vec3 tr=exp(-absorb*path);
 vec3 scatter=mix(vec3(.049,.155,.145),vec3(.025,.17,.201),coast);
 vec3 body=mix(scatter*(.1+.9*daylight),texture2D(sceneColor,uv).rgb,tr);
`;
export function createWater(scope,profile){
 return opticalWater(scope,profile,grid(scope,true),0,transmission,'1.',{
   slope:'d=1.54*d+.013*slope(p*4.6+sin(p.yx*2.6),time*2.32)*(1.-smoothstep(9.,35.,dist));',
   reflectedLight:'sky*=mix(vec3(1.),vec3(.39,.52,.58),daylight*smoothstep(5.,18.,dist));',
   extraLight:'+foam'
 });
}

export function classicWater(scope,scene,camera,renderer,details){
 const mirror=scope.own(new Reflector(scope.own(new T.PlaneGeometry(1,1)),{
   textureWidth:416,textureHeight:234,multisample:0,clipBias:.002
 }));
 mirror.getRenderTarget().texture.type=T.UnsignedByteType;
 mirror.rotation.x=-Math.PI/2;mirror.updateMatrixWorld(true);
 const inverse=mirror.matrixWorld.clone().invert();
 const uniforms={time:{value:0},reflection:{value:mirror.getRenderTarget().texture},project:{value:new T.Matrix4()}};
 const mat=scope.own(new T.ShaderMaterial({uniforms,
   vertexShader:`attribute float bed;uniform mat4 project;
   varying vec3 pos;varying float depth;varying vec4 reflected;
   void main(){
     pos=position;depth=bed;reflected=project*vec4(pos,1.);
     gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
   }`,
   fragmentShader:`uniform float time;uniform sampler2D reflection;
   varying vec3 pos;varying float depth;varying vec4 reflected;
   void main(){
     vec2 p=pos.xz;
     vec3 vWorld=pos;
     ${classicRipples}
     vec2 uv=reflected.xy/reflected.w+vec2(swell*.0026+wave*.002+chop*.003,(norm*.006+chop*.004)*(.54+.46*fine));
     vec3 sky=texture2D(reflection,clamp(uv,.002,.998)).rgb;
     float angle=clamp((cameraPosition.y-pos.y)/distanceToEye,0.,1.);
     vec3 tint=mix(vec3(.13,.22,.125),vec3(.006,.155,.193),smoothstep(0.,1.25,depth));
     vec3 c=mix(tint,sky*vec3(.53,.84,.73),.19+.54*pow(1.-angle,2.));
     float flash=smoothstep(1.38,2.2,norm+.41*chop+.34*sin(p.x*9.+p.y*51.-t));
     c+=tint*.098*norm+vec3(.19,.26,.21)*flash*fine;
     gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`
 }));
 const mesh=new T.Mesh(grid(scope,true,classicSample),mat);
 mesh.name='island-tide';mesh.userData.weatherWater=true;
 const hidden=[mesh,...details],saved=new Array(hidden.length);
 return {mesh,update(t){uniforms.time.value=t;},renderReflection({before,after}={}){
   if(!renderer||!camera)return;
   before?.();hidden.forEach((o,i)=>{saved[i]=o.visible;o.visible=false;});
   try{
     camera.updateMatrixWorld();mirror.onBeforeRender(renderer,scene,camera);
     uniforms.project.value.copy(mirror.material.uniforms.textureMatrix.value).multiply(inverse);
   }finally{hidden.forEach((o,i)=>{o.visible=saved[i];});after?.();}
 }};
}
