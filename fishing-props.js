import * as THREE from './vendor/three.module.js';
import {FISHING} from './fishing-rules.js';
const up=new THREE.Vector3(0,1,0),v=new THREE.Vector3(),end=new THREE.Vector3(),delta=new THREE.Vector3();
export function createFishingProps(root,{player,waterLevel,groundYaw=0}){
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.7,...extra}),cork=mat('#b79764'),carbon=mat('#30483c',{metalness:.35,roughness:.32}),metal=mat('#8a9387',{metalness:.65});
 function add(geometry,material,parent,p){const mesh=new THREE.Mesh(geometry,material);if(p)mesh.position.set(...p);parent.add(mesh);return mesh;}
 function beam(a,b,r,material,parent){v.set(...a);end.set(...b);delta.copy(end).sub(v);const m=add(new THREE.CylinderGeometry(r,r,delta.length(),8),material,parent);m.position.copy(v).add(end).multiplyScalar(.5);m.quaternion.setFromUnitVectors(up,delta.normalize());return m;}
 const points=[[0,-.25,.3],[0,0,0],[0,.23,-.7],[0,.43,-1.5],[0,.51,-2.2],[0,.53,-2.9]],held=new THREE.Group();held.name='independent-fishing-rod';root.add(held);
 for(let i=1;i<points.length;i++)beam(points[i-1],points[i],.025-i*.0035,i===1?cork:carbon,held);
 for(let i=2;i<points.length;i++){const p=points[i],m=add(new THREE.TorusGeometry(.035-i*.004,.004,5,12),metal,held,[0,p[1]-.025,p[2]]);m.rotation.x=.2;}
 const reel=add(new THREE.CylinderGeometry(.075,.075,.09,14),metal,held,[.07,-.04,.03]);reel.rotation.z=Math.PI/2;beam([.11,-.04,.03],[.17,-.11,.03],.009,metal,held);
 function makeLine(){const data=new Float32Array(75),geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(data,3).setUsage(THREE.DynamicDrawUsage));const line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:'#e4e9d5',transparent:true,opacity:.86}));line.frustumCulled=false;root.add(line);return {line,data};}
 function makeMarker(){const group=new THREE.Group();add(new THREE.SphereGeometry(.085,8,6),mat('#e7e3c6'),group,[0,.015,0]);add(new THREE.CylinderGeometry(.033,.04,.13,8),mat('#cb6450'),group,[0,.13,0]);root.add(group);return group;}
 const mainLine=makeLine(),ground=[];
 const defaultTip=new THREE.Vector3(...points.at(-1));
 for(let i=0;i<3;i++){
   const rod=new THREE.Group(),classic=held.clone();
   classic.name='classic-tackle';rod.add(classic);rod.name='waiting-rod-'+i;root.add(rod);
   const hit=add(new THREE.CylinderGeometry(.32,.32,3.3,8),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),rod,[0,.26,-1.45]);
   hit.rotation.x=Math.PI/2;hit.userData.rodSlot=i;
   ground.push({rod,classic,tip:defaultTip,hit,marker:makeMarker(),...makeLine()});
 }
 // A quality-specific view lends its meshes to the slots. Detach before either owner disposes.
 function setWaitingModel(model=null,eye=defaultTip){
   for(const p of ground){
     p.detail?.removeFromParent();
     p.detail=model?.clone();
     if(p.detail)p.rod.add(p.detail);
     p.classic.visible=!model;p.tip=eye;
     p.hit.position.y=model?eye.y*.5:.26;
     p.hit.rotation.x=Math.PI/2+(model?Math.atan2(eye.y,-eye.z):0);
     p.rod.position.y=player.y-(model?1:1.56);
     if(p.marker.visible)connectLine(p);
   }
 }
 const net=new THREE.Group();net.name='landing-net';root.add(net);
 const classicNet=new THREE.Group();net.add(classicNet);
 let detailNet=null;
 function setNetModel(model=null){
   detailNet?.removeFromParent();detailNet=model;classicNet.visible=!model;
   if(model)net.add(model);
   bubbles.material.uniforms.detail.value=!!model;
 }
 const rim=add(new THREE.TorusGeometry(.62,.026,6,32),metal,classicNet);rim.rotation.x=Math.PI/2;
 const mesh=add(new THREE.ConeGeometry(.61,.52,16,5,true),new THREE.MeshBasicMaterial({color:'#b4c8a3',wireframe:true,transparent:true,opacity:.58,depthWrite:false}),classicNet,[0,-.26,0]);mesh.rotation.z=Math.PI;
 beam([0,0,.6],[0,.14,2.1],.028,carbon,classicNet);beam([0,.14,1.7],[0,.14,2.2],.04,cork,classicNet);
 const bubbleData=new Float32Array(24*3),bubbleGeometry=new THREE.BufferGeometry();bubbleGeometry.setAttribute('position',new THREE.BufferAttribute(bubbleData,3).setUsage(THREE.DynamicDrawUsage));const bubbles=new THREE.Points(bubbleGeometry,new THREE.ShaderMaterial({transparent:true,depthWrite:false,
   uniforms:{detail:{value:false}},
   vertexShader:`uniform bool detail;
     void main(){
       vec4 mv=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*mv;
       gl_PointSize=clamp(60./max(1.,-mv.z),2.,8.);
       if(detail)gl_PointSize*=.4+.8*fract(float(gl_VertexID)*.382);
     }`,
   fragmentShader:`uniform bool detail;
     void main(){
       vec2 q=2.*(gl_PointCoord-.5);
       float r=length(q);
       float a=smoothstep(.35,.72,r)*(1.-smoothstep(.76,1.,r))*.65;
       if(detail){
         float glint=1.-smoothstep(.08,.43,length(q+vec2(.32,.4)));
         a=.58*a+glint+.23*(1.-smoothstep(.0,.96,r));
       }
       gl_FragColor=vec4(.91,.96,.89,a);
     }`}));bubbles.frustumCulled=false;bubbles.name='net-ready-bubbles';root.add(bubbles);
 const tip=new THREE.Vector3(),offset=new THREE.Vector3(),side=new THREE.Vector3();
 function drawLine(prop,from,target,sag=.25){for(let i=0;i<25;i++){const u=i/24,k=i*3;prop.data[k]=THREE.MathUtils.lerp(from.x,target.x,u);prop.data[k+1]=THREE.MathUtils.lerp(from.y,target.y,u)-Math.sin(u*Math.PI)*sag;prop.data[k+2]=THREE.MathUtils.lerp(from.z,target.z,u);}prop.line.geometry.attributes.position.needsUpdate=true;}
 function connectLine(p){
   p.rod.updateMatrixWorld(true);
   tip.copy(p.tip).applyMatrix4(p.rod.matrixWorld);
   drawLine(p,tip,p.marker.position);
 }
 function updateGround(rods,t){
   for(const p of ground)p.rod.visible=p.line.visible=p.marker.visible=false;
   for(const r of rods){
     const p=ground[r.slot],s=r.session;
     if(s.state==='casting')continue;
     offset.set((r.slot-1)*.7,p.detail?-1:-1.56,-.65).applyAxisAngle(up,groundYaw);
     p.rod.position.copy(player).add(offset);
     p.rod.rotation.set(s.state==='bite'?Math.sin(t*22)*.025:0,groundYaw,0);
     p.rod.visible=p.line.visible=p.marker.visible=true;
     p.marker.position.set(s.fishX,waterLevel+.095+(s.state==='bite'?Math.sin(t*24)*.12:Math.sin(t*2)*.015),s.fishZ);
     connectLine(p);
   }
 }
 function updateHeld(s,t){held.visible=mainLine.line.visible=true;offset.set(.34,-.47,-.12).applyAxisAngle(up,s.castYaw);held.position.copy(player).add(offset);held.rotation.set(.025,s.rodYaw,0);if(s.state==='casting')held.rotation.x+=Math.sin(Math.min(1,(t-s.castAt)/FISHING.flight)*Math.PI)*.7;held.updateMatrixWorld(true);return tip.set(...points.at(-1)).applyMatrix4(held.matrixWorld);}
 function updateNet(state,position,yaw,t){net.visible=['net-ready','net-scooping','net-struggling','caught'].includes(state);bubbles.visible=['net-ready','net-scooping','net-struggling'].includes(state);if(!net.visible)return;side.set(Math.cos(yaw),0,-Math.sin(yaw));let x=.85,roll=0,y=.1;if(state==='net-scooping'){const p=THREE.MathUtils.clamp((t-updateNet.startedAt)/.7,0,1);x=.85*(1-p);roll=-Math.sin(p*Math.PI)*Math.PI/2;y=.1-Math.sin(p*Math.PI)*.18+p*.3;}if(state==='net-struggling'||state==='caught'){x=0;y=.4+(state==='net-struggling'?Math.sin(t*24)*.025:0);}net.position.copy(position).addScaledVector(side,x);net.position.y+=y;net.rotation.set(0,yaw,roll);
   net.userData.stage=state;net.userData.time=t;
   for(let i=0;i<24;i++){const a=i*2.399963,r=.1+(i%5)*.045,k=i*3,life=(t*(.5+(i%3)*.1)+i/24)%1;bubbleData[k]=position.x+Math.cos(a)*r;bubbleData[k+1]=waterLevel+.015+life*(detailNet?.057:.16);bubbleData[k+2]=position.z+Math.sin(a)*r;}bubbleGeometry.attributes.position.needsUpdate=true;}
 function hide(){held.visible=mainLine.line.visible=net.visible=bubbles.visible=false;for(const p of ground)p.rod.visible=p.line.visible=p.marker.visible=false;}
 return {held,mainLine,ground,net,bubbles,drawLine,setWaitingModel,setNetModel,get detailedNet(){return !!detailNet;},updateGround,updateHeld,updateNet,hide,projectedPoint(slot,target){
   const p=ground[slot];p.rod.updateMatrixWorld(true);
   if(p.detail)target.copy(p.tip);else target.set(0,.5,-2.6);
   return target.applyMatrix4(p.rod.matrixWorld);
 }};
}
