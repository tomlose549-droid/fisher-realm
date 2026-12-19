import * as THREE from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,elevation,rng,riverBank,nearStation} from './config.js';
import {surface} from '../lake-woodland.js';
import {mangroves} from './mangroves.js';
export function placements(profile){
 const r=rng(978),items=[];
 function add(id,x,z,height,extra={}){
  items.push({id,x,z,y:elevation(x,z),height,rotation:r()*6.283,...extra});
 }
 for(let i=0;i<195;i++){
  const z=-17+61*r(),s=i%2?-1:1,x=riverBank(z,s)+s*(.5+r()*4.7);
  if(Math.hypot(x-9.35,z-25)<3||Math.hypot(x-9.35,z-25)>profile.mid)continue;
  add(i%3?'fern_02':'anthurium_botany_01',x,z,.17+r()*.61);
 }
 for(let i=0;i<42;i++){
  const z=12+r()*20,s=i%4?-1:1,x=riverBank(z,s)+s*(r()*1.6-.35);
  if(!nearStation(x,z)){
    const size=.1+r()**3*.58;
    add('rock_moss_set_01',x,z,size,size<.32?{lod:2}:{});
  }
 }
 for(const [x,z,h] of [[9.38,22.15,.72],[9.05,22.38,.38],[8.65,22.1,.46],[8.24,22.48,.23],[8.56,23,.34],[8.89,22.81,.5],[8.11,25.8,.4],[8.38,25.9,.39],[8.39,25.5,.35]]){
   add('fern_02',x,z,h);
 }
 for(const [z,s,h] of [[18,1,1.15],[28,-1,1.4],[6,-1,1.1]])add('tree_stump_01',riverBank(z,s)+.35*s,z,h);
 for(const [z,s,h,a] of [[19.6,1,5.3,.58],[25.45,1,5.8,-.36],[23,-1,6.5,.39]])add('dead_tree_trunk',riverBank(z,s)-1.35*s,z,h,{rotation:a,tilt:0,baseOffset:z===25.45 ? .17 : .29});
 return items;
}

