import * as THREE from '../../vendor/three.module.js';
import {habitatBed} from './habitat.js';
import {createSkylight} from './skylight.js';
import {createLife} from './life.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,SKYLIGHT,cenoteShorePoint,rng,noise,relief,ceilingHeight,aperture,isAperture,wallPoint,bedHeight} from './config.js';

function geometry(scope,positions,uv,indices){const g=scope.own(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.attributes.uv.clone());g.setIndex(indices);g.computeVertexNormals();return g;}
function mesh(scope,root,g,mat,name,{shadow=true,under=false}={}){const m=new THREE.Mesh(g,mat);m.name=name;m.castShadow=shadow;m.receiveShadow=true;if(under)m.layers.enable(1);root.add(m);return m;}

export function createBed(scope,ground){const root=new THREE.Group(),p=[],uv=[],idx=[],rings=[0,.2,.4,.6,.75,.85,.9,.94,.97,.99,1,1.02,1.08,1.18],N=192;
 for(let j=0;j<rings.length;j++)for(let i=0;i<=N;i++){const [x,,z]=cenoteShorePoint(i/N*Math.PI*2,rings[j]);p.push(x,bedHeight(x,z),z);uv.push(x/3,z/3);if(j&&i){const n=j*(N+1)+i;idx.push(n,n-1,n-N-1,n-1,n-N-2,n-N-1);}}
 const mat=scope.own(ground.clone());mat.color.set('#bbc4ad');mesh(scope,root,geometry(scope,p,uv,idx),mat,'shore-and-lakebed',{shadow:false,under:true});
 const mp=[],mu=[],mi=[],[tx,,tz]=MAP.landmarks.tree,M=96,rings2=[0,.08,.16,.25,.36,.48,.6,.74,.86,1];for(let j=0;j<rings2.length;j++)for(let i=0;i<=M;i++){const a=i/M*Math.PI*2,r=rings2[j]*11,x=tx+Math.cos(a)*r*1.12,z=tz+Math.sin(a)*r;mp.push(x,habitatBed(x,z)+.012,z);mu.push(x/3,z/3);if(j&&i){const n=j*(M+1)+i;mi.push(n,n-1,n-M-1,n-1,n-M-2,n-M-1);}}mesh(scope,root,geometry(scope,mp,mu,mi),mat,'rooted-tree-bed-shoal',{shadow:false,under:true});return root;}

function calciteSurface(material){material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat stoneLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));float stoneTone=clamp(pow(max(stoneLuma,.001),.55)*1.2,.08,.85);diffuseColor.rgb=mix(vec3(stoneTone),diffuseColor.rgb*1.5,.12);');};material.customProgramCacheKey=()=> 'limestone-neutral-pbr-v1';return material;}
function solidRock(scope,stone){const root=new THREE.Group(),p=[],uv=[],idx=[],N=192;
 function grid(rows,point,uvAt,reverse=false){const start=p.length/3;for(let j=0;j<rows;j++)for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,pos=point(a,j);p.push(...pos);uv.push(...uvAt(a,j,pos));if(j&&i){const n=start+j*(N+1)+i,tri=[n,n-1,n-N-1,n-1,n-N-2,n-N-1];if(reverse)for(let k=0;k<tri.length;k+=3)[tri[k+1],tri[k+2]]=[tri[k+2],tri[k+1]];idx.push(...tri);}}}
 grid(49,(a,j)=>wallPoint(a,j/48),(a,j,pos)=>[a*MAP.water.radii[0]/2.8,pos[1]/2.8]);
 grid(12,(a,j)=>{const [x,,z]=cenoteShorePoint(a,1.4);return [x,(ceilingHeight(x,z)+.4)*j/11,z];},(a,j,pos)=>[a*15,pos[1]/3],true);
 // A three-metre rock volume with an irregular opening; underside and top are joined.
 const roof=(a,j,top)=>{const u=j/34,[x,,z]=cenoteShorePoint(a,1.40),[hx,hz]=aperture(a),px=x+(hx-x)*u,pz=z+(hz-z)*u;return [px,ceilingHeight(px,pz)+(top?3.1:0),pz];};
 grid(35,(a,j)=>roof(a,j,false),(_a,_j,pos)=>[pos[0]/2.8,pos[2]/2.8]);
 grid(35,(a,j)=>roof(a,j,true),(_a,_j,pos)=>[pos[0]/2.8,pos[2]/2.8],true);
 grid(2,(a,j)=>roof(a,34,j===1),(a,j)=>[a*4,j]);
 grid(2,(a,j)=>roof(a,0,j===1),(a,j)=>[a*20,j]);
 // The collapsed cenote shaft has a thick rim rather than a cut paper circle.
 grid(9,(a,j)=>{const u=j/8,[x,z]=aperture(a,1+u*SKYLIGHT.flare);return [x,ceilingHeight(x,z)+u*SKYLIGHT.shaftHeight,z];},(a,j)=>[a*4,j/2]);
 grid(9,(a,j)=>{const u=j/8,[x,z]=aperture(a,1.12+u*SKYLIGHT.flare);return [x,ceilingHeight(x,z)+u*SKYLIGHT.shaftHeight+.1,z];},(a,j)=>[a*4,j/2],true);
 const mat=scope.own(stone.clone());mat.color.set('#e0dfd2');calciteSurface(mat);mat.side=THREE.DoubleSide;mat.normalScale.setScalar(.75);mat.roughness=.87;
 mesh(scope,root,geometry(scope,p,uv,idx),mat,'continuous-limestone-vault');
 const ledgeShape=new THREE.Shape(MAP.water.ledge.map(([x,z])=>new THREE.Vector2(x,-z))),g=scope.own(new THREE.ExtrudeGeometry(ledgeShape,{depth:1.1,bevelEnabled:true,bevelSize:.25,bevelThickness:.15,bevelSegments:3,steps:1}));g.rotateX(-Math.PI/2);g.translate(0,-.35,0);mesh(scope,root,g,mat,'original-rock-ledge',{under:true});
 return {root,mat};}

