import * as THREE from '../../vendor/three.module.js';
import {habitatBed} from './habitat.js';
import {createSkylight} from './skylight.js';
import {createLife} from './life.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,SKYLIGHT,cenoteShorePoint,rng,noise,relief,ceilingHeight,aperture,isAperture,wallPoint,bedHeight} from './config.js';

function geometry(scope,positions,uv,indices){const g=scope.own(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.attributes.uv.clone());g.setIndex(indices);g.computeVertexNormals();return g;}
function mesh(scope,root,g,mat,name,{shadow=true,under=false}={}){const m=new THREE.Mesh(scope.own(g),mat);m.name=name;m.castShadow=shadow;m.receiveShadow=true;if(under)m.layers.enable(1);root.add(m);return m;}

export function createBed(scope,ground){const root=new THREE.Group(),p=[],uv=[],idx=[],rings=[...Array.from({length:31},(_,i)=>i/31),.98,.99,1],N=288;
 for(let j=0;j<rings.length;j++)for(let i=0;i<=N;i++){const [x,,z]=cenoteShorePoint(i/N*Math.PI*2,rings[j]);p.push(x,habitatBed(x,z),z);uv.push(x/3,z/3);if(j&&i){const n=j*(N+1)+i;idx.push(n,n-1,n-N-1,n-1,n-N-2,n-N-1);}}
 // Nest fine gravel in patches around the shoal, on the triangulated bed.
 const groundGeo=geometry(scope,p,uv,idx);
 const random=rng(10249),d=new THREE.Object3D(),ray=new THREE.Ray();
 const A=new THREE.Vector3(),B=A.clone(),C=A.clone(),hit=A.clone();
 // A sample belongs to exactly one angular sector. Only test its two
 // triangles per annulus, working inwards from the bank.
 function groundPoint(x,z){
   const {center,radii}=MAP.water;
   const angle=Math.atan2((z-center[1])/radii[1],(x-center[0])/radii[0]);
   const sector=Math.floor((1+angle/(2*Math.PI))%1*N);
   ray.origin.set(x,1,z);ray.direction.set(0,-1,0);
   for(let ring=rings.length-2;ring>=0;ring--){
     const start=6*(ring*N+sector);
     for(let l=start;l<start+6;l+=3){
       A.fromArray(p,3*idx[l]);B.fromArray(p,3*idx[l+1]);C.fromArray(p,3*idx[l+2]);
       if(ray.intersectTriangle(A,B,C,false,hit))return hit;
     }
   }
 }
 const grit=scope.own(ground.clone());grit.roughness=.93;
 const chips=scope.own(new THREE.InstancedMesh(scope.own(new THREE.IcosahedronGeometry(1,0)),grit,390));
 let k=0;
 for(let i=0;i<26;i++){
   const x=-22+random()*6,z=15+random()*6;
   for(let j=0;j<15;j++){
     const s=.014+random()**3*.094;
     const pt=groundPoint(x+random()-.5,z+random()-.5);
     if(!pt||pt.y>-.26)continue;
     d.position.copy(pt);d.rotation.set(.26,random()*6.28,.14);
     d.scale.set(s,.44*s,s*.73);d.updateMatrix();chips.setMatrixAt(k,d.matrix);
     chips.setColorAt(k++,new THREE.Color().setScalar(.31+random()*.97));
   }
 }
 chips.count=k;chips.name='submerged-gravel';chips.layers.set(1);chips.receiveShadow=true;root.add(chips);
 // The wall's first ring joins the bed at scale 1. Extending sand beyond
 // that seam clips the sloped rock behind the station.
 const mat=scope.own(ground.clone());mat.color.set('#dfd1ab');
 mat.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec2 grain=lakePos.xz;
     float pocket=1.-smoothstep(2.,8.,length(grain-vec2(-19.,17.)));
     float ripple=sin(4.*grain.x+sin(3.*grain.y)+sin(1.7*grain.x+grain.y));
     diffuseColor.rgb*=mix(vec3(1.),vec3(1.13,1.08,.92)*(.91+.16*ripple),pocket);
   `);
 };
 mesh(scope,root,groundGeo,mat,'shore-and-lakebed',{shadow:false,under:true});
 return root;}

function calciteSurface(material){
 material.envMapIntensity=.24;
 material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 rock=lakePos*.74;
     float flow=sin(rock.x+sin(rock.z*1.5))+cos(rock.z*.84+rock.y*.36);
     float crust=smoothstep(.04,.76,flow+.43*sin(rock.y*4.+rock.x*2.));
     float value=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
     vec3 mineral=mix(vec3(.72,.77,.73),vec3(1.15,.92,.66),crust);
     vec2 contact=max(abs(rock.xz/.74-vec2(-26.,19.))-vec2(.53,.31),vec2(0.));
     float ao=1.-.85*exp(-length(contact)*13.)*(1.-smoothstep(.8,1.1,lakePos.y));
     float moss=smoothstep(.2,1.5,flow)*(1.-smoothstep(.15,2.7,abs(rock.y)));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(pow(max(value,.001),.71)),.68)
       *ao*mineral*mix(vec3(1.),vec3(.38,.54,.22),moss);
   `);
 };
 material.customProgramCacheKey=()=> 'cenote-minerals-v2';
 return material;
}

