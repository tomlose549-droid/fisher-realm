import * as THREE from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {MAP,riverBank,amazonWaterMaxZ,elevation,rng} from './config.js';

// Display-only meshes: the original water configuration is never mutated.
export function riverTerrain(scope,ground){
 const positions=[],uv=[],colors=[],indices=[],strips=[-12,-6,-2,-.5,0,.25,.7,1.5,4,10,25,60],N=220;
 for(const side of [-1,1]){const base=positions.length/3;for(let j=0;j<=N;j++){const z=MAP.water.minZ+(amazonWaterMaxZ(MAP.water)-MAP.water.minZ)*j/N;for(let i=0;i<strips.length;i++){const d=strips[i],x=riverBank(z,side,MAP.water)+side*d,y=elevation(x,z);positions.push(x,y,z);uv.push(x/3,z/3);const c=new THREE.Color(d<.5?'#5d5034':d<2?'#80643d':'#53623a');colors.push(c.r,c.g,c.b);if(j&&i){const n=base+j*strips.length+i;indices.push(n,n-1,n-strips.length,n-1,n-strips.length-1,n-strips.length);}}}}
 // Deep center bed spans the channel and widening; no second overlapping water plane.
 const bedBase=positions.length/3;for(let j=0;j<=N;j++){const z=MAP.water.minZ+(amazonWaterMaxZ(MAP.water)-MAP.water.minZ)*j/N;for(const side of [-1,1]){const x=riverBank(z,side,MAP.water);positions.push(x,-5.3,z);uv.push(x/3,z/3);colors.push(.25,.21,.13);}if(j){const n=bedBase+j*2;indices.push(n,n+1,n-2,n+1,n-1,n-2);}}
 for(const [end,dir]of [[MAP.water.minZ,-1],[amazonWaterMaxZ(MAP.water),1]]){const start=positions.length/3,depths=[0,.4,2,8,30,80],left=riverBank(end,-1,MAP.water)-60,right=riverBank(end,1,MAP.water)+60;
 for(let j=0;j<depths.length;j++)for(let i=0;i<=32;i++){const x=left+(right-left)*i/32,z=end+dir*depths[j];positions.push(x,elevation(x,z),z);uv.push(x/3,z/3);colors.push(.21,.26,.13);if(j&&i){const n=start+j*33+i;indices.push(n,n-1,n-33,n-1,n-34,n-33);}}}
 const g=scope.own(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.getAttribute('uv').clone());g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();const mat=scope.own(ground.clone());mat.vertexColors=true;mat.side=THREE.DoubleSide;const mesh=new THREE.Mesh(g,mat);mesh.name='shore-and-lakebed';mesh.receiveShadow=true;mesh.layers.enable(1);return mesh;
}