function prefabs(gltf,scope,id){const root=gltf.scene,all=[];root.updateMatrixWorld(true);root.traverse(o=>{if(o.isMesh)all.push(o);});const separate=['rock_moss_set_01','fern_02','anthurium_botany_01'].includes(id);const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 const parts=all.map(o=>{const g=scope.own(o.geometry.clone());g.applyMatrix4(o.matrixWorld);g.computeBoundingBox();const b=separate?g.boundingBox:box,s=separate?b.getSize(new THREE.Vector3()):size,c=separate?b.getCenter(new THREE.Vector3()):center;const scale=1/Math.max(.001,id==='rock_moss_set_01'?Math.max(s.x,s.y,s.z):id==='dead_tree_trunk'?Math.max(s.x,s.y,s.z):s.y);g.translate(-c.x,-b.min.y,-c.z);g.scale(scale,scale,scale);g.computeBoundingBox();g.computeBoundingSphere();return {geometry:g,material:o.material,variant:separate};});
 if(separate)return parts;const groups=new Map();for(const p of parts){if(!groups.has(p.material.uuid))groups.set(p.material.uuid,{material:p.material,parts:[]});groups.get(p.material.uuid).parts.push(p.geometry);}return [...groups.values()].map(g=>({material:g.material,variant:false,geometry:g.parts.length===1?g.parts[0]:scope.own(mergeGeometries(g.parts))}));
}
export function vegetationGroups(profile){const items=placements(profile),groups=new Map();
 for(const item of items){const d=Math.hypot(item.x-MAP.spawn.position[0],item.z-MAP.spawn.position[2]);let lod=item.lod??(item.farOnly?1:d<profile.near?0:d<profile.mid?1:2);const key=[item.id,lod,Math.floor(item.x/32),Math.floor(item.z/32)].join(':');if(!groups.has(key))groups.set(key,{id:item.id,lod,items:[]});groups.get(key).items.push(item);}
 const keys=[...new Set([...groups.values()].map(g=>g.id+':'+g.lod))];
 return {items,groups,keys};
}
export async function vegetation({assets,manifest,scope,profile,time}){const root=new THREE.Group();root.name='instanced-spatial-vegetation';const {items,groups,keys}=vegetationGroups(profile),prefabCache=new Map(),m=new THREE.Object3D();
 const wind=shader=>{shader.uniforms.leafWindTime=time;shader.vertexShader='uniform float leafWindTime;attribute float windWeight;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(leafWindTime*.85+position.x*.7+position.z*.4)*windWeight*windWeight*.025;');};
 for(let i=0;i<keys.length;i+=2)await Promise.all(keys.slice(i,i+2).map(async key=>{const [id,lod]=key.split(':'),g=await assets.model(manifest,id,Number(lod));prefabCache.set(key,prefabs(g,scope,id));}));
 let batchCount=0,instanceCount=0;for(const group of groups.values()){const parts=prefabCache.get(group.id+':'+group.lod);if(parts[0].variant){const geos=[],isPlant=group.id!=='rock_moss_set_01';group.items.forEach((e,i)=>{const part=parts[(e.variant??i)%parts.length];m.position.set(e.x,e.y,e.z);m.rotation.set(0,e.rotation,0);m.scale.setScalar(e.height);m.updateMatrix();const geo=part.geometry.clone();if(isPlant){const source=geo.getAttribute('position'),weight=new Float32Array(source.count);for(let j=0;j<weight.length;j++)weight[j]=Math.max(0,Math.min(1,source.getY(j)));geo.setAttribute('windWeight',new THREE.BufferAttribute(weight,1));}geos.push(scope.own(geo.applyMatrix4(m.matrix)));});const material=parts[0].material;material.side=THREE.DoubleSide;material.alphaTest=.4;material.transparent=false;material.roughness=.95;material.envMapIntensity=.85;if(material.normalScale)material.normalScale.setScalar(.35);const mesh=new THREE.Mesh(scope.own(mergeGeometries(geos)),material);if(isPlant){material.onBeforeCompile=wind;material.customProgramCacheKey=()=>group.id+'-rooted-leaf-wind';mesh.customDepthMaterial=scope.own(new THREE.MeshDepthMaterial({map:material.map,alphaTest:.4,side:THREE.DoubleSide,depthPacking:THREE.RGBADepthPacking}));mesh.customDepthMaterial.onBeforeCompile=wind;mesh.customDepthMaterial.customProgramCacheKey=()=>group.id+'-rooted-leaf-wind-depth';}mesh.name='batched-'+group.id;mesh.castShadow=group.lod<2;mesh.receiveShadow=true;root.add(mesh);batchCount++;instanceCount+=group.items.length;continue;}for(let partIndex=0;partIndex<parts.length;partIndex++){const part=parts[partIndex],entries=part.variant?group.items.filter((_,i)=>i%parts.length===partIndex):group.items;if(!entries.length)continue;
 const mat=part.material,geo=part.geometry;mat.side=THREE.DoubleSide;mat.roughness=Math.max(.65,mat.roughness);
 const inst=scope.own(new THREE.InstancedMesh(geo,mat,entries.length));inst.name=group.id+'-lod'+group.lod;entries.forEach((e,i)=>{m.position.set(e.x,e.y+(e.baseOffset??0),e.z);m.rotation.set(e.tilt??0,e.rotation,0);m.scale.set(e.height*(e.width||1),e.height,e.height);m.updateMatrix();inst.setMatrixAt(i,m.matrix);});if(group.id==='dead_tree_trunk')inst.layers.enable(1);inst.castShadow=group.lod===0;inst.receiveShadow=true;inst.computeBoundingBox();inst.computeBoundingSphere();root.add(inst);batchCount++;instanceCount+=entries.length;}}
 instanceCount+=bankCover(root,scope,time,profile);
 const trees=await mangroves({assets,scope,profile,time,root});
 return {root,diagnostics:{treeCount:trees.length,batches:root.children.length,instances:instanceCount+trees.length,lodLevels:3,chunkMeters:32,submergedWood:3,stationFacingImpostors:false,collisionObjects:0,models:keys}};
}

