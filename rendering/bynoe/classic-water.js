import * as T from '../../vendor/three.module.js';
import {Reflector} from '../../vendor/addons/objects/Reflector.js';
import {classic,MAP} from './config.js';
const {riverBank}=classic;

// One small planar capture, refreshed by the classic reflection scheduler.
// Bank distance drives the silt tint. No framebuffer copy or depth prepass.
export function makeTide(scope,scene,camera,renderer,details){
  const mirror=scope.own(new Reflector(scope.own(new T.PlaneGeometry(1,1)),{
    textureWidth:416,textureHeight:234,multisample:0,clipBias:.002
  }));
  // The small reflection only needs the silhouettes of trees and banks.
  mirror.getRenderTarget().texture.type=T.UnsignedByteType;
  mirror.rotation.x=-Math.PI/2;mirror.updateMatrixWorld(true);
  const inverse=mirror.matrixWorld.clone().invert();
  const uniforms={time:{value:0},reflection:{value:mirror.getRenderTarget().texture},project:{value:new T.Matrix4()}};
  const points=[],uv=[],indices=[];
  const {minZ,maxZ}=MAP.water;
  for(let i=0;i<=780;i++){
    const z=T.MathUtils.lerp(minZ,maxZ,i/780);
    for(const side of [-1,1]){
      points.push(riverBank(z,side)+side*.12,0,z);
      uv.push(side,0);
    }
    const n=i*2;
    if(i)indices.push(n-2,n,n-1,n-1,n,n+1);
  }
  const g=scope.own(new T.BufferGeometry());
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  const material=scope.own(new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      uniform mat4 project;
      varying vec3 p; varying vec4 reflected; varying float bank;
      void main(){
        p=position;bank=uv.x;reflected=project*vec4(p,1.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D reflection; uniform float time;
      varying vec3 p; varying vec4 reflected; varying float bank;
      void main(){
        vec3 view=normalize(cameraPosition-p);
        vec2 q=mat2(.78,.63,-.63,.78)*p.xz;
        float t=time*.74;
        float d=length(cameraPosition-p);
        float swell=sin(q.y*4.8+sin(q.x*2.+t)+t)+sin(p.x*4.-p.z*3.-t);
        float current=sin(q.y*16.+1.4*swell+sin(q.x*5.+t)+2.*t);
        float wave=sin(q.y*34.-3.*t+2.*sin(q.x*3.-t)+swell)+current;
        float detail=sin(q.x*12.+q.y*52.+wave*1.3+4.*t);
        vec2 ripple=vec2(.66*swell+current,.53*swell+wave+.4*detail);
        vec2 st=reflected.xy/reflected.w+ripple*vec2(.0036,.0042);
        vec3 trees=texture2D(reflection,clamp(st,.002,.998)).rgb;
        float shallow=smoothstep(.63,1.,abs(bank));
        float gold=smoothstep(-.35,.7,-bank+.23*sin(.54*p.z+.31*p.x)+swell*.03);
        vec3 silt=mix(vec3(.16,.148,.084),vec3(.43,.316,.138),gold);
        silt=mix(silt,vec3(.115,.086,.042),shallow*.76);
        float fresnel=pow(1.-view.y,2.);
        vec3 water=mix(silt*(1.+.048*wave+.025*swell),trees,.16+.415*fresnel);
        float glint=smoothstep(1.69,2.7,wave+detail*.76)*(1.-smoothstep(10.,31.,d));
        water+=vec3(.21,.201,.168)*glint*(1.-shallow)*(.34+.58*fresnel);
        water=mix(water,vec3(.54,.62,.55),smoothstep(20.,74.,d)*.66);
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  const sheet=new T.Mesh(g,material);
  sheet.name='bynoe-tide';sheet.userData.weatherWater=true;
  const hidden=[sheet,...details],saved=new Array(hidden.length);
  return {sheet,update(t){uniforms.time.value=t;},
    renderReflection({before,after}={}){
      if(!renderer||!camera)return;
      before?.();
      hidden.forEach((o,i)=>{saved[i]=o.visible;o.visible=false;});
      try{
        camera.updateMatrixWorld();
        mirror.onBeforeRender(renderer,scene,camera);
        uniforms.project.value.copy(mirror.material.uniforms.textureMatrix.value).multiply(inverse);
      }finally{hidden.forEach((o,i)=>{o.visible=saved[i];});after?.();}
    }
  };
}
