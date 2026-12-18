import * as THREE from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,SWAMP_TREE,SKYLIGHT,rng,aperture,ceilingHeight} from './config.js';
import {habitatLayout,habitatBed} from './habitat.js';

export function organicBranch(points,radii,detail=1){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),steps=detail?40:25,sides=detail?14:10,frames=curve.computeFrenetFrames(steps,false),pos=[],uv=[],idx=[];
 for(let j=0;j<=steps;j++){const t=j/steps,p=curve.getPointAt(t),f=t*(radii.length-1),k=Math.min(radii.length-2,Math.floor(f)),r=THREE.MathUtils.lerp(radii[k],radii[k+1],f-k);for(let i=0;i<=sides;i++){const a=i/sides*Math.PI*2,radius=r*(1+.075*Math.sin(a*7+t*9)+.035*Math.sin(a*11-t*13)),v=p.clone().addScaledVector(frames.normals[j],Math.cos(a)*radius).addScaledVector(frames.binormals[j],Math.sin(a)*radius);pos.push(v.x,v.y,v.z);uv.push(i/sides*2,t*curve.getLength()/2);if(j&&i){const n=j*(sides+1)+i;idx.push(n,n-1,n-sides-1,n-1,n-sides-2,n-sides-1);}}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.attributes.uv.clone());g.setIndex(idx);g.computeVertexNormals();return g;}

