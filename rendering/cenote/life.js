import * as THREE from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,BANYAN,SKYLIGHT,rng,aperture,ceilingHeight} from './config.js';
import {limb,surface,foliage} from '../lake-woodland.js';
import {habitatLayout,habitatBed} from './habitat.js';

export function organicBranch(points,radii,detail=1){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),steps=detail?40:25,sides=detail?14:10,frames=curve.computeFrenetFrames(steps,false),pos=[],uv=[],idx=[];
 for(let j=0;j<=steps;j++){const t=j/steps,p=curve.getPointAt(t),f=t*(radii.length-1),k=Math.min(radii.length-2,Math.floor(f)),r=THREE.MathUtils.lerp(radii[k],radii[k+1],f-k);for(let i=0;i<=sides;i++){const a=i/sides*Math.PI*2,radius=r*(1+.075*Math.sin(a*7+t*9)+.035*Math.sin(a*11-t*13)),v=p.clone().addScaledVector(frames.normals[j],Math.cos(a)*radius).addScaledVector(frames.binormals[j],Math.sin(a)*radius);pos.push(v.x,v.y,v.z);uv.push(i/sides*2,t*curve.getLength()/2);if(j&&i){const n=j*(sides+1)+i;idx.push(n,n-1,n-sides-1,n-1,n-sides-2,n-sides-1);}}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.attributes.uv.clone());g.setIndex(idx);g.computeVertexNormals();return g;}

function addMesh(scope,root,g,m,name,under=true){scope.own(g);const o=new THREE.Mesh(g,m);o.name=name;o.castShadow=o.receiveShadow=true;if(under)o.layers.enable(1);root.add(o);return o;}
export const trunkFlare=y=>1+.5*Math.max(0,1-Math.max(0,y)/7)**2;
// Build the fig around the opening in world space. Low lateral forks support
// the downward-growing prop roots. The centre leader continues above the rim.
export function banyanGeometry(scope,detail){
 const [tx,,tz]=MAP.landmarks.tree,wood=surface(),leaves=surface(),anchors=[],props=[];
 const random=rng(24804),spray=rng(278),twigs=rng(168);
 const at=(a,r,y)=>new THREE.Vector3(tx+Math.cos(a)*r,y,tz+Math.sin(a)*r);
 const offset=(p,a,r,h)=>p.clone().add(new THREE.Vector3(Math.cos(a)*r,h,Math.sin(a)*r));
 function curve(nodes,radii,thick=false){
   const spline=new THREE.CatmullRomCurve3(nodes),points=[],widths=[];
   const steps=thick?(detail?6:4):(detail?3:2);
   for(let i=0;i<=(nodes.length-1)*steps;i++){
     const t=i/steps,k=Math.min(nodes.length-2,Math.floor(t));
     points.push(spline.getPoint(t/(nodes.length-1)));
     widths.push(THREE.MathUtils.lerp(radii[k],radii[k+1],t-k));
   }
   limb(wood,points,widths,thick?(detail?16:11):(detail?7:5));
   return spline;
 }
 const leader=[at(0,0,-.5),at(-.8,.37,2),at(.2,.24,5),at(.9,.69,9),at(-.3,.9,14),at(.4,1.6,23),at(1,.4,BANYAN.height-1)];
 curve(leader,[.86*trunkFlare(0),.93,.84,.64,.5,.29,.09],true);
 // Fused stems twist into the main bole and broaden into buttresses.
 for(let i=0;i<11;i++){
   const a=i*2.399,r=1.8+random()*1.45;
   const foot=at(a,r,0);foot.y=habitatBed(foot.x,foot.z)-.35;
   curve([foot,at(a+.1,r*.68,.68),at(a-.24,1.04,2.7),at(a+.27,.88,4.4),leader[3]],
     [.55,.5,.31,.29,.19],true);
 }
 for(let layer=0;layer<BANYAN.leafLayers;layer++){
   const count=[7,5,6,6,5][layer],height=[6.25,8.9,13,23,30][layer];
   for(let j=0;j<count;j++){
     const a=.52+j*6.283185/count+layer*1.7+random()*.31;
     const r=BANYAN.spread*(layer===4?4.1:(layer===0?8.1:5.6)+random()*2.6);
     const start=leader[[1,2,3,4,5][layer]],h=height+random()*1.7;
     const elbow=at(a-.17,r*.4,h-1.4),fork=at(a+.06,r*.73,h-.65),tip=at(a,r,h+.5);
     const branch=curve([start,at(a+.12,r*.22,(h+start.y)*.5),elbow,fork,tip],[.58,.46,.34,.21,.05],layer<2);
     if(layer<2){
       anchors.push(elbow,fork);
       const top=j%2?elbow:fork,foot=offset(top,a+.5+(j%3)*1.44,.29+random()*1.32,0);
       foot.y=habitatBed(foot.x,foot.z)-.24;
       const mid=offset(top,a-j*.73,.19+.32*random(),-top.y*(.35+.21*random()));
       props.push({top,foot});
       curve([top,mid,offset(foot,a+.35,.25,.94-foot.y),foot],[.24,.12+.09*random(),.18,.41],true);
       for(let k=0;k<(detail?10:6);k++){
         const base=branch.getPoint((j%2?.5:.75)+twigs()*.16);
         const length=(.15+.69*twigs())*base.y;
         curve([base,offset(base,a+.8,.21,-length*.41),offset(base,a-.6,.15,-length)],
           [.044+.045*twigs(),.027,.007]);
       }
     }
     for(let k=0;k<8;k++){
       const origin=k<3?elbow:k<6?fork:tip;
       const bearing=a+(k%2?-1:1)*(.44+1.2*random()),span=1.15+random()*1.97;
       const end=offset(origin,bearing,span,random()*1.6-.21);
       curve([origin,offset(origin,bearing-.22,span*.53,.41),end],[.132,.068,.014]);
       for(let b=0;b<(detail?6:4);b++){
         const angle=bearing+(b-2.4)*1.01;
         const w=(1.65+spray()*1.86)*(layer<2?1:1.15);
         foliage(leaves,end,angle,w,w*(.37+.21*spray()),0,.78+.62*spray(),detail?4:2,.54*spray()-.16,[.024,.03]);
       }
     }
   }
 }
 return {wood:wood.geometry(scope),leaves:leaves.geometry(scope),anchors,props};
}

