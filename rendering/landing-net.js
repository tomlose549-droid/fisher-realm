import * as T from '../vendor/three.module.js';
import {mergeGeometries} from '../vendor/addons/utils/BufferGeometryUtils.js';
import {ownTree} from './resources.js';

const V=T.Vector3,turn=Math.PI*2;

// A view owns the entire tool. Batch the many strands, lashings and fittings
// once by finish, keeping the moving basket separate from the rigid hoop.
export function landingNet(scope,high,model){
 const head=new T.Group(),shaft=new T.Group(),bag=new T.Group();
 head.name='woven-landing-net';bag.name='net-pocket';shaft.name='net-shaft';
 shaft.position.z=.61;head.add(bag,shaft);
 const steps=high?144:84,sides=high?12:8,knots=high?48:34;
 function finish(name,color,metalness,roughness){
   const m=new T.MeshStandardMaterial({color,metalness,roughness});
   m.name=name;return m;
 }
 const graphite=finish('braided-carbon','#30404a',.54,.28);
 const brass=finish('anodized-bronze','#d59b56',.78,.27);
 const chrome=finish('brushed-steel','#bec9c8',.86,.21);
 const rubber=finish('neoprene','#202a30',.04,.72);
 const twine=finish('wet-braid','#4e6356',.09,.38);
 const selvage=finish('rim-binding','#ac8960',.12,.51);
 const cork=finish('scorched-cork','#ba8a55',.02,.72);
 // Grain is in local space so it travels with the grip as the pole turns.
 for(const m of [cork,graphite]){
   m.customProgramCacheKey=()=>m.name;
   m.onBeforeCompile=s=>{
     s.vertexShader='varying vec3 toolPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntoolPos=position;');
     s.fragmentShader='varying vec3 toolPos;\n'+s.fragmentShader.replace('#include <color_fragment>',
       '#include <color_fragment>\n'+(m===cork?
       `vec3 mm=toolPos*vec3(360.,360.,970.);
        float pore=fract(sin(dot(floor(mm),vec3(17.7,31.1,9.3)))*425.31);
        diffuseColor.rgb*=.87+.16*pore-.35*step(.93,pore)+.08*sin(mm.z*.32);`:
       `vec2 w=vec2(toolPos.z,length(toolPos.xy)+toolPos.x)*710.;
        diffuseColor.rgb*=.94+.16*sin(w.x+w.y)*sin(w.x-w.y);`));
   };
 }
 const batches=new Map();
 function part(parent,material,g){
   if(!batches.has(parent))batches.set(parent,new Map());
   const parts=batches.get(parent);
   if(!parts.has(material))parts.set(material,[]);
   parts.get(material).push(g);
 }
 function tube(parent,m,path,r,n,radial=sides,closed=false){
   part(parent,m,new T.TubeGeometry(new T.CatmullRomCurve3(path,closed),n,r,radial,closed));
 }
 function hoop(a,r=1,y=0){
   const c=Math.cos(a);
   return new V(.536*r*Math.sin(a)*(1-.16*c),y,.632*r*c);
 }
 function rail(m,r,y,gauge,parent=head){
   tube(parent,m,Array.from({length:40},(_,i)=>hoop(turn*i/40,r,y)),gauge,steps,sides,true);
 }
 rail(graphite,1,0,.019);
 rail(brass,.978,.013,.004);
 rail(chrome,1.018,.014,.0028);
 rail(rubber,.994,-.022,.01);
 rail(selvage,.988,-.039,.0045,bag);
 // Two counter-wound families form diamond apertures. Each crossing sits on
 // the same ring; a tiny alternating offset carries one cord over the other.
 const rows=high?18:13;
 for(let i=0;i<knots;i++){
   const a=turn*i/knots;
   const lashing=[];
   for(let k=0;k<=12;k++){
     const b=k*turn/12;
     lashing.push(hoop(a+.015*(k/12-.5),1+.041*Math.sin(b),-.01-.035*Math.cos(b)));
   }
   tube(head,selvage,lashing,.003,high?15:9,high?6:4);
   for(const sign of [-1,1]){
     const strand=[];
     for(let j=0;j<=rows;j++){
       const u=j/rows,angle=a+sign*Math.PI*j/knots;
       const r=.988*Math.pow(Math.cos(u*1.48),.83)*(1+.026*u*Math.sin(8*angle+u*3));
       const p=hoop(angle,r+sign*(j%2?1:-1)*.003,-.039-.608*Math.sin(1.47*u));
       p.z-=u*u*.065;
       strand.push(p);
     }
     strand.push(new V(0,-.653,-.065));
     tube(bag,twine,strand,high?.00255:.00325,(rows+1)*(high?2:1),high?5:4);
   }
 }
 // Forked socket, captured pivot, collar and rivet caps.
 for(const sign of [-1,1]){
   const anchor=hoop(sign*.36);
   tube(head,graphite,[anchor,new V(sign*.118,0,.632),new V(sign*.05,.012,.685),new V(0,.034,.732)],.024,15);
   tube(head,brass,[anchor.clone().setY(.021),new V(sign*.11,.022,.632),new V(sign*.034,.041,.701)],.0042,14,6);
   for(const [x,y,z] of [[.123,.021,.632],[.047,.039,.682]]){
     part(head,chrome,new T.CylinderGeometry(.011,.012,.009,12).translate(x*sign,y,z));
     part(head,rubber,new T.CylinderGeometry(.0045,.0045,.002,6).translate(x*sign,y+.005,z));
   }
 }
 const grip=new T.Group();shaft.add(grip);
 grip.name='net-grip';
 const collar=(m,z,length,r0,r1=r0,parent=shaft)=>part(parent,m,new T.CylinderGeometry(r1,r0,length,high?28:16).rotateX(Math.PI/2).translate(0,0,z));
 const extension=new T.Mesh(new T.CylinderGeometry(.016,.021,1,high?24:14).rotateX(Math.PI/2).translate(0,0,.5),graphite);
 extension.position.z=.23;extension.layers.enable(1);shaft.add(extension);
 part(head,graphite,new T.SphereGeometry(.045,16,10).translate(0,.014,.647));
 collar(rubber,.105,.19,.046,.031);
 collar(chrome,.174,.046,.039);
 collar(brass,.204,.014,.038);
 collar(graphite,.252,.081,.037,.03);
 for(let i=0;i<6;i++)collar(rubber,.222+i*.01,.004,.038-i*.001);
 collar(brass,.302,.012,.028);
 collar(cork,0,.394,.018,.021,grip);
 for(const z of [-.212,.214]){
   collar(rubber,z,.035,.023,.022,grip);
   collar(brass,z*.914,.007,.022,.022,grip);
   collar(chrome,z*1.08,.004,.021,.021,grip);
 }
 for(let i=0;i<6;i++)collar(rubber,-.185+i*.008,.002,.019,.019,grip);
 for(const [parent,parts] of batches)for(const [m,list] of parts){
   const geometry=mergeGeometries(list);
   for(const g of list)g.dispose();
   const mesh=new T.Mesh(geometry,m);mesh.name='net-'+m.name;
   mesh.layers.enable(1);parent.add(mesh);
 }
 ownTree(scope,head);
 // Share the hand geometry and materials with the rod GLB. Its asset scope
 // owns them, so attach the clones only after registering the net's meshes.
 for(const part of model.children){
   if(/^Grip_(canvas|leather|nail|skin|thread|welt)$/.test(part.name))grip.add(part.clone());
 }
 // Pull the pocket under the rotating rim. The seam stays attached as the
 // bag lags behind the sweep and shudders under tension.
 const lean={value:new T.Vector2()};
 twine.onBeforeCompile=s=>{
   s.uniforms.pocketLean=lean;
   s.vertexShader='uniform vec2 pocketLean;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float sag=smoothstep(.04,.66,-position.y);
     transformed.xz+=pocketLean*sag;
     transformed.y+=sag*length(pocketLean)*.28;
   `);
 };
 const anchor=new V(),axis=new V(0,0,1);
 function pose(camera){
   const net=head.parent,roll=net.rotation.z;
   const {stage,time:t}=net.userData;
   const shake=stage==='net-struggling';
   // The grip stays in the right hand. Rotate the hoop about the shaft
   // instead of rolling the pole through the beach during a side scoop.
   camera.localToWorld(anchor.set(.204,-.17+(shake?.007*Math.sin(t*19):0),-.53));
   // A swivel between the ferrule and yoke keeps the mouth open to view.
   head.rotation.x=.08+(shake?.061*Math.sin(t*21):0);
   const direction=head.worldToLocal(anchor).sub(shaft.position);
   const reach=direction.length();
   shaft.quaternion.setFromUnitVectors(axis,direction.normalize());
   grip.position.z=reach;grip.rotation.z=-roll;
   extension.scale.z=Math.max(.02,reach-extension.position.z-.18);
   lean.value.set(-.28*Math.sin(roll)+(shake?.052*Math.sin(t*22):0),shake?.048*Math.cos(t*17):0);
 }
 return {head,pose};
}
