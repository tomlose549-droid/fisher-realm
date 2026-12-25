import * as T from '../vendor/three.module.js';
import {ownTree} from './resources.js';

// Reuse the event clock, shared effects pool and the current map's sunlight.
// No screen captures or textures; the actual surface normal carries the wake.
const noise=`
 float hash(vec2 p){
   vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
 }
 float grain(vec2 p){
   vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }`;
const lighting=`
 uniform float daylight;
 uniform vec3 sunTint,sunDirection;
 vec3 sprayLight(float glint){
   vec3 ambient=mix(vec3(.063,.105,.16),vec3(.62,.79,.84),sqrt(daylight));
   return ambient+sunTint*(.24+glint*1.8);
 }`;
const sheetVertex=`
 attribute vec4 centerAge,shape;
 varying vec3 v;
 varying vec2 plane;
 varying vec3 world;
 void main(){
   float p=centerAge.w,seed=shape.z;
   float a=uv.x*6.2831853;
   vec2 axis=vec2(cos(shape.w),sin(shape.w));
   mat2 heading=mat2(axis,vec2(-axis.y,axis.x));
   vec2 delta=position.xy;
   float y=0.;
   #ifdef CROWN
     float t=uv.y;
     vec2 dir=vec2(cos(a),sin(a));
     float cusp=sin(7.*a+seed)+.53*sin(13.*a-seed)+.45*sin(a*21.+seed*2.);
     float amp=clamp(.49+.28*cusp,.065,1.);
     y=t*shape.y*amp;
     delta=dir*(.65+.23*t*t+.11*cusp+.14*sin(3.*a+seed));
   #endif
   plane=delta;
   world=centerAge.xyz+vec3(0.,y,0.);
   world.xz+=heading*(delta*shape.x);
   v=vec3(p,seed,uv.y);
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`;
const sheetFragment=lighting+noise+`
 varying vec3 v,world;
 varying vec2 plane;
 void main(){
   float p=v.x;
   vec2 q=plane+v.y;
   float rough=grain(q*7.+p*1.7);
   float speck=grain(q*37.+rough*3.);
   #ifdef CROWN
     float thin=v.z;
     vec3 n=normalize(cross(dFdx(world),dFdy(world)));
     vec3 eye=normalize(cameraPosition-world);
     float edge=pow(1.-abs(dot(eye,n)),2.);
     float gloss=pow(max(0.,dot(n,normalize(eye+sunDirection))),22.);
     float lace=smoothstep(.28,.81,rough*.52+speck*.48+thin*.21);
     float rim=smoothstep(.77,1.,thin);
     float alpha=(.13+.52*lace+.32*rim+.17*edge)*(1.-smoothstep(.4,1.,p));
     alpha*=smoothstep(.1,.34,speck+rough*.37-.22*p);
     vec3 color=sprayLight(gloss+.31*rim+.16*edge)*(.43+.56*lace);
   #else
     float r=length(plane);
     float d=r-.82+(rough-.5)*.21+(speck-.5)*.055;
     float lace=exp(-abs(d)*23.)+.46*exp(-abs(d+.16)*36.);
     float boil=(1.-smoothstep(.0,.8,r))*(1.-smoothstep(.14,.86,p));
     float fizz=smoothstep(.21,.79,speck*.67+rough*.33);
     float alpha=min(1.,lace*(.19+fizz)+boil*(.18+.74*fizz))*(1.-p)*.95;
     vec3 color=sprayLight(.24*fizz);
   #endif
   if(alpha<.01)discard;
   gl_FragColor=vec4(color,alpha);
   #include <colorspace_fragment>
 }`;

// GPU sprites have a bright sun-facing lip, a clear body, and a short tail
// aligned with their projected velocity instead of a uniform white disk.
const dropVertex=`
 attribute vec4 motion;
 varying vec4 particle;
 void main(){
   vec4 mv=modelViewMatrix*vec4(position,1.);
   vec2 speed=(modelViewMatrix*vec4(motion.xyz,0.)).xy;
   float size=abs(motion.w);
   particle=vec4(normalize(speed+vec2(.0001)),min(2.65,1.+.32*length(speed)),sign(motion.w));
   gl_PointSize=clamp(size*1000./max(1.,-mv.z),1.65,24.);
   gl_Position=projectionMatrix*mv;
 }`;
const dropFragment=lighting+`
 varying vec4 particle;
 void main(){
   vec2 d=(gl_PointCoord-.5)*vec2(2.,-2.);
   vec2 u=vec2(dot(d,vec2(particle.y,-particle.x))*particle.z,dot(d,particle.xy));
   float r=dot(u,u);
   if(r>1.)discard;
   float highlight=pow(max(0.,1.-length(u-vec2(-.23,.38))),4.);
   float a=(.18+.48*r+highlight)*(1.-smoothstep(.62,1.,r));
   if(particle.w<0.)a=.11*(1.-r);
   gl_FragColor=vec4(sprayLight(.14+highlight*3.),a);
   #include <colorspace_fragment>
 }`;

