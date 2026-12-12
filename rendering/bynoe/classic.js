import * as T from '../../vendor/three.module.js';
import {ResourceScope} from '../resources.js';
import {terrain,grove,roots} from './terrain.js';
import {rng,riverBank,elevation} from './config.js';
export function createMap(parent){
 const scope=new ResourceScope(),scene=new T.Group(),r=rng(),m=new T.Object3D();
 const mat=color=>scope.own(new T.MeshStandardMaterial({color,flatShading:true}));
 scene.name='map-bynoe-harbour';
 const sun=new T.DirectionalLight('#fff6d2',2.5);sun.position.set(-35,60,20);
 scene.add(sun,new T.HemisphereLight('#e5f4ff','#84704f',1.92),terrain(scope,mat('#a18356'),true),roots(scope,true));
 const trunks=[],leaves=[],rocks=[],logs=[];
 for(let i=0;i<780;i++){
  const s=i%2?-1:1,z=-49+108*r(),x=riverBank(z,s)+(1.5+r()*7)*s,h=.45+r()*1.4;
  if(Math.hypot(x-9.35,z-25)>4)leaves.push([x,elevation(x,z),z,h*1.2,h,h*.8,0,r()*5,0,['#47692c','#63813b','#385123'][i%3]]);
 }
 for(const [x,z,h] of grove()){
  const y=elevation(x,z);
  trunks.push([x,y+h*.26,z,.32,h*.58,.32,0,0,0,'#64482f']);
  for(let i=0;i<5;i++){
   const a=i*2.39,s=h*(.16+r()*.15);
   leaves.push([x+Math.sin(a)*h*.17,y+h*(.55+r()*.35),z+Math.cos(a)*h*.17,s*1.21,s*.87,s,r(),a,r(),['#426e33','#597b37','#385d29','#73954a'][i%4]]);
  }
 }
 for(let i=0;i<136;i++){
  const z=r()*52-12,s=i%2?-1:1,x=riverBank(z,s)+r()*s,d=.09+r()*.33;
  rocks.push([x,elevation(x,z),z,d,d*.55,d*.8,0,r()*6,0,'#685d50']);
 }
 for(const [z,s] of [[21,1],[27,1],[23,-1]])logs.push([riverBank(z,s)-s*1.5,.09,z,.17,4,.16,.04,.54,s*1.39,'#594332']);
 function batch(g,list){
  const group=scope.own(new T.InstancedMesh(scope.own(g),mat('#ffffff'),list.length));
  list.forEach(([x,y,z,sx,sy,sz,rx,ry,rz,c],i)=>{
   m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.scale.set(sx,sy,sz);m.updateMatrix();
   group.setMatrixAt(i,m.matrix);group.setColorAt(i,new T.Color(c));
  });scene.add(group);
 }
 batch(new T.CylinderGeometry(.52,1,1,7),trunks);batch(new T.IcosahedronGeometry(),leaves);batch(new T.DodecahedronGeometry(),rocks);batch(new T.CylinderGeometry(.55,1,1,6),logs);
 const time={value:0},water=scope.own(new T.ShaderMaterial({uniforms:{time},
 vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
 fragmentShader:`varying vec3 p;uniform float time;void main(){
 float v=sin(p.z*13.+sin(p.x*5.+time)+time)+sin(p.x*8.+p.z*17.-time);
 gl_FragColor=vec4(mix(vec3(.1,.21,.16),vec3(.38,.53,.42),.26+.048*v+.39*smoothstep(2.,24.,distance(cameraPosition,p))),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}));
 const sheet=new T.Mesh(scope.own(new T.PlaneGeometry(47,190)),water);sheet.userData.weatherWater=true;sheet.rotation.x=-Math.PI/2;scene.add(sheet);
 const {background,fog}=parent;
 parent.background=new T.Color('#bbd9df');parent.fog=new T.Fog('#c0d6c1',22,86);
 parent.add(scene);
 let disposed=false;
 return {
  setQuality(){},renderReflection(){},update(t){time.value=t;},
  getDiagnostics:()=>({backend:'classic',chairs:[],treeCount:trunks.length,waterMeshes:1,decorationColliders:0,disposed}),
  dispose(){
   if(disposed)return;
   disposed=true;scene.removeFromParent();scene.clear();scope.dispose();
   parent.background=background;parent.fog=fog;
  }
 };
}