// Horizontal profile erodes inward above the original waterline. The lower
// rings meet the same polygon that is used for the station and cast rules.
function shelf(scope){
 const rim=[],points=MAP.water.ledge,p=[],uv=[],idx=[];
 for(const [i,[x,z]] of points.entries()){
   const [ex,ez]=points[(i+1)%points.length],n=Math.ceil(Math.hypot(ex-x,ez-z)/.16);
   for(let k=0;k<n;k++)rim.push([x+(ex-x)*k/n,z+(ez-z)*k/n]);
 }
 const levels=[[1,-2],[1,0],[.989,.31],[1,.49],[.969,.65],[.953,.77],[.888,.81],[.74,.81],[.55,.81],[.36,.81],[.19,.81],[.001,.81]];
 for(const [j,[r,y]] of levels.entries())for(const [i,[x,z]] of rim.entries()){
   const edge=j>=2&&j<=6;
   const f=r+(edge?.037*noise(x*1.6,y*3+z*1.6)+.024*noise(x*4,z*4):0);
   const px=-28+(x+28)*f,pz=21+(z-21)*f;
   const py=y+(edge?.12*noise(x*1.7,z*2.2+y):j>6?.022*noise(px*2,pz*2):0);
   const n=p.length/3,b=rim.length,next=i+1===b?n-b+1:n+1;
   p.push(px,py,pz);uv.push((px+.38*py)/2.2,(pz+.65*py)/2.2);
   if(j)idx.push(n,n-b,next,next,n-b,next-b);
 }
 return geometry(scope,p,uv,idx);
}
function solidRock(scope,stone){const root=new THREE.Group(),p=[],uv=[],idx=[],N=192;
 function grid(rows,point,uvAt,reverse=false){const start=p.length/3;for(let j=0;j<rows;j++)for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,pos=point(a,j);p.push(...pos);uv.push(...uvAt(a,j,pos));if(j&&i){const n=start+j*(N+1)+i,tri=[n,n-1,n-N-1,n-1,n-N-2,n-N-1];if(reverse)for(let k=0;k<tri.length;k+=3)[tri[k+1],tri[k+2]]=[tri[k+2],tri[k+1]];idx.push(...tri);}}}
 grid(49,(a,j)=>wallPoint(a,j/48),(a,j,pos)=>[a*7+.12*relief(pos[0],pos[2]),pos[1]/4+.25*Math.sin(a*12)]);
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
 const mat=scope.own(stone.clone());mat.color.set('#e0dfd2');calciteSurface(mat);mat.side=THREE.DoubleSide;mat.normalScale.setScalar(1.18);mat.roughness=.87;
 mesh(scope,root,geometry(scope,p,uv,idx),mat,'continuous-limestone-vault');
 mesh(scope,root,shelf(scope),mat,'original-rock-ledge',{under:true});
 return {root,mat};}

