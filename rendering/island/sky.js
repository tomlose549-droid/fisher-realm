import * as T from '../../vendor/three.module.js';
import {ownTree} from '../resources.js';

// The HDR supplies light and rough reflections. At the open horizon use a
// cloud layer projected onto the sky so the solar haze also appears in water.
export function tradeSky(scope,low=false){
 const sky=new T.Mesh(new T.SphereGeometry(350,36,18),new T.ShaderMaterial({
   depthWrite:false,side:T.BackSide,
   vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
   fragmentShader:`varying vec3 dir;
   float hash(vec2 p){
      vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
   }
   float noise(vec2 p){
     vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),f.x),f.y);
   }
   float cloud(vec2 p){
     float n=0.,amp=.54;
     for(int j=0;j<${low?4:7};j++){
       n+=amp*noise(p);
       p=mat2(1.77,1.32,-1.32,1.77)*p;
       amp*=.49;
     }
     return n;
   }
   void main(){
     vec3 d=normalize(dir);
     vec2 p=d.xz/(.095+max(d.y,0.))*2.34;
     float a=cloud(p),lit=cloud(p+vec2(.055,-.06));
     vec3 blue=mix(vec3(.65,.865,1.01),vec3(.059,.235,.56),smoothstep(-.02,.48,d.y));
     float glow=pow(max(0.,dot(d,normalize(vec3(.6,.54,-1.)))),5.);
     blue+=vec3(.19,.16,.13)*glow;
     vec3 vapor=mix(vec3(.69,.81,.91),vec3(2.4,2.25,2.12),clamp(.49+4.3*(a-lit)+.32*glow,0.,1.));
     float cover=smoothstep(.59,.74,a)*smoothstep(.015,.083,d.y);
     gl_FragColor=vec4(mix(blue,vapor,cover),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`
 }));
 sky.userData.weatherSky=true;sky.frustumCulled=false;sky.renderOrder=-8;
 return ownTree(scope,sky);
}
