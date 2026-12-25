import * as T from '../vendor/three.module.js';
import {DRACOLoader} from '../vendor/addons/loaders/DRACOLoader.js';
import {ownTree} from './resources.js';
import {landingNet} from './landing-net.js';
import {splash} from './splash.js';

async function loadTackle(assets,quality){
 const path='vendor/addons/libs/draco/gltf/';
 const file='map-assets/summer-pond/tackle-'+quality+'.glb';
 const [bytes]=await Promise.all([assets.bytes(file),assets.bind(path+'draco_wasm_wrapper.js'),assets.bind(path+'draco_decoder.wasm')]);
 const decoder=new DRACOLoader(assets.manager).setWorkerLimit(1).setDecoderPath(new URL('../'+path,import.meta.url).href);
 try{
   assets.gltf.setDRACOLoader(decoder);
   return await assets.load(file,()=>assets.gltf.parseAsync(bytes.slice(0),''));
 }finally{decoder.dispose();}
}

function finish(m){
 const grain=m.name==='cork'?1:m.name==='canvas'?2:m.name==='leather'?3:0;
 if(!grain)return;
 m.customProgramCacheKey=()=> 'lake-grain-'+grain;
 m.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 mm;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmm=position*1000.;');
   s.fragmentShader='varying vec3 mm;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 f=floor(mm*vec3(.42,.46,2.));
     float grain=fract(sin(dot(f,vec3(13.52,36.71,21.37)))*1347.6);
     float weave=sin(mm.z*4.)*cos((mm.x+mm.y)*4.);
     diffuseColor.rgb*=GRAIN;
   `.replace('GRAIN',grain===1?'(.9+.12*sin(mm.z*2.)-.46*step(.91,grain)+.18*grain)':grain===2?'(.85+.23*weave+.21*grain)':'(.8+.36*grain)'));
 };
}
export async function tackle({assets,scope,camera,quality,water}){
 const {scene:model}=await loadTackle(assets,quality);
 assets.controller.signal.throwIfAborted();
 const idle=camera.getObjectByName('idle-tackle');
 const legacy=idle?.children.slice()??[];
 const rig=new T.Group(),local=new T.Group(),crank=new T.Group(),hand=new T.Group();
 local.matrixAutoUpdate=false;
 local.add(rig);(idle??camera).add(local);
 scope.own({dispose(){local.removeFromParent();for(const o of legacy)idle.add(o);}});
 for(const o of legacy)idle.remove(o);
 rig.name='lake-tackle';
 rig.add(model,crank,hand);
 crank.position.set(-.032,-.083,-.02);
 // Copy the hardware before separating the animated crank and the two hands.
 const waiting=new T.Group();
 waiting.name='waiting-tackle';
 const hardware=new Set(['cork','alloy','silver','brass','braid','rubber']);
 const done=new Set();
 for(const o of [...model.children]){
   if(hardware.has(o.material.name))waiting.add(o.clone());
   if(o.name.startsWith('Winding')){
     if(['alloy','silver','brass'].includes(o.material.name)){crank.add(o);o.position.sub(crank.position);}
     else hand.add(o);
   }
   if(!done.has(o.material)){finish(o.material);done.add(o.material);}
 }
 const metal=new T.MeshStandardMaterial({color:0x999b98,metalness:.86,roughness:.23});
 const carbon=new T.MeshStandardMaterial({color:0x25323c,metalness:.53,roughness:.28});
 const gold=new T.MeshStandardMaterial({color:0xc08948,metalness:.74,roughness:.24});
 const shaft=new T.Group();rig.add(shaft);
 const count=quality==='high'?32:20;
 const rod=new T.Mesh(new T.CylinderGeometry(.0028,.012,1,quality==='high'?14:9,count,true),carbon);
 shaft.add(rod);rod.frustumCulled=false;
 const pos=rod.geometry.attributes.position,base=pos.array.slice();
 const stations=[.12,.34,.53,.69,.82,.92,1];
 const guides=stations.map(u=>{
   const ring=new T.Group(),radius=.018-.011*u;
   const eye=new T.Mesh(new T.TorusGeometry(radius,.00185,6,20),metal);
   const wrap=new T.Mesh(new T.CylinderGeometry(.013-.009*u,.013-.009*u,.018,12),gold);
   wrap.rotation.x=Math.PI/2;
   const stem=new T.Mesh(new T.CylinderGeometry(.0019,.0024,radius,6),metal);
   stem.position.y=-radius*.5;eye.position.y=-radius*2;
   ring.add(eye,stem,wrap);shaft.add(ring);return {ring,eye,u};
 });
 const wire=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:9},()=>new T.Vector3())),new T.LineBasicMaterial({color:0xd6d8be,transparent:true,opacity:.77}));
 wire.frustumCulled=false;shaft.add(wire);ownTree(scope,shaft);
 const tip=new T.Vector3(),v=new T.Vector3(),knob=new T.Vector3(-.162,-.08,-.057);
 const rest=.085;
 let load=0,previous=0;
 function bend(tension,drop){
   function point(u){return v.set(0,-tension*u*u*(.42+.58*u),-.177-2.52*u+tension*tension*.24*u*u*u);}
   for(let i=0;i<pos.count;i++){
     const u=base[i*3+1]+.5,p=point(u);
     pos.setXYZ(i,base[i*3],p.y+base[i*3+2],p.z);
   }
   pos.needsUpdate=true;rod.geometry.computeVertexNormals();
   const line=wire.geometry.attributes.position;line.setXYZ(0,0,-.061,-.136);
   guides.forEach(({ring,eye,u},i)=>{
     ring.position.copy(point(u));ring.rotation.x=-Math.atan(tension*(.84*u+1.74*u*u)/2.52);
     v.copy(eye.position).applyQuaternion(ring.quaternion).add(ring.position);
     line.setXYZ(i+1,v.x,v.y,v.z);
   });
   line.setXYZ(8,v.x,v.y-drop,v.z);line.needsUpdate=true;
   return v;
 }
 // Freeze one unloaded pose for all three stands. Only the blank and line
 // need independent buffers, as the hand-held rod bends during a fight.
 waiting.rotation.x=.095;
 const lastEye=bend(rest,0).clone().applyQuaternion(waiting.quaternion);
 const fixed=shaft.clone();
 for(const part of fixed.children){
   if(part.isMesh||part.isLine)part.geometry=scope.own(part.geometry.clone());
 }
 waiting.add(fixed);
 // Hold the rear grip clear of the bank without blocking the reel or guide line.
 const stand=new T.Group();
 stand.add(waiting);
 const post=new T.Mesh(new T.CylinderGeometry(.011,.014,1.2,12),carbon);
 post.position.set(0,-.637,.17);
 const socket=new T.Mesh(new T.CylinderGeometry(.024,.024,.126,16,1,true),metal);
 socket.rotation.x=Math.PI/2+waiting.rotation.x;
 socket.position.set(0,-.016,.17);
 const collar=new T.Mesh(new T.TorusGeometry(.024,.0025,6,20),gold);
 collar.position.set(0,-.01,.107);collar.rotation.x=waiting.rotation.x;
 stand.add(post,socket,collar);
 for(const piece of [post,socket,collar])scope.own(piece.geometry);
 const net=landingNet(scope,quality==='high',model);
 const spray=water?.uniforms?.daylight?splash(scope,quality==='high',water.uniforms):null;
 let mounted,mountedWaves;
 function detach(){
   mounted?.setWaitingModel();mounted?.setNetModel();mountedWaves?.setDetail(null);
 }
 scope.own({dispose:detach});
 function update(t,gear){
   const {props,s}=gear??{},active=props?.held.visible??false;
   const parent=active?camera:idle??camera;
   if(local.parent!==parent)parent.add(local);
   local.matrix.identity();
   if(parent===idle){idle.updateMatrix();local.matrix.copy(idle.matrix).invert();}
   local.matrixWorldNeedsUpdate=true;
   const dt=T.MathUtils.clamp(t-previous,0,.1);previous=t;
   const fight=active&&s.state==='fighting';
   const pull=fight&&s.struggling ? .18+Math.min(.22,s.profile.strength.amount*.045)+.025*Math.sin(t*17) : 0;
   const tension=fight ? .26+pull+(s.reeling ? .12 : 0) : rest;
   load+=(tension-load)*(1-Math.exp(-10*dt));
   const yaw=fight?Math.atan2(Math.sin(s.rodYaw-camera.rotation.y),Math.cos(s.rodYaw-camera.rotation.y)):0;
   rig.position.set(.218,-.166+.004*Math.sin(t*1.15),-.52);
   rig.rotation.set(.395+(active?props.held.rotation.x:0)+load*.32,.231+yaw,0,'YXZ');
   if(fight&&s.reeling)crank.rotation.x-=dt*6;
   hand.position.copy(knob).sub(crank.position).applyQuaternion(crank.quaternion).add(crank.position).sub(knob);
   bend(load,active?0:.45);
   const entries=water?.uniforms.entry.value;
   if(entries)for(const p of entries)p.set(999,0,999);
   if(!props)return;
   if(mounted!==props){
     detach();
     mounted=props;mountedWaves=gear.waves;
     mounted.setNetModel(net.head);mountedWaves?.setDetail(spray);
     mounted.setWaitingModel(stand,lastEye);
   }
   if(props.net.visible)net.pose(camera);
   if(entries)props.ground.forEach((p,i)=>{if(p.marker.visible)entries[i].copy(p.marker.position);});
   if(active){
     props.held.visible=false;
     tip.copy(v);rig.localToWorld(tip);
     const end=v.fromArray(props.mainLine.data,72);
     props.drawLine(props.mainLine,tip,end,fight?.055:.3);
     if(fight&&entries)entries[3].copy(end);
   }
 }
 update.rig=rig;
 return update;
}