// Rounded, fluted calcite profiles with a broad attached base and irregular bulbous taper.
export function flowstoneGeometry(scope,variant=0,detail=1){const p=[],uv=[],idx=[],sides=detail?14:10,rows=detail?22:16;
 for(let j=0;j<=rows;j++){const t=j/rows,bend=Math.sin(t*2.1+variant)*.055*t;for(let i=0;i<=sides;i++){const a=i/sides*Math.PI*2,body=.015+.46*Math.pow(1-t,1.65)+.055*Math.sin(t*17+variant)*Math.sin(t*Math.PI),flute=1+.13*Math.sin(a*7+variant+t*2)+.045*Math.cos(a*11-t*3),r=Math.max(.008,body*flute);p.push(Math.cos(a)*r+bend,-t,Math.sin(a)*r);uv.push(i/sides*1.8,t*2);if(j&&i){const n=j*(sides+1)+i;idx.push(n,n-1,n-sides-1,n-1,n-sides-2,n-sides-1);}}}
 return geometry(scope,p,uv,idx);}

export function scanGroups(detail=1){const random=rng(6931),groups=new Map(),records=[];
 for(let i=0;i<34;i++){const a=i/34*Math.PI*2+.05*random(),[x,,z]=cenoteShorePoint(a,.998+.028*random()),d=Math.hypot(x-MAP.spawn.position[0],z-MAP.spawn.position[2]);records.push({id:i%2?'rock_face_01':'rock_face_02',lod:d<18?0:d<45?1:2,p:[x,.6+random()*2,z],s:[7+random()*6,4+random()*7,3+random()*4],yaw:Math.atan2(-x,-z-15)});}
 for(let i=0;i<57;i++){
   const a=i*2.399,[x,y,z]=wallPoint(a,.34+.55*random());
   records.push({id:i%3?'rock_face_02':'rock_face_01',lod:2,p:[x,y,z],
     s:[5+random()*6,3+random()*4,2+random()*3],yaw:Math.atan2(-x,-z-15)+random()*.48});
 }
 for(let i=0;i<38;i++){const a=random()*Math.PI*2,r=18+random()*23,x=Math.cos(a)*r,z=-15+Math.sin(a)*r;if(isAperture(x,z))continue;records.push({id:i%2?'rock_face_02':'rock_face_01',lod:2,p:[x,ceilingHeight(x,z)+1.25,z],s:[5+random()*4,3+random()*2,5+random()*3],yaw:random()*6.28,flip:true});}
 // Detailed bank rubble stays tied to the existing rock shelf, away from the cast lane.
 for(let i=0;i<12;i++){const x=-29+random()*4,z=i<7?13+random()*4:24+random()*3;records.push({id:'rock_face_01',lod:1,p:[x,.8,z],s:[1.1+random()*1.5,.5+random()*.8,1+random()],yaw:random()*6.28});}
 for(let i=records.length-1;i>=0;i--){
   const {p:[x,y,z],s:[w]}=records[i];
   if(w>4&&Math.hypot(x+25,z-20)<11&&y<12)records.splice(i,1);
 }
 for(const r of records){if(!detail)r.lod=Math.min(2,r.lod+1);const key=r.id+':'+r.lod+':'+(r.flip?'roof':'bank');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 return {groups,records};
}
async function scanBatches({scope,assets,manifest,root,profile}){const {groups,records}=scanGroups(profile.detail),dummy=new THREE.Object3D();
 for(const [key,entries]of groups){const [id,lod]=key.split(':'),gltf=await assets.model(manifest,id,+lod),box=new THREE.Box3().setFromObject(gltf.scene),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());gltf.scene.traverse(o=>{if(!o.isMesh)return;const geo=scope.own(o.geometry.clone().applyMatrix4(o.matrixWorld));geo.translate(-center.x,-center.y,-center.z);geo.scale(1/size.x,1/size.y,1/size.z);const material=scope.own(o.material.clone());material.color.set('#e2dfd4');calciteSurface(material);material.roughness=Math.max(.78,material.roughness);material.side=THREE.DoubleSide;const inst=scope.own(new THREE.InstancedMesh(geo,material,entries.length));entries.forEach((r,i)=>{dummy.position.set(...r.p);dummy.rotation.set((r.flip?Math.PI:0)+.23*Math.cos(i*6.9),r.yaw,.37*Math.sin(i*2.4));dummy.scale.set(...r.s);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});inst.name='scanned-limestone-'+key;inst.castShadow=inst.receiveShadow=true;if(!entries[0].flip)inst.layers.enable(1);inst.computeBoundingSphere();root.add(inst);});}
 return records.length;}