// Salt-tolerant tussocks, small pieces of gravel and loose, folded leaves.
// Bed samples share the same bank function used for casting.
function bankCover(root,scope,time,profile){
 const r=rng(963),o=new THREE.Object3D(),v=new THREE.Vector3(),c=new THREE.Color();
 const turf=surface(),fallen=surface(),turn=2*Math.PI;
 for(let j=0;j<(profile.high?11:7);j++){
   const a=j*2.4,h=.14+.33*r(),lean=.08+.26*r(),w=.005+.012*r();
   for(let i=0;i<=4;i++){
     const t=i/4,l=.038+lean*t**1.46,y=h*(t-.66*t*t*lean/.38);
     for(let side of [-1,1]){
       const dx=w*side*(1-t*t);
       v.set(Math.sin(a)*l+Math.cos(a)*dx,y,Math.cos(a)*l-Math.sin(a)*dx);
       const n=turf.vertex(v,side*.5+.5,t,c.setRGB(.115,.167,.043).multiplyScalar(.31+.86*t));
       if(side===1&&i)turf.join(n,2);
     }
   }
 }
 for(let j=0;j<=4;j++)for(let k=-1;k<=1;k++){
   const t=j*.25;
   v.set((t-.5)*.143,.008*Math.abs(k)+.011*Math.sin(4*t),k*(.001+.028*Math.sin(t*Math.PI)));
   const n=fallen.vertex(v,t,k*.5+.5,c.setScalar(k?.67:1));
   if(j&&k>-1)fallen.join(n,3);
 }
 const batches=[[],[],[]];
 for(let i=0;i<profile.grass;i++){
   const z=9+r()*32,s=i%3?1:-1,x=riverBank(z,s)+s*(.27+r()*9);
   if(nearStation(x,z))continue;
   for(let j=0;j<3;j++)batches[0].push([x+r()*.46,z+r()*.46,.54+1.06*r()]);
 }
 for(let i=0;i<(profile.high?950:490);i++){
   const z=19+r()*12,d=r()*5-.66,x=riverBank(z,1)+d;
   const kind=d<0||r()<.58?1:2;
   batches[kind].push([x,z,kind===1?.01+.049*r()**3:.46+.81*r()]);
 }
 const geometries=[turf.geometry(scope),scope.own(new THREE.IcosahedronGeometry(1)),fallen.geometry(scope)];
 const up=new THREE.Vector3(0,1,0);
 batches.forEach((items,k)=>{
   const mat=scope.own(new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.81,vertexColors:k!==1}));
   if(!k)mat.onBeforeCompile=s=>{
     s.uniforms.sway=time;
     s.vertexShader='uniform float sway;\n'+s.vertexShader.replace('#include <begin_vertex>',
       '#include <begin_vertex>\n transformed.x+=.019*uv.y*uv.y*sin(sway*1.12+instanceMatrix[3].x);');
   };
   const mesh=scope.own(new THREE.InstancedMesh(geometries[k],mat,items.length));
   items.forEach(([x,z,sz],i)=>{
     const y=elevation(x,z);
     o.position.set(x,y+(k===0?-.027:k===1?-.12*sz:.003),z);
     o.rotation.set(0,r()*turn,0);
     if(k===2){
       v.set(elevation(x-.05,z)-elevation(x+.05,z),.1,elevation(x,z-.05)-elevation(x,z+.05)).normalize();
       o.quaternion.setFromUnitVectors(up,v);o.rotateY(r()*turn);
     }
     o.scale.set(sz,k===1?sz*.64:sz,sz);o.updateMatrix();
     mesh.setMatrixAt(i,o.matrix);
     if(k===0)c.setRGB(.81+r()*.5,.74+r()*.38,.41+.52*r());
     else c.setHSL(.05+.09*r(),k===1?.22:.58,.038+.125*r());
     mesh.setColorAt(i,c);
   });
   mesh.name=['marsh-sedge','gravel','tidal-leaf-litter'][k];mesh.userData.leaf=k===0;
   mesh.receiveShadow=true;if(k===1)mesh.layers.enable(1);
   root.add(mesh);
 });
 return batches.reduce((n,a)=>n+a.length,0);
}
