import * as THREE from '../vendor/three.module.js';
import {mergeGeometries} from '../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,PROFILES,elevation,rng,isSummerPondWater} from './config.js';
import {plantWoodland} from './lake-woodland.js';
import {shorelinePoint} from '../maps/summer-pond.js';
export function inChairViewCorridor(x,z){return [-9.6,9.6].some(dx=>{const dz=-2.8,t=(x*dx+(z-32)*dz)/100;return t>0&&t<1.08&&Math.abs(x*dz-(z-32)*dx)/10<1.15;});}
// Original placement stream at the first rock, after removing the old two tree loops.
export function placements(){const random=rng(4129196739),range=(a,b)=>a+random()*(b-a),items=[];
 const add=(id,x,z,height,rotation=range(0,Math.PI*2))=>{if(isSummerPondWater(x,z)&&id!=='rock_moss_set_01')return;if((id==='fern_02'||id==='sedge')&&inChairViewCorridor(x,z))return;items.push({id,x,y:elevation(x,z),z,height,rotation});};
 for(let i=0;i<155;i++){const a=range(0,Math.PI*2),[x,,z]=shorelinePoint(a,range(.98,1.055));if(z>25&&Math.abs(x)<2.4)continue;add('rock_moss_set_01',x,z,range(.24,.85));}
 // Hero objects flank the casting lane, with grounded foliage and no new collision geometry.
 for(const [x,z,h]of [[2.4,27.7,1.3],[3.6,28.6,1.9],[-3,28.6,.9],[-4.2,27.3,1.1]])add('rock_moss_set_01',x,z,h);
 for(let i=0;i<110;i++){const a=range(0,Math.PI*2),[x,,z]=shorelinePoint(a,range(1.035,1.16));if(z>20&&Math.abs(x)<4.5)continue;add('fern_02',x,z,range(.25,.66));}
 for(const [x,z,h,variant,rotation] of [[-2.75,29,.42,2,.5],[2.8,28.7,.49,0,-.3],[3.8,34,.65,1,.8],[-4.5,34,.58,3,-.5]]){
   const count=items.length;add('sedge',x,z,h,rotation);
   if(items.length===count)throw Error('Foreground plant must be on dry shore');
   Object.assign(items.at(-1),{hero:true,variant});
 }
 for(const [x,z,h]of [[-5,27.7,.75],[6,27.5,.7],[-15,23,1.3],[13,-32,.9]])add('tree_stump_01',x,z,h);
 for(const a of [1.38,1.79]){const [x,,z]=shorelinePoint(a,.994);items.push({id:'tree_stump_01',x,z,y:elevation(x,z),height:.4,rotation:range(0,Math.PI*2),tilt:.45,submerged:true});}
 // Keep the original high-detail rock silhouettes when changing tier.
 // A shorter LOD radius changes batch indices, not the landscape.
 const nearRocks=new Map();
 for(const p of items){
   if(p.id!=='rock_moss_set_01'||Math.hypot(p.x,p.z-MAP.spawn.position[2])>=PROFILES.high.near)continue;
   const cell=Math.floor(p.x/32)+':'+Math.floor(p.z/32);
   p.variant=nearRocks.get(cell)??0;
   nearRocks.set(cell,p.variant+1);
 }
 return items;
}
function prefabs(gltf,scope,id){const root=gltf.scene,all=[];root.updateMatrixWorld(true);root.traverse(o=>{if(o.isMesh)all.push(o);});const separate=['rock_moss_set_01','fern_02'].includes(id);const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 const parts=all.map(o=>{const g=scope.own(o.geometry.clone());g.applyMatrix4(o.matrixWorld);g.computeBoundingBox();const b=separate?g.boundingBox:box,s=separate?b.getSize(new THREE.Vector3()):size,c=separate?b.getCenter(new THREE.Vector3()):center;const scale=1/Math.max(.001,id==='rock_moss_set_01'?Math.max(s.x,s.y,s.z):s.y);g.translate(-c.x,-b.min.y,-c.z);g.scale(scale,scale,scale);g.computeBoundingBox();g.computeBoundingSphere();return {geometry:g,material:o.material,variant:separate};});
 if(separate)return parts;const groups=new Map();for(const p of parts){if(!groups.has(p.material))groups.set(p.material,{material:p.material,parts:[]});groups.get(p.material).parts.push(p.geometry);}return [...groups.values()].map(g=>({material:g.material,variant:false,geometry:g.parts.length===1?g.parts[0]:scope.own(mergeGeometries(g.parts))}));
}
export function vegetationGroups(profile){const items=placements(),groups=new Map();
 for(const item of items){if(item.hero)continue;const d=Math.hypot(item.x-MAP.spawn.position[0],item.z-MAP.spawn.position[2]);const lod=d<profile.near?0:d<profile.mid?1:2;const key=[item.id,lod,Math.floor(item.x/32),Math.floor(item.z/32)].join(':');if(!groups.has(key))groups.set(key,{id:item.id,lod,items:[]});groups.get(key).items.push(item);}
 const keys=[...new Set([...groups.values()].map(g=>g.id+':'+g.lod))];
 return {items,groups,keys};
}
export async function vegetation({assets,manifest,scope,profile,time}){const root=new THREE.Group();root.name='instanced-spatial-vegetation';const {items,groups,keys}=vegetationGroups(profile),prefabCache=new Map(),m=new THREE.Object3D();
 const wind=shader=>{shader.uniforms.leafWindTime=time;shader.vertexShader='uniform float leafWindTime;attribute float windWeight;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(leafWindTime*.85+position.x*.7+position.z*.4)*windWeight*windWeight*.025;');};
 for(let i=0;i<keys.length;i+=2)await Promise.all(keys.slice(i,i+2).map(async key=>{const [id,lod]=key.split(':'),g=await assets.model(manifest,id,Number(lod));prefabCache.set(key,prefabs(g,scope,id));}));
 let batchCount=0,instanceCount=0;for(const group of groups.values()){const parts=prefabCache.get(group.id+':'+group.lod);if(parts[0].variant){const geos=[],isPlant=group.id!=='rock_moss_set_01';group.items.forEach((e,i)=>{const part=parts[(e.variant??i)%parts.length];m.position.set(e.x,e.y,e.z);m.rotation.set(0,e.rotation,0);m.scale.setScalar(e.height);m.updateMatrix();const geo=part.geometry.clone();if(isPlant){const source=geo.getAttribute('position'),weight=new Float32Array(source.count);for(let j=0;j<weight.length;j++)weight[j]=Math.max(0,Math.min(1,source.getY(j)));geo.setAttribute('windWeight',new THREE.BufferAttribute(weight,1));}geos.push(scope.own(geo.applyMatrix4(m.matrix)));});const material=parts[0].material;material.side=THREE.DoubleSide;material.alphaTest=.4;material.transparent=false;material.roughness=.95;material.envMapIntensity=.85;if(material.normalScale)material.normalScale.setScalar(.35);const mesh=new THREE.Mesh(scope.own(mergeGeometries(geos)),material);if(isPlant){material.onBeforeCompile=wind;material.customProgramCacheKey=()=>group.id+'-rooted-leaf-wind';mesh.customDepthMaterial=scope.own(new THREE.MeshDepthMaterial({map:material.map,alphaTest:.4,side:THREE.DoubleSide,depthPacking:THREE.RGBADepthPacking}));mesh.customDepthMaterial.onBeforeCompile=wind;mesh.customDepthMaterial.customProgramCacheKey=()=>group.id+'-rooted-leaf-wind-depth';}mesh.name='batched-'+group.id;mesh.castShadow=group.lod<2;mesh.receiveShadow=true;root.add(mesh);batchCount++;instanceCount+=group.items.length;continue;}for(let partIndex=0;partIndex<parts.length;partIndex++){const part=parts[partIndex],entries=part.variant?group.items.filter((_,i)=>i%parts.length===partIndex):group.items;if(!entries.length)continue;
 const mat=part.material;
 mat.envMapIntensity=.55;mat.roughness=Math.max(.65,mat.roughness);
 mat.side=THREE.DoubleSide;mat.alphaTest=.45;mat.transparent=false;
 const inst=scope.own(new THREE.InstancedMesh(part.geometry,mat,entries.length));
 inst.name=group.id+'-lod'+group.lod;
 entries.forEach((e,i)=>{
   m.position.set(e.x,e.y,e.z);m.rotation.set(e.tilt??0,e.rotation,0);m.scale.setScalar(e.height);
   m.updateMatrix();inst.setMatrixAt(i,m.matrix);
 });
 inst.castShadow=group.lod===0;inst.receiveShadow=true;
 inst.computeBoundingBox();inst.computeBoundingSphere();root.add(inst);batchCount++;instanceCount+=entries.length;
 }}
 const wood=await plantWoodland(root,assets,scope,profile,time,items.filter(e=>e.hero));
 return {root,meadow:wood.meadow,diagnostics:{treeCount:wood.trees,batches:batchCount+wood.batches,instances:instanceCount+wood.instances,
   lodLevels:3,chunkMeters:32,submergedWood:2,stationFacingImpostors:false,collisionObjects:0,models:keys}};
}