export function splash(scope,high,water){
 const root=new T.Group();
 root.name='dynamic-spray';
 const {daylight,sunTint,sunDirection,splashFronts,splashCount}=water;
 const uniforms={daylight,sunTint,sunDirection};
 function sheets(crown){
   const base=new T.PlaneGeometry(2,2,crown?(high?112:64):1,crown?(high?5:3):1);
   const g=new T.InstancedBufferGeometry().copy(base);
   base.dispose();
   const stream=()=>new T.InstancedBufferAttribute(new Float32Array(24*4),4).setUsage(T.DynamicDrawUsage);
   const centers=stream(),shapes=stream();
   g.setAttribute('centerAge',centers);g.setAttribute('shape',shapes);
   const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms,
     defines:crown?{CROWN:1}:{},vertexShader:sheetVertex,fragmentShader:sheetFragment});
   material.forceSinglePass=true;
   const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;
   mesh.name=crown?'breaking-sheets':'surface-froth';
   mesh.renderOrder=crown?4:3;mesh.visible=false;root.add(mesh);
   let n=0;
   return {
     add(x,y,z,p,r,h,seed,yaw){
       centers.setXYZW(n,x,y,z,p);shapes.setXYZW(n++,r,h,seed,yaw);
     },
     flush(){
       mesh.visible=n>0;g.instanceCount=n;
       if(n){centers.needsUpdate=true;shapes.needsUpdate=true;}
       n=0;
     }
   };
 }
 const foam=sheets(false),crown=sheets(true);
 const capacity=24*96,g=new T.BufferGeometry();
 const xyz=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
 const motion=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',xyz);g.setAttribute('motion',motion);
 const drops=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,vertexShader:dropVertex,fragmentShader:dropFragment}));
 drops.frustumCulled=false;drops.renderOrder=5;drops.name='ballistic-spray';drops.visible=false;root.add(drops);
 ownTree(scope,root);
 let n=0;
 function update(pool,time,level){
   n=0;splashCount.value=0;
   // Only the most recent crests perturb the reflection and refraction.
   let newest=-1;
   for(let i=0;i<pool.length;i++)if(pool[i].at<=time&&(newest<0||pool[i].at>pool[newest].at))newest=i;
   for(let i=0;i<pool.length;i++){
     const slot=pool[(newest-i+pool.length)%pool.length];
     const {at,settings:s,strength:k,kind,yaw}=slot;
     const age=time-at;
     slot.group.visible=!!s&&age>=0&&age<s.life;
     if(!slot.group.visible)continue;
     const {x,z}=slot.group.position,p=age/s.life;
     const churn=kind==='net'&&k>.9,trail=kind==='trail';
     const seed=at%13*3.19;
     const r=(.075+s.radius*Math.pow(p,.68))*k;
     const radius=churn?r*1.3:r;
     foam.add(x,level+.009,z,p,radius,0,seed,yaw);
     if(splashCount.value<4){
       splashFronts.value[splashCount.value++].set(x,z,radius*.82,(1-p)*k*(s.quiet?.048:.126));
     }
     if(s.quiet&&!churn)continue;
     const height=churn?.26:s.height*k*(trail?.7+.28*Math.sin(13*at):1);
     const t=age/(.26+Math.sqrt(height)*.32);
     if(t<1)crown.add(x,level+.006,z,t,(.12+.72*t)*Math.sqrt(height),height*2.6*t*(1-t),seed,yaw);
     const amount=churn?32:Math.min(96,Math.ceil(slot.particles*1.55));
     const count=high?amount:Math.ceil(amount*.68);
     for(let j=0;j<count;j++){
       const dt=age-.014*(j%6);
       if(dt<=0)continue;
       const a=j*2.399963+seed;
       const scatter=.5+.5*Math.sin(j*71.73+seed*31.71);
       const vy=Math.sqrt(19.62*height*(.12+.88*scatter*scatter));
       const dy=dt*(vy-4.905*dt);
       if(dy<=0)continue;
       const drift=trail?1.48*k:0;
       const v=(.46+1.38*(.5+.5*Math.sin(j*27.37+seed)))*Math.sqrt(height);
       const vx=Math.cos(a)*v+Math.sin(yaw)*drift,vz=Math.sin(a)*v+Math.cos(yaw)*drift;
       xyz.setXYZ(n,x+dt*vx,level+.017+dy,z+dt*vz);
       const size=(.013+.037*(j%5)/4)*Math.sqrt(k);
       motion.setXYZW(n++,vx,vy-9.81*dt,vz,j%6===0?-2.6*size:size);
     }
   }
   foam.flush();crown.flush();
   drops.visible=n>0;g.setDrawRange(0,n);
   if(n){xyz.needsUpdate=true;motion.needsUpdate=true;}
 }
 return {root,update,get particles(){return n;}};
}