// Rounded, fluted calcite profiles with a broad attached base and irregular bulbous taper.
export function flowstoneGeometry(scope,variant=0,detail=1){const p=[],uv=[],idx=[],sides=detail?14:10,rows=detail?22:16;
 for(let j=0;j<=rows;j++){const t=j/rows,bend=Math.sin(t*2.1+variant)*.055*t;for(let i=0;i<=sides;i++){const a=i/sides*Math.PI*2,body=.015+.46*Math.pow(1-t,1.65)+.055*Math.sin(t*17+variant)*Math.sin(t*Math.PI),flute=1+.13*Math.sin(a*7+variant+t*2)+.045*Math.cos(a*11-t*3),r=Math.max(.008,body*flute);p.push(Math.cos(a)*r+bend,-t,Math.sin(a)*r);uv.push(i/sides*1.8,t*2);if(j&&i){const n=j*(sides+1)+i;idx.push(n,n-1,n-sides-1,n-1,n-sides-2,n-sides-1);}}}
 return geometry(scope,p,uv,idx);}

export function scanGroups(){const random=rng(6931),groups=new Map(),records=[];
 for(let i=0;i<34;i++){const a=i/34*Math.PI*2+.05*random(),[x,,z]=cenoteShorePoint(a,1.045),d=Math.hypot(x-MAP.spawn.position[0],z-MAP.spawn.position[2]);records.push({id:i%2?'rock_face_01':'rock_face_02',lod:d<18?0:d<55?1:2,p:[x,-.3+random()*.7,z],s:[5+random()*3,3+random()*4,3+random()*2],yaw:Math.atan2(-x,-z-15)});}
 for(let i=0;i<38;i++){const a=random()*Math.PI*2,r=18+random()*23,x=Math.cos(a)*r,z=-15+Math.sin(a)*r;if(isAperture(x,z))continue;records.push({id:i%2?'rock_face_02':'rock_face_01',lod:1,p:[x,ceilingHeight(x,z)+1.4,z],s:[5+random()*4,3+random()*2,5+random()*3],yaw:random()*6.28,flip:true});}
 // Detailed bank rubble stays tied to the existing rock shelf, away from the cast lane.
 for(let i=0;i<12;i++){const x=-31+random()*7,z=14+random()*14;records.push({id:'rock_face_01',lod:0,p:[x,.12,z],s:[1.1+random()*1.5,.5+random()*.8,1+random()],yaw:random()*6.28});}
 for(const r of records){const key=r.id+':'+r.lod+':'+(r.flip?'roof':'bank');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 return {groups,records};
}
async function scanBatches({scope,assets,manifest,root,profile}){const {groups,records}=scanGroups(),dummy=new THREE.Object3D();
 for(const [key,entries]of groups){const [id,lod]=key.split(':'),gltf=await assets.model(manifest,id,+lod),box=new THREE.Box3().setFromObject(gltf.scene),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());gltf.scene.traverse(o=>{if(!o.isMesh)return;const geo=scope.own(o.geometry.clone().applyMatrix4(o.matrixWorld));geo.translate(-center.x,-center.y,-center.z);geo.scale(1/size.x,1/size.y,1/size.z);const material=scope.own(o.material.clone());material.color.set('#e2dfd4');calciteSurface(material);material.roughness=Math.max(.78,material.roughness);material.side=THREE.DoubleSide;const inst=scope.own(new THREE.InstancedMesh(geo,material,entries.length));entries.forEach((r,i)=>{dummy.position.set(...r.p);dummy.rotation.set(r.flip?Math.PI:0,r.yaw,0);dummy.scale.set(...r.s);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});inst.name='scanned-limestone-'+key;inst.castShadow=inst.receiveShadow=true;if(!entries[0].flip)inst.layers.enable(1);inst.computeBoundingSphere();root.add(inst);});}
 return records.length;}