function addCamp(scope,root,stone,detail){
 const steel=scope.own(new THREE.MeshStandardMaterial({color:'#424842',roughness:.42,metalness:.72}));
 const brass=scope.own(new THREE.MeshStandardMaterial({color:'#b4874c',roughness:.36,metalness:.76}));
 const body=scope.own(new THREE.MeshStandardMaterial({color:'#293833',roughness:.82}));
 const shells=[],frames=[],clips=[];
 function part(batch,g,x,y,z){batch.push(g.translate(x,y,z));}
 function box(batch,x,y,z,w,h,d){part(batch,new THREE.BoxGeometry(w,h,d),x,y,z);}
 for(const [x,z,w] of [[-26,19,1.06],[-27.4,18.55,.85]]){
   box(shells,x,1,z,w,.46,.6);
   box(shells,x,1.31,z,w+.016,.12,.625);
   box(frames,x,1.24,z,w+.026,.03,.638);
   for(const sign of [-1,1]){
     const edge=x+sign*(w*.5-.026);
     box(frames,edge,1.07,z,.058,.58,.637);
     box(clips,x+sign*w*.31,1.22,z+.33,.075,.17,.025);
     box(frames,x+sign*w*.31,1.23,z+.35,.045,.062,.014);
     box(frames,x+sign*.13,1.15,z+.35,.032,.048,.095);
   }
   box(frames,x,1.15,z+.396,.29,.045,.036);
 }
 const x=-26.19,z=19;
 for(const [y,r,h] of [[1.41,.144,.08],[1.465,.123,.03],[1.735,.138,.04],[1.8,.086,.1]]){
   part(frames,new THREE.CylinderGeometry(r*.82,r,h,24),x,y,z);
 }
 for(let i=0;i<6;i++){
   const a=i*Math.PI/3;
   part(clips,new THREE.CylinderGeometry(.007,.009,.28,6),x+.114*Math.cos(a),1.6,z+.114*Math.sin(a));
 }
 for(const y of [1.49,1.665,1.704])part(clips,new THREE.TorusGeometry(.112,.006,6,24).rotateX(Math.PI/2),x,y,z);
 part(frames,new THREE.TorusGeometry(.14,.009,8,28,Math.PI),x,1.75,z);
 for(const [batch,m,name] of [[shells,body,'tackle-cases'],[frames,steel,'lantern-cage'],[clips,brass,'brass-fittings']]){
   mesh(scope,root,mergeGeometries(batch),m,name);batch.forEach(g=>g.dispose());
 }
 const lantern=scope.own(new THREE.MeshStandardMaterial({color:'#ffb055',emissive:'#ffad4e',emissiveIntensity:2.8}));
 mesh(scope,root,new THREE.CylinderGeometry(.089,.105,.25,24).translate(x,1.6,z),lantern,'lantern',{shadow:false});
 const lamp=new THREE.PointLight('#ffbf7c',5,6,2);
 lamp.position.set(x+.21,1.69,z+.26);root.add(lamp);
 const random=rng(443),d=new THREE.Object3D();
 const rubbleGeo=scope.own(new THREE.IcosahedronGeometry(1,detail?3:2));
 const verts=rubbleGeo.attributes.position;
 for(let i=0;i<verts.count;i++){
   const px=verts.getX(i),py=verts.getY(i),pz=verts.getZ(i);
   const r=1+.22*noise(px*3+py,pz*3)+.09*noise(px*8,pz*8+py);
   verts.setXYZ(i,px*r,py*r,pz*r);
 }
 rubbleGeo.computeVertexNormals();
 const rubble=scope.own(new THREE.InstancedMesh(rubbleGeo,stone,detail?54:32));
 for(let i=0;i<rubble.count;i++){
   const s=.08+.65*random()**1.6;
   d.position.set(-28+random()*4.7,.77+random()*.11,25+random()*1.5);
   d.scale.set(s,.76*s,s*1.1);d.rotation.set(.24,random()*6,.31);d.updateMatrix();
   rubble.setMatrixAt(i,d.matrix);rubble.setColorAt(i,new THREE.Color().setScalar(.45+.52*random()));
 }
 rubble.receiveShadow=true;rubble.name='station-scree';root.add(rubble);

 const gravel=scope.own(new THREE.InstancedMesh(scope.own(new THREE.DodecahedronGeometry(1,0)),stone,detail?240:108));
 for(let i=0;i<gravel.count;i++){
   const s=.012+.12*random()**3;
   d.position.set(-23.72-random()**2*1.9,.802,20+random()*5.5);
   d.scale.set(s,.26*s,s*.69);d.rotation.set(.12,random()*6,.2);d.updateMatrix();
   gravel.setMatrixAt(i,d.matrix);gravel.setColorAt(i,new THREE.Color().setScalar(.25+.68*random()));
 }
 gravel.receiveShadow=true;gravel.name='limestone-chips';root.add(gravel);
}