async function canopy({scope,assets,root,time,profile,bark}){
 const atlas=await assets.texture('map-assets/amazon-confluence/canopy.ktx2');
 atlas.colorSpace=THREE.SRGBColorSpace;atlas.anisotropy=4;
 const crown=banyanGeometry(scope,profile.detail);
 const branches=scope.own(bark.clone());branches.vertexColors=true;
 addMesh(scope,root,crown.wood,branches,'banyan-fused-trunks-and-prop-roots');
 const leaf=scope.own(new THREE.MeshStandardMaterial({map:atlas,vertexColors:true,alphaTest:.36,
   side:THREE.DoubleSide,roughness:.68,color:'#d6bd99',emissive:'#18290c',emissiveIntensity:.38}));
 leaf.onBeforeCompile=s=>{
   s.uniforms.figTime=time;
   s.vertexShader='uniform float figTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     transformed.x+=.047*uv.y*sin(figTime*1.1+position.x*.8+position.z*.62);
   `);
 };
 const foliageMesh=addMesh(scope,root,crown.leaves,leaf,'banyan-leaf-sprays',false);
 foliageMesh.userData.leaf=true;
 root.userData.branches=crown.anchors;
 return crown.props.length;
}
async function stones({scope,assets,manifest,root,layout,time}){const gltf=await assets.model(manifest,'rock_moss_set_01',1),parts=[];gltf.scene.traverse(o=>{if(!o.isMesh)return;const g=scope.own(o.geometry.clone().applyMatrix4(o.matrixWorld));g.computeBoundingBox();const b=g.boundingBox,s=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3()),scale=1/Math.max(s.x,s.y,s.z);g.translate(-c.x,-b.min.y,-c.z);g.scale(scale,scale,scale);parts.push(g);});const base=gltf.scene.getObjectsByProperty('isMesh',true)[0].material,m=scope.own(base.clone());m.color.set('#bab6a2');m.roughness=.84;const dummy=new THREE.Object3D();
 for(let i=0;i<parts.length;i++){const entries=layout.stones.filter(r=>r.variant%parts.length===i),inst=scope.own(new THREE.InstancedMesh(parts[i],m,entries.length));entries.forEach((r,k)=>{dummy.position.set(r.x,r.y,r.z);dummy.rotation.set(0,r.yaw,0);dummy.scale.set(r.scale,r.scale*.7,r.scale);dummy.updateMatrix();inst.setMatrixAt(k,dummy.matrix);});inst.name='submerged-scanned-boulders';inst.layers.enable(1);inst.castShadow=false;inst.receiveShadow=true;inst.computeBoundingSphere();root.add(inst);}}
function aquaticPlants({scope,root,layout,time,detail}){const p=[],uv=[],idx=[];for(let blade=0;blade<(detail?17:11);blade++){const a=blade*2.399+.21*Math.cos(blade*7);for(let j=0;j<=6;j++){const t=j/6,w=.026*Math.sin(Math.PI*t**.65)*(.8+blade%4*.15),lean=t*t*(.15+(blade%5)*.08)+.046*Math.sin(t*8+blade)*t;for(const side of [-1,1]){p.push(Math.cos(a)*lean+Math.sin(a)*w*side,t*(.5+(blade%6)*.096),Math.sin(a)*lean-Math.cos(a)*w*side);uv.push(side===-1?0:1,t);}if(j){const n=blade*14+j*2;idx.push(n-2,n-1,n,n-1,n+1,n);}}}const g=scope.own(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();const m=scope.own(new THREE.MeshStandardMaterial({color:'#879c59',roughness:.88,side:THREE.DoubleSide}));m.onBeforeCompile=s=>{s.uniforms.caveLifeTime=time;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(caveLifeTime*.7+instanceMatrix[3].z*.6)*position.y*position.y*.03;');s.vertexShader='uniform float caveLifeTime;\n'+s.vertexShader;};const entries=detail?layout.grass:layout.grass.filter((_,i)=>i%2===0),inst=scope.own(new THREE.InstancedMesh(g,m,entries.length)),d=new THREE.Object3D();entries.forEach((r,i)=>{d.position.set(r.x,r.y,r.z);d.rotation.set(0,r.yaw,0);d.scale.setScalar(r.height);d.updateMatrix();inst.setMatrixAt(i,d.matrix);});inst.name='submerged-rooted-grass';inst.layers.enable(1);inst.receiveShadow=true;inst.computeBoundingSphere();root.add(inst);return entries.length;}
async function bankFerns({scope,assets,manifest,root,profile,time}){
 const source=await assets.model(manifest,'fern_02',1),part=source.scene.getObjectByProperty('isMesh',true);
 const g=scope.own(part.geometry.clone().applyMatrix4(part.matrixWorld));
 g.computeBoundingBox();
 const bounds=g.boundingBox,h=bounds.max.y-bounds.min.y,c=bounds.getCenter(new THREE.Vector3());
 g.translate(-c.x,-bounds.min.y,-c.z).scale(1/h,1/h,1/h);
 const m=scope.own(part.material.clone());
 m.transparent=false;m.alphaTest=.42;m.side=THREE.DoubleSide;m.roughness=.77;m.emissive.set('#142509');m.emissiveIntensity=.45;
 m.onBeforeCompile=s=>{
   s.uniforms.breeze=time;
   s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     transformed.x+=.032*position.y*position.y*sin(breeze*.88+instanceMatrix[3].z);
   `);
 };
 const random=rng(6893),clumps=[],d=new THREE.Object3D();
 for(const [x,z,size] of [[-25.68,16.4,.83],[-27.8,17,.97],[-24.28,18.63,.4],[-26,24,.84],[-24.7,25,.6],[-23.98,21,.15]]){
   for(let i=0;i<(profile.detail?7:4);i++){
     const a=i*2.4,r=i?.55*size:0;
     clumps.push([x+r*Math.cos(a),.76,z+r*Math.sin(a),size*(i?.26+.52*random():1)]);
   }
 }
 const anchors=root.userData.branches;
 for(let i=0;i<Math.min(anchors.length,profile.detail?36:18);i++){
   const {x,y,z}=anchors[(i*37)%anchors.length];clumps.push([x,y-.16,z,.48+random()*1.05]);
 }
 delete root.userData.branches;
 for(let i=0;i<15;i++){
   const a=i*2.4,r=.8+random()*.74;
   clumps.push([4+r*Math.cos(a),-.11,-25+r*Math.sin(a),.5+random()*1.36]);
 }
 const inst=scope.own(new THREE.InstancedMesh(g,m,clumps.length));
 clumps.forEach(([x,y,z,size],i)=>{
   d.position.set(x,y,z);d.rotation.set(random()*.33,i*2.4,random()*.34);
   d.scale.setScalar(size);d.updateMatrix();inst.setMatrixAt(i,d.matrix);
   inst.setColorAt(i,new THREE.Color().setHSL(.15+.12*random(),.28,.49+.29*random()));
 });
 inst.name='rooted-bank-ferns';inst.castShadow=inst.receiveShadow=true;root.add(inst);
 return clumps.length;
}
export async function createLife({scope,assets,manifest,profile,time}){const root=new THREE.Group();root.name='cenote-tree-and-submerged-habitat';const layout=habitatLayout();
 const grain=await assets.texture('map-assets/summer-pond/bark.ktx2');
 grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.colorSpace=THREE.SRGBColorSpace;grain.anisotropy=4;
 grain.repeat.set(1,.52);
 const bark=scope.own(new THREE.MeshStandardMaterial({map:grain,bumpMap:grain,bumpScale:.06,color:'#a69377',roughness:.83,side:THREE.DoubleSide}));
 const geos=[];for(const r of layout.roots)geos.push(organicBranch(r.points,r.radii,profile.detail));const random=rng(5733);for(let i=0;i<10;i++){const a=i*2.399,[x,z]=aperture(a,1.2),[mx,mz]=aperture(a,1.1),[ex,ez]=aperture(a,.94);geos.push(organicBranch([[x,ceilingHeight(x,z)+SKYLIGHT.shaftHeight*.2/SKYLIGHT.flare,z],[mx,ceilingHeight(mx,mz)+SKYLIGHT.shaftHeight*.1/SKYLIGHT.flare,mz],[ex,2+random()*4,ez]],[.045,.03,.009],0));}addMesh(scope,root,mergeGeometries(geos),bark,'ancient-tree-trunk-buttress-and-roots');geos.forEach(g=>g.dispose());
 const aerialRoots=await canopy({scope,assets,root,time,profile,bark});await stones({scope,assets,manifest,root,layout,time});const grass=aquaticPlants({scope,root,layout,time,detail:profile.detail});const ferns=await bankFerns({scope,assets,manifest,root,profile,time});
 const bounce=new THREE.PointLight('#a3e9da',23,15,2);bounce.position.set(-20,2.8,17.6);bounce.layers.set(1);root.add(bounce);
 root.userData.lifeDiagnostics={centralTree:true,treeForm:'banyan',treeHeight:BANYAN.height,treeSpread:BANYAN.spread,leafLayers:BANYAN.leafLayers,aerialRoots,treePosition:layout.tree,rootCount:layout.roots.length,hangingRoots:10,submergedBoulders:layout.stones.length,submergedGrassClumps:grass,submergedGrassTop:Math.max(...layout.grass.map(r=>r.y+r.height)),bankFerns:ferns,decorationColliders:0};return root;}
