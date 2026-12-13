import * as THREE from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,elevation,rng,riverBank,nearStation} from './config.js';
import {grove} from './terrain.js';
export function placements(profile){
 const r=rng(978),items=[];
 function add(id,x,z,height,extra={}){
  items.push({id,x,z,y:elevation(x,z),height,rotation:r()*6.283,...extra});
 }
 for(const [x,z,h,w] of grove()){
  const d=Math.hypot(x-9.35,z-25);
  add('island_tree_01',x,z,h,{width:w,lod:d<profile.near?0:1,baseOffset:-.18});
 }
 // Understorey uses the small canopy LOD in overlapping, irregular groups.
 for(let j=0;j<275;j++){
   const z=-47+r()*106,s=j%2?-1:1,x=riverBank(z,s)+s*(2.2+r()*10);
   if(Math.hypot(x-9.35,z-25)<8)continue;
   const h=3+r()*6;add('island_tree_01',x,z,h,{lod:1,baseOffset:-h*(.32+r()*.28),width:1.43});
 }
 for(let j=0;j<100;j++){
   const z=-19+r()*55,s=j%2?-1:1,x=riverBank(z,s)+s*(1.8+r()*3);
   if(Math.hypot(x-9.35,z-25)<8)continue;
   const h=3.4+r()*3;add('island_tree_01',x,z,h,{lod:1,baseOffset:-h*.4,width:1.28});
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
 const parts=all.map(o=>{const g=scope.own(o.geometry.clone());g.applyMatrix4(o.matrixWorld);g.computeBoundingBox();const b=separate?g.boundingBox:box,s=separate?b.getSize(new THREE.Vector3()):size,c=separate?b.getCenter(new THREE.Vector3()):center;const scale=1/Math.max(.001,id==='rock_moss_set_01'?Math.max(s.x,s.y,s.z):id==='dead_tree_trunk'?Math.max(s.x,s.y,s.z):s.y);g.translate(-c.x,-b.min.y,-c.z);g.scale(scale,scale,scale);if(id==='island_tree_01'&&o.material.isMeshBasicMaterial)g.setIndex([0,1,2,2,1,3]);g.computeBoundingBox();g.computeBoundingSphere();return {geometry:g,material:o.material,variant:separate};});
 if(separate)return parts;const groups=new Map();for(const p of parts){if(!groups.has(p.material.uuid))groups.set(p.material.uuid,{material:p.material,parts:[]});groups.get(p.material.uuid).parts.push(p.geometry);}return [...groups.values()].map(g=>({material:g.material,variant:false,geometry:g.parts.length===1?g.parts[0]:scope.own(mergeGeometries(g.parts))}));
}
export function vegetationGroups(profile){const items=placements(profile),groups=new Map();
 for(const item of items){const d=Math.hypot(item.x-MAP.spawn.position[0],item.z-MAP.spawn.position[2]);let lod=item.lod??(item.farOnly?1:d<profile.near?0:d<profile.mid?1:2);if(item.id==='island_tree_01'&&lod===2)lod=1;const key=[item.id,lod,Math.floor(item.x/32),Math.floor(item.z/32)].join(':');if(!groups.has(key))groups.set(key,{id:item.id,lod,items:[]});groups.get(key).items.push(item);}
 const keys=[...new Set([...groups.values()].map(g=>g.id+':'+g.lod))];
 return {items,groups,keys};
}
export async function vegetation({assets,manifest,scope,profile,time}){const root=new THREE.Group();root.name='instanced-spatial-vegetation';const {items,groups,keys}=vegetationGroups(profile),prefabCache=new Map(),m=new THREE.Object3D();
 const wind=shader=>{shader.uniforms.leafWindTime=time;shader.vertexShader='uniform float leafWindTime;attribute float windWeight;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(leafWindTime*.85+position.x*.7+position.z*.4)*windWeight*windWeight*.025;');};
 for(let i=0;i<keys.length;i+=2)await Promise.all(keys.slice(i,i+2).map(async key=>{const [id,lod]=key.split(':'),g=await assets.model(manifest,id,Number(lod));prefabCache.set(key,prefabs(g,scope,id));}));
 let batchCount=0,instanceCount=0;for(const group of groups.values()){const parts=prefabCache.get(group.id+':'+group.lod);if(parts[0].variant){const geos=[],isPlant=group.id!=='rock_moss_set_01';group.items.forEach((e,i)=>{const part=parts[(e.variant??i)%parts.length];m.position.set(e.x,e.y,e.z);m.rotation.set(0,e.rotation,0);m.scale.setScalar(e.height);m.updateMatrix();const geo=part.geometry.clone();if(isPlant){const source=geo.getAttribute('position'),weight=new Float32Array(source.count);for(let j=0;j<weight.length;j++)weight[j]=Math.max(0,Math.min(1,source.getY(j)));geo.setAttribute('windWeight',new THREE.BufferAttribute(weight,1));}geos.push(scope.own(geo.applyMatrix4(m.matrix)));});const material=parts[0].material;material.side=THREE.DoubleSide;material.alphaTest=.4;material.transparent=false;material.roughness=.95;material.envMapIntensity=.85;if(material.normalScale)material.normalScale.setScalar(.35);const mesh=new THREE.Mesh(scope.own(mergeGeometries(geos)),material);if(isPlant){material.onBeforeCompile=wind;material.customProgramCacheKey=()=>group.id+'-rooted-leaf-wind';mesh.customDepthMaterial=scope.own(new THREE.MeshDepthMaterial({map:material.map,alphaTest:.4,side:THREE.DoubleSide,depthPacking:THREE.RGBADepthPacking}));mesh.customDepthMaterial.onBeforeCompile=wind;mesh.customDepthMaterial.customProgramCacheKey=()=>group.id+'-rooted-leaf-wind-depth';}mesh.name='batched-'+group.id;mesh.castShadow=group.lod<2;mesh.receiveShadow=true;root.add(mesh);batchCount++;instanceCount+=group.items.length;continue;}for(let partIndex=0;partIndex<parts.length;partIndex++){const part=parts[partIndex],entries=part.variant?group.items.filter((_,i)=>i%parts.length===partIndex):group.items;if(!entries.length)continue;
 const mat=part.material,billboard=mat.isMeshBasicMaterial;for(const material of [].concat(mat)){material.envMapIntensity=.55;if(material.isMeshBasicMaterial){material.color.setRGB(1.2,1.45,1.1);material.toneMapped=false;material.onBeforeCompile=shader=>{shader.vertexShader='attribute float treeView;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x+=treeView*.5;\n#endif');};material.customProgramCacheKey=()=> 'fixed-station-tree-impostor-v1';}else material.roughness=Math.max(.65,material.roughness);material.side=THREE.DoubleSide;if(group.id.includes('tree')||group.id.includes('fern')||group.id.includes('anthurium')){material.alphaTest=.38;material.transparent=false;}}
 const geo=billboard?scope.own(part.geometry.clone()):part.geometry;if(billboard)geo.setAttribute('treeView',new THREE.InstancedBufferAttribute(new Float32Array(entries.map(e=>Math.floor(e.rotation*100)&1)),1));const inst=scope.own(new THREE.InstancedMesh(geo,mat,entries.length));inst.name=group.id+'-lod'+group.lod;entries.forEach((e,i)=>{m.position.set(e.x,e.y+(e.baseOffset??0),e.z);m.rotation.set(e.tilt??0,billboard?Math.atan2(MAP.spawn.position[0]-e.x,MAP.spawn.position[2]-e.z):e.rotation,0);m.scale.set(e.height*(e.width||1),e.height,e.height);m.updateMatrix();inst.setMatrixAt(i,m.matrix);});if(group.id==='dead_tree_trunk')inst.layers.enable(1);inst.castShadow=group.lod===0;inst.receiveShadow=true;inst.computeBoundingBox();inst.computeBoundingSphere();root.add(inst);batchCount++;instanceCount+=entries.length;}}
 // Small grass ribbons share geometry/material. Wind affects only rooted blade tips.
 const positions=[],uv=[],indices=[];for(let b=0;b<4;b++)for(let j=0;j<4;j++){const a=b*2.399,t=j/3,w=.045*(1-t),lean=.16*t*t,h=.42+t*.19;for(const side of [-1,1]){positions.push(Math.cos(a)*lean+Math.sin(a)*w*side,h*t,Math.sin(a)*lean-Math.cos(a)*w*side);uv.push(side===-1?0:1,t);}if(j<3){const n=b*8+j*2;indices.push(n,n+1,n+2,n+1,n+3,n+2);}}
 const g=scope.own(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();const mat=scope.own(new THREE.MeshStandardMaterial({color:'#757938',roughness:.95,side:THREE.DoubleSide}));
 mat.onBeforeCompile=shader=>{shader.uniforms.windTime=time;shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(windTime*.8+instanceMatrix[3].x*.8+instanceMatrix[3].z*.5)*position.y*position.y*.09;');};
 const random=rng(6534),grassGroups=new Map();for(let i=0;i<profile.grass;i++){const z=8+random()*32,side=i%2?1:-1,x=riverBank(z,side)+side*(.4+random()*4);if(nearStation(x,z))continue;const key=Math.floor(x/22)+':'+Math.floor(z/22);if(!grassGroups.has(key))grassGroups.set(key,[]);grassGroups.get(key).push({x,z,y:elevation(x,z),s:.12+random()*.37,rot:random()*6.28});}
 for(const entries of grassGroups.values()){const inst=scope.own(new THREE.InstancedMesh(g,mat,entries.length));entries.forEach((e,i)=>{m.position.set(e.x,e.y,e.z);m.rotation.set(0,e.rot,0);m.scale.setScalar(e.s);m.updateMatrix();inst.setMatrixAt(i,m.matrix);});inst.receiveShadow=true;inst.computeBoundingSphere();root.add(inst);batchCount++;instanceCount+=entries.length;}
 return {root,diagnostics:{treeCount:items.filter(i=>i.id==='island_tree_01').length,batches:batchCount,instances:instanceCount,lodLevels:3,chunkMeters:32,submergedWood:3,stationFacingImpostors:true,collisionObjects:0,models:keys}};
}