export async function createGeology({scope,assets,manifest,profile,time}){const stone=await assets.material(manifest.textures.rock_06),{root,mat}=solidRock(scope,stone),random=rng(11243),dummy=new THREE.Object3D(),calcite=scope.own(mat.clone());calcite.color.set('#e0ddd2');calciteSurface(calcite);calcite.roughness=.72;calcite.normalScale.setScalar(.4);
 const clusters=[];for(let i=0;i<42;i++){const a=random()*Math.PI*2,r=12+random()*27,x=Math.cos(a)*r,z=-15+Math.sin(a)*r;if(isAperture(x,z))continue;const count=4+Math.floor(random()*5);for(let j=0;j<count;j++){const px=x+(random()-.5)*3,pz=z+(random()-.5)*3;if(isAperture(px,pz))continue;clusters.push({p:[px,ceilingHeight(px,pz)+.17,pz],height:j===0?2+random()*3.4:.4+random()*1.6,width:j===0?.5+random()*.5:.15+random()*.35,variant:i%3});}}
 // Compact curtains form at seepage lines along the ceiling. The individual
 // flutes overlap and vary in length along a single meandering fissure.
 for(const [cx,cz,angle,length] of [[-19,-5,.48,7],[-27,1,2.2,5],[-8,-28,.29,7],[22,1,1.74,6],[5,13,.31,4],[-12,16,1.1,4]]){
   for(let i=-8;i<=8;i++){
     const x=cx+Math.cos(angle)*i*.31,z=cz+Math.sin(angle)*i*.31+.34*Math.cos(i*.65);
     if(isAperture(x,z))continue;
     const fade=1-Math.abs(i/10);
     clusters.push({p:[x,ceilingHeight(x,z)+.38,z],height:1+length*fade*(.42+.61*random()),width:.35+.78*fade,variant:Math.abs(i)%3});
   }
 }
 for(let variant=0;variant<3;variant++)for(const detail of profile.detail?[0,1]:[0]){const entries=clusters.filter(r=>r.variant===variant&&(profile.detail&&Math.hypot(r.p[0]-MAP.spawn.position[0],r.p[2]-MAP.spawn.position[2])<28?1:0)===detail);if(!entries.length)continue;const geo=flowstoneGeometry(scope,variant,detail),inst=scope.own(new THREE.InstancedMesh(geo,calcite,entries.length));entries.forEach((r,i)=>{dummy.position.set(...r.p);dummy.rotation.set(0,random()*6.28,(random()-.5)*.08);dummy.scale.set(r.width*2,r.height,r.width*2);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});inst.name='attached-clustered-flowstone';inst.castShadow=inst.receiveShadow=true;inst.computeBoundingSphere();root.add(inst);}
 // Attached floor formations; all feet lie outside the original fishable boundary.
 const stalagmites=[];for(let i=0;i<28;i++){const a=i/28*Math.PI*2,[x,,z]=cenoteShorePoint(a,1.025);if(Math.hypot(x+24,z-22)>5)stalagmites.push({x,z,a,height:.6+random()*2});}
 const sg=flowstoneGeometry(scope,2,profile.detail),sm=scope.own(new THREE.InstancedMesh(sg,calcite,stalagmites.length));stalagmites.forEach((r,i)=>{dummy.position.set(r.x,Math.max(.15,bedHeight(r.x,r.z)),r.z);dummy.rotation.set(Math.PI,r.a,0);dummy.scale.set(.6,r.height,.6);dummy.updateMatrix();sm.setMatrixAt(i,dummy.matrix);});sm.castShadow=sm.receiveShadow=true;sm.name='bank-stalagmites';sm.computeBoundingSphere();root.add(sm);
 const scanned=await scanBatches({scope,assets,manifest,root,profile});
 // Root curtains remain attached to the shaft rim above the restored central tree.
 const bark=scope.own(new THREE.MeshStandardMaterial({color:'#66533c',roughness:.95})),rootGeos=[];for(let i=0;i<9;i++){const a=random()*6.28,[x,z]=aperture(a,1.30),[mx,mz]=aperture(a,1.13),[bx,bz]=aperture(a,1.01),top=ceilingHeight(x,z)+SKYLIGHT.shaftHeight*.30/SKYLIGHT.flare,points=[[x,top,z],[mx,ceilingHeight(mx,mz)+SKYLIGHT.shaftHeight*.13/SKYLIGHT.flare,mz],[bx,ceilingHeight(bx,bz)-.5-random()*2,bz]].map(p=>new THREE.Vector3(...p));rootGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),12,.025+random()*.025,6,false));}const rg=scope.own(mergeGeometries(rootGeos));rootGeos.forEach(g=>g.dispose());mesh(scope,root,rg,bark,'opening-root-curtain');
 const life=await createLife({scope,assets,manifest,profile,time});root.add(life);
 addCamp(scope,root,mat,profile.detail);
 const bounce=new THREE.PointLight('#e8efdf',172,42,2);bounce.position.set(3.1,10.8,-13.2);root.add(bounce);const skylight=createSkylight(scope);root.add(skylight);
 // Keep opaque casters off the renderer's shared depth material. Its cached
 // map uniform could re-upload the old branch texture after the view closed.
 const depth=scope.own(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}));
 root.traverse(o=>{
   if(o.isMesh&&o.layers.isEnabled(1))o.userData.wet=true;
   if(o.isMesh&&o.castShadow&&!o.material.alphaTest)o.customDepthMaterial=depth;
 });
 root.userData.caveDiagnostics={scannedRockInstances:scanned,flowstoneCount:clusters.length,stalagmiteCount:stalagmites.length,solidRoofThickness:3.1,giantTree:true,paperCards:0,decorationColliders:0,...life.userData.lifeDiagnostics,skylightBeams:3,skylightRadius:SKYLIGHT.radii};
 return root;
}
