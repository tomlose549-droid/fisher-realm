import * as THREE from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,BANYAN,SKYLIGHT,rng,aperture,ceilingHeight} from './config.js';
import {surface,foliage} from '../lake-woodland.js';
import {habitatLayout,habitatBed} from './habitat.js';

export function organicBranch(points,radii,detail=1){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),steps=detail?40:25,sides=detail?14:10,frames=curve.computeFrenetFrames(steps,false),pos=[],uv=[],idx=[];
 for(let j=0;j<=steps;j++){const t=j/steps,p=curve.getPointAt(t),f=t*(radii.length-1),k=Math.min(radii.length-2,Math.floor(f)),r=THREE.MathUtils.lerp(radii[k],radii[k+1],f-k);for(let i=0;i<=sides;i++){const a=i/sides*Math.PI*2,radius=r*(1+.075*Math.sin(a*7+t*9)+.035*Math.sin(a*11-t*13)),v=p.clone().addScaledVector(frames.normals[j],Math.cos(a)*radius).addScaledVector(frames.binormals[j],Math.sin(a)*radius);pos.push(v.x,v.y,v.z);uv.push(i/sides*2,t*curve.getLength()/2);if(j&&i){const n=j*(sides+1)+i;idx.push(n,n-1,n-sides-1,n-1,n-sides-2,n-sides-1);}}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.attributes.uv.clone());g.setIndex(idx);g.computeVertexNormals();return g;}