export async function createGeology({scope,assets,manifest,profile,time}){const stone=await assets.material(manifest.textures.rock_06),{root,mat}=solidRock(scope,stone),random=rng(11243),dummy=new THREE.Object3D(),calcite=scope.own(mat.clone());calcite.color.set('#e0ddd2');calciteSurface(calcite);calcite.roughness=.72;calcite.normalScale.setScalar(.4);
 const clusters=[];for(let i=0;i<42;i++){const a=random()*Math.PI*2,r=12+random()*27,x=Math.cos(a)*r,z=-15+Math.sin(a)*r;if(isAperture(x,z))continue;const count=4+Math.floor(random()*5);for(let j=0;j<count;j++){const px=x+(random()-.5)*3,pz=z+(random()-.5)*3;if(isAperture(px,pz))continue;clusters.push({p:[px,ceilingHeight(px,pz)+.17,pz],height:j===0?2+random()*3.4:.4+random()*1.6,width:j===0?.5+random()*.5:.15+random()*.35,variant:i%3});}}
 for(let variant=0;variant<3;variant++)for(const detail of profile.detail?[0,1]:[0]){const entries=clusters.filter(r=>r.variant===variant&&(profile.detail&&Math.hypot(r.p[0]-MAP.spawn.position[0],r.p[2]-MAP.spawn.position[2])<28?1:0)===detail);if(!entries.length)continue;const geo=flowstoneGeometry(scope,variant,detail),inst=scope.own(new THREE.InstancedMesh(geo,calcite,entries.length));entries.forEach((r,i)=>{dummy.position.set(...r.p);dummy.rotation.set(0,random()*6.28,(random()-.5)*.08);dummy.scale.set(r.width*2,r.height,r.width*2);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});inst.name='attached-clustered-flowstone';inst.castShadow=inst.receiveShadow=true;inst.computeBoundingSphere();root.add(inst);}
 // Attached floor formations; all feet lie outside the original fishable boundary.
 const stalagmites=[];for(let i=0;i<28;i++){const a=i/28*Math.PI*2,[x,,z]=cenoteShorePoint(a,1.025);stalagmites.push({x,z,a,height:.6+random()*2});}
 const sg=flowstoneGeometry(scope,2,profile.detail),sm=scope.own(new THREE.InstancedMesh(sg,calcite,stalagmites.length));stalagmites.forEach((r,i)=>{dummy.position.set(r.x,Math.max(.15,bedHeight(r.x,r.z)),r.z);dummy.rotation.set(Math.PI,r.a,0);dummy.scale.set(.6,r.height,.6);dummy.updateMatrix();sm.setMatrixAt(i,dummy.matrix);});sm.castShadow=sm.receiveShadow=true;sm.name='bank-stalagmites';sm.computeBoundingSphere();root.add(sm);
 const scanned=await scanBatches({scope,assets,manifest,root,profile});
 // Root curtains remain attached to the shaft rim above the restored central tree.
 const bark=scope.own(new THREE.MeshStandardMaterial({color:'#66533c',roughness:.95})),rootGeos=[];for(let i=0;i<9;i++){const a=random()*6.28,[x,z]=aperture(a,1.30),[mx,mz]=aperture(a,1.13),[bx,bz]=aperture(a,1.01),top=ceilingHeight(x,z)+SKYLIGHT.shaftHeight*.30/SKYLIGHT.flare,points=[[x,top,z],[mx,ceilingHeight(mx,mz)+SKYLIGHT.shaftHeight*.13/SKYLIGHT.flare,mz],[bx,ceilingHeight(bx,bz)-.5-random()*2,bz]].map(p=>new THREE.Vector3(...p));rootGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),12,.025+random()*.025,6,false));}const rg=scope.own(mergeGeometries(rootGeos));rootGeos.forEach(g=>g.dispose());mesh(scope,root,rg,bark,'opening-root-curtain');
 await addWood({scope,assets,manifest,root});
 const life=await createLife({scope,assets,manifest,profile,time});root.add(life);
 const steel=scope.own(new THREE.MeshStandardMaterial({color:'#303a39',roughness:.7,metalness:.2}));const cases=[];for(const [x,z,w]of [[-26,19,1.1],[-28,18.7,.85]]){const box=new THREE.BoxGeometry(w,.55,.65);box.translate(x,.65,z);cases.push(box);}const caseGeo=scope.own(mergeGeometries(cases));cases.forEach(g=>g.dispose());mesh(scope,root,caseGeo,steel,'tackle-cases');
 const lantern=scope.own(new THREE.MeshStandardMaterial({color:'#ffd08a',emissive:'#ffa944',emissiveIntensity:2})),lg=scope.own(new THREE.CylinderGeometry(.15,.18,.34,12));lg.translate(-26,1.1,19);mesh(scope,root,lg,lantern,'lantern',{shadow:false});const lamp=new THREE.PointLight('#ffd3a0',16,9,2);lamp.position.set(-26,1.3,19);root.add(lamp);
 const bounce=new THREE.PointLight('#d7e2bc',180,55,2);bounce.position.set(8,9,-18);root.add(bounce);const skylight=createSkylight(scope);root.add(skylight);
 root.userData.caveDiagnostics={scannedRockInstances:scanned,flowstoneCount:clusters.length,stalagmiteCount:stalagmites.length,solidRoofThickness:3.1,giantTree:true,paperCards:0,decorationColliders:0,...life.userData.lifeDiagnostics,skylightBeams:3,skylightRadius:SKYLIGHT.radii};
 return root;
}