export async function riverProps({scope,assets,manifest}){
 const root=new THREE.Group(),batches=new Map(),random=rng(7812),station=MAP.spawn.position;
 const source=await assets.model(manifest,'island_tree_01',0);let bark;source.scene.traverse(o=>{if(o.isMesh&&o.material.map&&!o.material.alphaTest&&!bark)bark=o.material;});if(!bark)source.scene.traverse(o=>{if(o.isMesh&&!bark)bark=o.material;});
 bark=scope.own(bark.clone());bark.color.set('#9a987c');bark.roughness=.94;bark.side=THREE.DoubleSide;
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;const ctx=canvas.getContext('2d');ctx.fillStyle='#786346';ctx.fillRect(0,0,256,512);for(let i=0;i<1600;i++){const x=random()*256,y=random()*512;ctx.strokeStyle=i%2?'rgba(34,24,10,.25)':'rgba(220,194,137,.18)';ctx.lineWidth=.5+random()*1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+3,y+8,x-2,y+20,x+1,y+40+random()*80);ctx.stroke();}const woodMap=scope.own(new THREE.CanvasTexture(canvas));woodMap.colorSpace=THREE.SRGBColorSpace;woodMap.wrapS=woodMap.wrapT=THREE.RepeatWrapping;woodMap.repeat.set(3,1);
 const wood=scope.own(new THREE.MeshStandardMaterial({color:'#b7a782',map:woodMap,roughness:.92})),metal=scope.own(new THREE.MeshStandardMaterial({color:'#333b33',roughness:.65,metalness:.4})),fabric=scope.own(new THREE.MeshStandardMaterial({color:'#53583a',roughness:1}));
 const add=(geo,mat,name,under=false)=>{if(!batches.has(mat))batches.set(mat,[]);batches.get(mat).push({geo,name,under});};
 const beam=(a,b,r0,r1,mat=bark)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),g=new THREE.CylinderGeometry(r1,r0,d.length(),8,2);g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()),new THREE.Vector3(1,1,1)));add(g,mat,'wood');};
 const curve=(pts,r,mat=bark)=>add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),16,r,6,false),mat,'roots');
 const box=(p,s,mat)=>add(new THREE.BoxGeometry(...s).translate(...p),mat,'platform');
 const p=MAP.water.platform,cx=(p.minX+p.maxX)/2,cz=(p.minZ+p.maxZ)/2;
 for(let z=p.minZ;z<p.maxZ;z+=.35)box([cx,.38,z],[p.maxX-p.minX,.16,.325],wood);
 for(const x of [p.minX+.2,p.maxX-.2])for(const z of [p.minZ+.3,p.maxZ-.3]){beam([x,-1,z],[x,1.02,z],.10,.09,wood);}
 beam([p.minX,1.02,p.minZ+.3],[p.maxX,1.02,p.minZ+.3],.055,.055,wood);
 box([station[0]-2.3,.82,29.9],[1.8,.12,.7],wood);for(const x of [-3,-1.6])box([station[0]+x,.45,29.9],[.08,.8,.08],wood);
 box([station[0]-1.2,.69,30.7],[.85,.5,.65],metal);box([station[0]-1.2,.98,30.7],[.9,.13,.7],fabric);
 // Buttress roots attach to trunks and to the sampled bank, never suspended above water.
 const heroes=[[-1,11],[-1,37],[1,3],[1,27]];
 for(const [side,z]of heroes){const x=riverBank(z,side,MAP.water)+side*1.5,y=elevation(x,z);beam([x,y,z],[x+side*.8,15,z-1],.8,.4);beam([x+side*.8,14,z-1],[x-side*6,16,z-4],.35,.10);for(let i=0;i<7;i++){const a=i*6.283/7,ex=x+Math.cos(a)*(2.5+random()*2),ez=z+Math.sin(a)*3.5,ey=elevation(ex,ez);curve([[x,y+3,z],[x+Math.cos(a),y+.9,z+Math.sin(a)],[ex,Math.max(ey,-.15),ez]],.13+random()*.12);}
 for(let i=0;i<4;i++){const bx=x-side*(1+i*1.1),bz=z-3-i*.3;curve([[bx,15,bz],[bx+.3,9,bz+.3],[bx-.4,3+random()*2,bz]],.025);}}
 for(let i=0;i<8;i++){const z=-35+i*12,side=i%2?1:-1,x=riverBank(z,side,MAP.water)+side*.1;beam([x,-.05,z],[x-side*3,-.1,z-5],.16,.12);}
 for(const [mat,parts]of batches){const g=scope.own(mergeGeometries(parts.map(p=>p.geo)));parts.forEach(p=>p.geo.dispose());const m=new THREE.Mesh(g,mat);m.name='river-props';m.castShadow=m.receiveShadow=true;m.layers.enable(1);root.add(m);}
 const padGeo=scope.own(new THREE.CircleGeometry(1,10)),padMat=scope.own(new THREE.MeshStandardMaterial({color:'#788b36',roughness:.65,side:THREE.DoubleSide})),pads=scope.own(new THREE.InstancedMesh(padGeo,padMat,220)),dummy=new THREE.Object3D();
 for(let i=0;i<220;i++){const z=-90+random()*130,side=i%2?1:-1,x=riverBank(z,side,MAP.water)-side*(.1+random()*1.6),s=.13+random()*.15;dummy.position.set(x,.025,z);dummy.rotation.set(-Math.PI/2,0,random()*6.28);dummy.scale.set(s,s*.78,1);dummy.updateMatrix();pads.setMatrixAt(i,dummy.matrix);}pads.name='surface-floating-leaves';pads.computeBoundingSphere();root.add(pads);
 return root;
}