function addMesh(scope,root,g,m,name,under=true){scope.own(g);const o=new THREE.Mesh(g,m);o.name=name;o.castShadow=o.receiveShadow=true;if(under)o.layers.enable(1);root.add(o);return o;}
export const trunkFlare=y=>1+.5*Math.max(0,1-Math.max(0,y)/7)**2;
// Local X follows the long arm of the crown, Z faces the near bank.
export function banyanGeometry(scope,detail){
 const [tx,,tz]=MAP.landmarks.tree,wood=surface(),leaves=surface(),anchors=[],props=[];
 const random=rng(9211),spray=rng(413),tendril=rng(279),cord=rng(937);
 const v=(x,y,z)=>{
   const span=x*BANYAN.spread;
   return new THREE.Vector3(tx+.863*span-.505*z,y,tz+.505*span+.863*z);
 };
 const out=(p,a,r,h)=>p.clone().add(new THREE.Vector3(Math.cos(a)*r,h,Math.sin(a)*r));

 // Transport the cross section along the whole branch. Deep soft ribs at the
 // foot continue into the trunk while the young wood has a smoother surface.
 function bough(path,widths,size=1){
   const spline=new THREE.CatmullRomCurve3(path);
   const steps=(path.length-1)*[detail?3:2,detail?6:4,detail?9:6][size];
   const sides=[detail?6:4,detail?14:9,detail?56:34][size];
   const frames=spline.computeFrenetFrames(steps,false);
   const length=spline.getLength(),phase=path[0].x+path[0].z;
   const tint=new THREE.Color();
   for(let i=0;i<=steps;i++){
     const t=i/steps,center=spline.getPointAt(t),u=spline.getUtoTmapping(t),f=u*(path.length-1);
     const k=Math.min(path.length-2,Math.floor(f)),r=THREE.MathUtils.lerp(widths[k],widths[k+1],f-k);
     for(let j=0;j<=sides;j++){
       const a=2*Math.PI*j/sides;
       const q=a+phase+.28*Math.sin(t*4)+.1*Math.sin(a*3+t*5);
       const flute=.65*Math.cos(7*q)+.3*Math.sin(13*q+t*6)+.17*Math.cos(18*q);
       const R=r*(1+flute*(size===2?.17:.065));
       const p=center.clone().addScaledVector(frames.normals[i],Math.cos(a)*R)
         .addScaledVector(frames.binormals[i],Math.sin(a)*R);
       const light=(.89+.23*flute)*(.65+.35*THREE.MathUtils.smoothstep(p.y,0,3));
       tint.setRGB(light*1.06,light*.96,light*.84);
       const index=wood.vertex(p,j/sides*(size===2?4:1),t*length*.42,tint);
       if(i&&j)wood.join(index,sides+1);
     }
   }
   return spline;
 }

 const spine=[v(0,-.65,0),v(-.08,1.3,0),v(-.65,4.8,.15),v(-1.24,8.7,.48),
   v(-.42,12,.12),v(1.15,16,-.45),v(1.54,21,.16),v(.18,27,.5),v(.73,34,0),v(-.22,BANYAN.height,1)];
 bough(spine,[1.93*trunkFlare(0),1.98,1.43,1.2,.96,.78,.62,.46,.32,.046],2);
 // Long asymmetric buttresses fuse at different heights along the bole.
 for(let i=0;i<13;i++){
   const a=i*2.399,r=2.9+2.75*random();
   const foot=out(spine[0],a,r,0);foot.y=habitatBed(foot.x,foot.z)-.27;
   const upper=out(spine[3],a+.37,.93,random()*1.3);
   bough([foot,out(spine[1],a-.12,r*.65,-.67),out(spine[1],a+.09,1.93,1.04),
     out(spine[2],a+.23,1.32,.56),upper,spine[4]],[.29,.58,.55,.36,.22,.1]);
 }

 // Off-centre scaffolds leave windows of sky between the major forks.
 // Each row gives the trunk attachment, crook, fork and distal growing tip.
 const arms=[
   [3,[-4.4,11,1],[-6.7,12.3,3.1],[-9.8,15.2,4.5]],
   [3,[2.65,11.9,1.9],[7.9,13.7,2.7],[12.1,14.6,3.4]],
   [3,[-2.5,12.1,4.5],[-1.5,14.4,7.3],[-3.4,16.1,9.1]],
   [4,[1.6,13.6,-3.3],[4.6,15.5,-6.1],[8.2,17.4,-6.9]],
   [4,[-4.1,14,-2.4],[-7.3,15.8,-3.5],[-9.6,18.9,-1.6]],
   [4,[3.5,15.2,3],[4.7,17.9,6.3],[7.4,18.8,8.3]],
   [5,[-1.7,18.6,1.5],[-5.8,20.4,4.2],[-9.5,20.6,6.6]],
   [5,[4.6,17.7,-.5],[7,20.2,-2],[10.2,22.9,-1.4]],
   [5,[1.1,19,-4.2],[-1.7,22.1,-5.3],[-4.1,23,-6.5]],
   [6,[-1.2,23.5,3.6],[-4.2,25.5,5.1],[-6.5,28,5.6]],
   [6,[4.7,23.7,2.9],[5.8,26.7,5.1],[9.1,27,6.3]],
   [6,[2.4,24.3,-4],[3.7,27,-6],[6.8,28,-7]]
 ];
 const foliageAt=(p,a,w)=>{
   const count=detail?7:5;
   for(let i=0;i<count;i++){
     const dir=a+(i-2.6)*.83+spray()*.48,scale=w*(.64+.61*spray());
     foliage(leaves,p,dir,scale,scale*(.39+.26*spray()),0,.82+.53*spray(),
       detail?4:2,spray()*.67-.26,[.024,.03]);
   }
 };
 function branchlets(arm,n){
   for(let j=0;j<n;j++){
     const base=arm.getPoint(.44+.55*j/(n-1));
     const a=Math.atan2(base.z-tz,base.x-tx)+(j%2?-1:1)*(.25+random()*1.54);
     const reach=1+random()*2.35,rise=.37+random()*1.74;
     const mid=out(base,a-.33,reach*.56,rise*.66),tip=out(base,a,reach,rise);
     bough([base,mid,tip],[.18,.09,.012],0);
     foliageAt(tip,a,2.12+spray()*1.38);
     if(j%2===0){
       const fork=out(mid,a+1.6,1.48,.28+random());
       bough([mid,fork],[.075,.009],0);foliageAt(fork,a+1.6,2.54);
     }
   }
 }
 arms.forEach(([index,c,f,e],i)=>{
   const crook=v(...c),fork=v(...f),tip=v(...e),start=spine[index];
   const knee=start.clone().lerp(crook,.47);knee.y+=.69;
   const arm=bough([start,knee,crook,fork,tip],[.81,.66,.47,.3,.055]);
   anchors.push(crook,fork);
   branchlets(arm,11);
   if(i>=6)return;
   // Young growth on the shaded crooks breaks up the hard edge of the crown.
   for(let j=0;j<4;j++){
     const base=arm.getPoint(.38+j*.085),a=i*2.13+j*.76;
     const tip=out(base,a,1.05+.39*Math.sin(a),.44*Math.cos(a));
     bough([base,out(base,a+.36,.57,.24),tip],[.085,.052,.008],0);
     for(let n=0;n<4;n++){
       const width=.92+.4*Math.cos(n*1.4);
       foliage(leaves,tip,a+n*1.7,width,width*.57,0,.96+.18*Math.sin(n),detail?3:2,-.14,[.024,.03]);
     }
   }
   // Old grounded columns and finer descending roots share a branch anchor.
   for(const u of [.47+.1*random(),.72+.15*random()]){
     const top=arm.getPoint(u),a=i*2.4+u*5;
     const foot=out(top,a,.45+random()*1.3,0).lerp(spine[0],u>.7?.28:.53);
     foot.y=habitatBed(foot.x,foot.z)-.22;props.push({top,foot});
     const bend=top.clone().lerp(foot,.48),kink=out(bend,a+.76,.39,.53);
     const s=(u>.7?.63:1.2)+random()*.55;
     const leg=bough([top,out(top.clone().lerp(foot,.19),a-.2,.19,0),kink,out(foot,a-.93,.59,2.24-foot.y),
       out(foot,a+.34,.2,.62-foot.y),foot],[.38*s,.23*s,.146*s,.23*s,.33*s,.5*s]);
     // Younger roots wrap the prop and split away near the waterline.
     for(let j=0;j<3;j++){
       const dir=j*2.094+a,root=out(foot,dir,.67+cord()*.81,0);
       root.y=habitatBed(root.x,root.z)-.22;
       bough([leg.getPoint(.12),out(leg.getPoint(.33),dir+.65,.18*s,0),
         out(leg.getPoint(.56),dir-.35,.25*s,0),out(leg.getPoint(.67),dir,.29*s,0),root],
         [.088*s,.082*s,.102*s,.134*s,.16*s],0);
     }
     for(let j=0;j<(detail?9:6);j++){
       const p=arm.getPoint(u+tendril()*.098),len=.85+tendril()**1.7*6.2;
       bough([p,out(p,a+.2,.17,-len*.32),out(p,a-.51,.22,-len*.75),out(p,a,.26,-len)],
         [.038+.042*tendril(),.035,.023,.005],0);
     }
   }
 });
 // A finer upper crown emerges into the daylight above the limestone shaft.
 for(let i=0;i<13;i++){
   const a=i*2.399,start=spine[i<7?7:8],r=i<7?9:6;
   const fork=out(start,a+.31,r*.51,2.7),tip=out(start,a,r,4+random()*1.55);
   const arm=bough([start,fork,tip],[.43,.22,.02]);
   branchlets(arm,7);
 }
 foliageAt(spine.at(-1),1.9,2.7);
 // Train exposed tips into the flared shaft. Apply the same continuous
 // bend to leaves, bark and epiphyte anchors so that their joints stay put.
 function fit(point){
   if(point.y<7)return point;
   const lean=THREE.MathUtils.smoothstep(point.y,7,20);
   const x=point.x-6+.82*lean,z=point.z+20+1.77*lean;
   const a=Math.atan2(z/SKYLIGHT.radii[1],x/SKYLIGHT.radii[0]),[sx,sz]=aperture(a);
   const radius=Math.hypot(x,z)/Math.hypot(sx-6,sz+20);
   if(radius<=.69)return point.set(6+x,point.y,z-20);
   const amount=THREE.MathUtils.smoothstep(point.y,8,11)*
     (1-THREE.MathUtils.smoothstep(point.y,21,31));
   const scale=1-amount*(1-(.69+.25*Math.tanh((radius-.69)*4))/radius);
   return point.set(6+x*scale,point.y,-20+z*scale);
 }
 function finish(batch){
   const g=batch.geometry(scope),p=g.attributes.position,tmp=new THREE.Vector3();
   for(let i=0;i<p.count;i++){
     fit(tmp.fromBufferAttribute(p,i));p.setXYZ(i,tmp.x,tmp.y,tmp.z);
   }
   g.computeVertexNormals();
   return g;
 }
 anchors.forEach(fit);
 for(const prop of props)fit(prop.top);
 return {wood:finish(wood),leaves:finish(leaves),anchors,props};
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
 const bark=scope.own(new THREE.MeshStandardMaterial({map:grain,bumpMap:grain,bumpScale:.06,color:'#cbbea6',roughness:.83,side:THREE.DoubleSide}));
 const geos=[];for(const r of layout.roots)geos.push(organicBranch(r.points,r.radii,profile.detail));const random=rng(5733);for(let i=0;i<10;i++){const a=i*2.399,[x,z]=aperture(a,1.2),[mx,mz]=aperture(a,1.1),[ex,ez]=aperture(a,.94);geos.push(organicBranch([[x,ceilingHeight(x,z)+SKYLIGHT.shaftHeight*.2/SKYLIGHT.flare,z],[mx,ceilingHeight(mx,mz)+SKYLIGHT.shaftHeight*.1/SKYLIGHT.flare,mz],[ex,2+random()*4,ez]],[.045,.03,.009],0));}addMesh(scope,root,mergeGeometries(geos),bark,'ancient-tree-trunk-buttress-and-roots');geos.forEach(g=>g.dispose());
 const aerialRoots=await canopy({scope,assets,root,time,profile,bark});await stones({scope,assets,manifest,root,layout,time});const grass=aquaticPlants({scope,root,layout,time,detail:profile.detail});const ferns=await bankFerns({scope,assets,manifest,root,profile,time});
 const bounce=new THREE.PointLight('#a3e9da',23,15,2);bounce.position.set(-20,2.8,17.6);bounce.layers.set(1);root.add(bounce);
 root.userData.lifeDiagnostics={centralTree:true,treeForm:'banyan',treeHeight:BANYAN.height,treeSpread:BANYAN.spread,leafLayers:BANYAN.leafLayers,aerialRoots,treePosition:layout.tree,rootCount:layout.roots.length,hangingRoots:10,submergedBoulders:layout.stones.length,submergedGrassClumps:grass,submergedGrassTop:Math.max(...layout.grass.map(r=>r.y+r.height)),bankFerns:ferns,decorationColliders:0};return root;}