function addMesh(scope,root,g,m,name,under=true){scope.own(g);const o=new THREE.Mesh(g,m);o.name=name;o.castShadow=o.receiveShadow=true;if(under)o.layers.enable(1);root.add(o);return o;}
export const trunkFlare=y=>1+.5*Math.max(0,1-Math.max(0,y)/7)**2;
async function canopy({scope,assets,manifest,root,time,profile}){
 const source=await assets.model(manifest,'island_tree_01',0),box=new THREE.Box3().setFromObject(source.scene),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),scale=SWAMP_TREE.height/size.y,tree=new THREE.Group(),anchors=[];
 source.scene.traverse(o=>{if(!o.isMesh)return;const g=scope.own(o.geometry.clone().applyMatrix4(o.matrixWorld));g.translate(-center.x,-box.min.y,-center.z);g.scale(scale*SWAMP_TREE.spread,scale,scale*SWAMP_TREE.spread);const p=g.attributes.position;for(let i=0;i<p.count;i++){const f=trunkFlare(p.getY(i));p.setX(i,p.getX(i)*f);p.setZ(i,p.getZ(i)*f);}g.computeVertexNormals();g.computeBoundingSphere();
 const m=scope.own(o.material.clone()),leaf=m.name.includes('leaves');m.transparent=false;m.alphaTest=leaf ? .18 : 0;m.side=THREE.DoubleSide;m.roughness=Math.max(.78,m.roughness);m.envMapIntensity=.65;if(m.normalScale)m.normalScale.setScalar(.45);
 if(leaf){m.color.set('#afc78b');m.emissive.set('#182b0c');m.emissiveIntensity=.1;const inst=scope.own(new THREE.InstancedMesh(g,m,SWAMP_TREE.leafLayers)),d=new THREE.Object3D();for(let j=0;j<SWAMP_TREE.leafLayers;j++){d.position.set(0,(j%3)*.25,0);d.rotation.set(0,(j-2)*.075,0);d.updateMatrix();inst.setMatrixAt(j,d.matrix);}inst.userData.leaf=true;inst.name='dense-swamp-tree-leaves';inst.castShadow=true;inst.receiveShadow=false;inst.computeBoundingSphere();tree.add(inst);
 }else{const mesh=new THREE.Mesh(g,m);mesh.name='scanned-opening-tree-'+m.name;mesh.castShadow=mesh.receiveShadow=true;tree.add(mesh);if(m.name.includes('branches'))for(let i=0;i<p.count;i+=17){const y=p.getY(i),r=Math.hypot(p.getX(i),p.getZ(i));if(y>7&&y<14&&r>2.5&&r<11)anchors.push(new THREE.Vector3().fromBufferAttribute(p,i));}}
 });
 tree.position.set(MAP.landmarks.tree[0],-.35,MAP.landmarks.tree[2]);tree.rotation.y=.65;tree.name='opening-tree-crown';root.add(tree);tree.updateMatrixWorld(true);
 root.userData.branches=anchors.map(v=>v.applyMatrix4(tree.matrixWorld));
 const paths=[],moss=[],random=rng(7833),wood=scope.own(source.scene.getObjectsByProperty('isMesh',true)[0].material.clone());wood.roughness=.92;let count=0;
 for(let i=0;i<SWAMP_TREE.aerialRoots&&anchors.length;i++){const top=anchors[(i*37)%anchors.length].clone(),end=top.clone().add(new THREE.Vector3((random()-.5)*1.3,0,(random()-.5)*1.3));end.y=i%3===0?1+random()*2:habitatBed(end.x,end.z)+.08;const bend=(i%2?1:-1)*(.35+random()*.4);paths.push(organicBranch([top.toArray(),[top.x+bend,top.y*.72,top.z+.3],[end.x-bend*.3,Math.max(end.y+.3,top.y*.28),end.z-.25],end.toArray()],[.09,.065,.035,.012],0));count++;
 if(i%2===0)for(let j=0;j<3;j++)moss.push(organicBranch([[top.x+j*.09,top.y,top.z],[top.x+.14+j*.1,top.y-.7,top.z+.18],[top.x+.08+j*.08,top.y-1.4-random(),top.z+.3]],[.045,.035,.005],0));}
 if(paths.length){addMesh(scope,root,mergeGeometries(paths),wood,'swamp-tree-aerial-roots');paths.forEach(g=>g.dispose());}if(moss.length){const material=scope.own(new THREE.MeshStandardMaterial({color:'#687b49',roughness:.95}));addMesh(scope,root,mergeGeometries(moss),material,'hanging-swamp-moss',false);moss.forEach(g=>g.dispose());}return count;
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
export async function createLife({scope,assets,manifest,profile,time}){const root=new THREE.Group();root.name='cenote-tree-and-submerged-habitat';const layout=habitatLayout(),[tx,,tz]=layout.tree,source=await assets.model(manifest,'island_tree_01',0),bark=scope.own(source.scene.getObjectsByProperty('isMesh',true)[0].material.clone());bark.color.multiplyScalar(.96);bark.roughness=.9;bark.normalScale.setScalar(.65);
 const geos=[];for(const r of layout.roots)geos.push(organicBranch(r.points,r.radii,profile.detail));const random=rng(5733);for(let i=0;i<10;i++){const a=i*2.399,[x,z]=aperture(a,1.2),[mx,mz]=aperture(a,1.1),[ex,ez]=aperture(a,.94);geos.push(organicBranch([[x,ceilingHeight(x,z)+SKYLIGHT.shaftHeight*.2/SKYLIGHT.flare,z],[mx,ceilingHeight(mx,mz)+SKYLIGHT.shaftHeight*.1/SKYLIGHT.flare,mz],[ex,2+random()*4,ez]],[.045,.03,.009],0));}addMesh(scope,root,mergeGeometries(geos),bark,'ancient-tree-trunk-buttress-and-roots');geos.forEach(g=>g.dispose());
 const aerialRoots=await canopy({scope,assets,manifest,root,time,profile});await stones({scope,assets,manifest,root,layout,time});const grass=aquaticPlants({scope,root,layout,time,detail:profile.detail});const ferns=await bankFerns({scope,assets,manifest,root,profile,time});
 const bounce=new THREE.PointLight('#91eadc',31,16,2);bounce.position.set(-18.6,2.2,15.5);bounce.layers.set(1);root.add(bounce);
 root.userData.lifeDiagnostics={centralTree:true,swampTree:true,treeHeight:SWAMP_TREE.height,treeSpread:SWAMP_TREE.spread,leafLayers:SWAMP_TREE.leafLayers,aerialRoots,treePosition:layout.tree,rootCount:layout.roots.length,hangingRoots:10,submergedBoulders:layout.stones.length,submergedGrassClumps:grass,submergedGrassTop:Math.max(...layout.grass.map(r=>r.y+r.height)),bankFerns:ferns,decorationColliders:0};return root;}