async function addWood({scope,assets,manifest,root}){const source=await assets.model(manifest,'dead_tree_trunk',1),box=new THREE.Box3().setFromObject(source.scene),s=box.getSize(new THREE.Vector3()),axis=s.x>s.y&&s.x>s.z?new THREE.Vector3(1,0,0):s.z>s.y?new THREE.Vector3(0,0,1):new THREE.Vector3(0,1,0),rot=new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(axis,new THREE.Vector3(0,1,0))),parts=[],bounds=new THREE.Box3(),dummy=new THREE.Object3D();source.scene.traverse(o=>{if(o.isMesh){const g=scope.own(o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(rot));g.computeBoundingBox();bounds.union(g.boundingBox);parts.push({g,m:o.material});}});const c=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),width=Math.max(size.x,size.z)/size.y;for(const {g,m}of parts){g.translate(-c.x,-bounds.min.y,-c.z).scale(1/size.y,1/size.y,1/size.y);const inst=scope.own(new THREE.InstancedMesh(g,m,MAP.landmarks.submergedLogs.length));MAP.landmarks.submergedLogs.forEach((log,i)=>{const A=new THREE.Vector3(...log.from),d=new THREE.Vector3(...log.to).sub(A),cross=log.radius*2/width;dummy.position.copy(A);dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize());dummy.scale.set(cross,d.length(),cross);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});inst.name='submerged-scanned-wood';inst.layers.enable(1);inst.castShadow=inst.receiveShadow=true;inst.computeBoundingSphere();root.add(inst);}}
