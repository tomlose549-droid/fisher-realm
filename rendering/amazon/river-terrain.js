import * as T from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {surface,limb} from '../lake-woodland.js';
import {crossSections,elevation,riverBank,rng} from './config.js';

export function riverTerrain(scope,ground,map){
 const positions=[],uv=[],colors=[],indices=[];
 crossSections(map,true,(x,y,z,i,j,n)=>{
   const k=positions.length/3;
   positions.push(x,y,z);uv.push(x*.47+.026*Math.sin(z),z*.47+.03*Math.cos(x*1.7));
   const algae=T.MathUtils.smoothstep(y+.16*Math.sin(x*2+Math.sin(z*3)),.04,.8);
   const c=new T.Color(1.47,1.34,1.03).lerp(new T.Color(.58,1.08,.49),algae);
   colors.push(...c.multiplyScalar(.93+.17*Math.cos(x*2.6-z*1.5)).toArray());
   if(i&&j)indices.push(k-n-1,k-1,k,k-n-1,k,k-n);
 });
 const g=scope.own(new T.BufferGeometry());
 for(const [key,a,size] of [['position',positions,3],['uv',uv,2],['color',colors,3]])
   g.setAttribute(key,new T.Float32BufferAttribute(a,size));
 g.setAttribute('uv1',g.attributes.uv.clone());g.setIndex(indices);g.computeVertexNormals();
 ground.map.colorSpace=T.SRGBColorSpace;
 const mat=scope.own(ground.clone());mat.vertexColors=true;
 const mesh=new T.Mesh(g,mat);mesh.name='shore-and-lakebed';mesh.receiveShadow=true;return mesh;
}

export async function riverProps({scope,assets,profile},map,epiphytes){
 const root=new T.Group(),random=rng(7812),[sx,,sz]=map.spawn.position,high=profile.shadow===2048;
 const bark=await assets.texture('map-assets/summer-pond/bark.ktx2');
 const material=values=>scope.own(new T.MeshStandardMaterial(values));
 const iron=material({color:'#544f44',roughness:.37,metalness:.82});
 const canvas=material({color:'#86794d',roughness:.91,side:T.DoubleSide});
 const enamel=material({color:'#434b34',roughness:.52,metalness:.23});
 const grain=map.decorations?bark:await assets.texture('map-assets/amazon-confluence/timber.ktx2');
 if(!map.decorations){
   grain.wrapS=grain.wrapT=T.MirroredRepeatWrapping;grain.anisotropy=4;grain.colorSpace=T.SRGBColorSpace;
 }
 const timber=material({map:grain,bumpMap:grain,bumpScale:.012,roughness:.78,color:'#dfd6c9'});
 const batches=new Map(),wood=surface(),cuts=surface();
 const plantRandom=rng(23039);
 function sprout({x,y,z},angle,size){
   epiphytes.push({x,y,z,height:size,rotation:angle,spread:.74+.45*plantRandom(),tint:plantRandom()});
 }
 function add(mat,geo){
   if(!batches.has(mat))batches.set(mat,[]);
   batches.get(mat).push(geo.index?geo.toNonIndexed():geo);
 }
 function beam(a,b,r,mat=iron,r2=r){
   const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p);
   const g=new T.CylinderGeometry(r2,r,d.length(),high?14:9);
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));
   add(mat,g.translate(...p.lerp(q,.5).toArray()));
 }
 function box(mat,x,y,z,w,h,d){
   const bevel=Math.min(.012,h*.18,d*.15,w*.12);
   const shape=new T.Shape();
   shape.moveTo(bevel,bevel);shape.lineTo(w-bevel,bevel);shape.lineTo(w-bevel,h-bevel);
   shape.lineTo(bevel,h-bevel);shape.closePath();
   const g=new T.ExtrudeGeometry(shape,{depth:d-bevel*2,bevelSize:bevel,bevelThickness:bevel,bevelSegments:high?2:1});
   g.translate(-w/2,-h/2,-d/2+bevel);
   if(mat===timber){
     const {position:p,uv}=g.attributes,off=random()*9;
     for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)*.49+off,p.getZ(i)*.65+p.getY(i)*.71+off);
   }
   add(mat,g.translate(x,y,z));
 }
 // Irregular, tapered, weathered wood, with sawn or broken ends.
 function log(points,r,endRadius,leaves=false){
   const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
   // Keep every plant socket on the same centreline sample in both tiers.
   // Medium still reduces the ring subdivision and the sprays at each socket.
   const path=curve.getPoints(high||leaves?17:10);
   const radii=path.map((v,i)=>{
     const t=i/(path.length-1);
     v.y+=Math.sin(Math.PI*t)*r*(.15+.21*Math.sin(8*t));
     return T.MathUtils.lerp(r,endRadius,t)*(1+.046*Math.sin(i*1.18));
   });
   limb(wood,path,radii,high?16:10);
   for(const [i,j] of [[0,1],[path.length-1,path.length-2]]){
     const dir=path[i].clone().sub(path[j]).normalize();
     limb(cuts,[path[i],path[i].clone().addScaledVector(dir,r*.09)],[radii[i],.0001],14);
   }
   if(!leaves)return;
   for(let i=1;i<path.length-1;i++){
     const a=i*2.399,origin=path[i].clone();origin.y+=radii[i]*.73;
     sprout(origin,a,r*.84);
     if(i%5===1){
       const side=Math.sin(a);
       const fork=origin.clone().add(new T.Vector3(side*r,r,-r));
       limb(wood,[path[i],fork,fork.clone().add(new T.Vector3(side*r,r*.4,-r*.74))],[r*.35,r*.2,.012],7);
       sprout(fork,a,r*1.16);
     }
   }
 }
 const d=map.decorations;
 if(!d){
   const p=map.water.platform,cx=(p.minX+p.maxX)/2,w=p.maxX-p.minX,step=(p.maxZ-p.minZ)/29;
   for(let i=0;i<29;i++){
     const z=p.minZ+(i+.5)*step,joint=cx+((i%3)-1)*2.4;
     for(const [left,right] of [[p.minX,joint],[joint,p.maxX]])
       box(timber,(left+right)/2,.38+random()*.004,z,right-left-.007,.16,step-.009);
     for(const x of [p.minX+.17,joint-.064,joint+.064,p.maxX-.17])
       beam([x,.456,z],[x,.466,z],.012);
   }
   for(const x of [p.minX+.2,p.maxX-.2])for(const z of [p.minZ+.3,p.maxZ-.3]){
     beam([x,-1.8,z],[x,1.08,z],.125,timber,.092);
     beam([x,.93,z],[x,.99,z],.103);
   }
   beam([p.minX,1.02,p.minZ+.3],[p.maxX,1.02,p.minZ+.3],.055,timber);
   box(timber,sx-2.3,.82,29.9,1.8,.12,.7);
   for(const x of [-3,-1.6])box(timber,sx+x,.64,29.9,.08,.36,.46);
   for(let i=0;i<8;i++){
     const z=-35+i*12,side=i%2?1:-1,x=riverBank(z,side,map.water)+side*.1;
     log([[x,-.05,z],[x-side*3,-.1,z-5]],.16,.095);
   }
 }else{
   const [a,b]=d.fallenTree;
   const bridge=[[-17,-.42,-3],a,[-7,6.35,-7],b,[10,-1.6,-15]];
   log(bridge,.95,.24,true);
   const axis=new T.CatmullRomCurve3(bridge.map(p=>new T.Vector3(...p)));
   for(let i=0;i<27;i++){
     const start=axis.getPoint(.26+random()*.47),length=1+random()*3.6;
     const nodes=Array.from({length:10},(_,j)=>start.clone().add(new T.Vector3(.091*Math.sin(j+i),-j*length/9,.14*Math.cos(j*.8))));
     limb(wood,nodes,nodes.map((_,j)=>.036-.002*j),5);
     for(let j=1;j<9;j+=2)sprout(nodes[j],i+j,.29);
     sprout(start.clone().add(new T.Vector3(0,.32,0)),i,1.14);
   }
   log([[-7,6.35,-7],[-4,8.2,-8],[2,9.3,-9]],.33,.07,true);
   for(const [points,r] of [[d.submergedLog,.29],[d.floatingLog,.43],[[[sx+6,-.04,19],[sx+12,.31,22]],.38],[[[sx+9,-.06,20.5],[sx+13,.27,15]],.21]])
     log(points,r,r*.63,points!==d.submergedLog);
   for(const {from,to,radius:r} of d.backwaterLogs)log([from,to],r,r*.68,true);
   // Canvas chair, clipped tackle case, net and a lantern on a bank post.
   const cx=sx-2.35,y=elevation(cx,sz-3.6,map)+.47;
   for(const x of [cx-.5,cx+.5]){
     beam([x,-.1,25],[x,y,23.8],.025);beam([x,-.1,23.8],[x,y,25],.025);
     beam([x,y-.05,25],[x,y+.61,25.12],.023);
   }
   box(canvas,cx,y,24.4,1.04,.045,1.2);
   for(const sign of [-1,1]){
     beam([cx+sign*.51,y,23.77],[cx+sign*.51,y,25.03],.025);
     beam([cx+sign*.51,y+.59,25.09],[cx+sign*.51,y+.59,25.15],.029);
   }
   box(canvas,cx,y+.36,25.07,1.04,.52,.047);
   const pole=sx-3.2;
   beam([pole,.1,24],[pole,2.58,24],.052,timber);
   beam([pole,2.5,24],[pole+.67,2.5,24],.028);
   const light=material({color:'#ffbd70',emissive:'#ff9d32',emissiveIntensity:2.2});
   const lx=pole+.56;
   beam([lx,2.06,24],[lx,2.4,24],.098,light);
   for(const level of [2.06,2.4])beam([lx,level,24],[lx,level+.048,24],.132,iron);
   beam([lx,2.42,24],[lx,2.5,24],.012);
   for(const side of [-1,1])beam([lx+side*.102,2.08,24],[lx+side*.102,2.4,24],.009);
   const nx=sx-3.53;
   beam([nx,.04,26.5],[nx,1.14,26.5],.019);
   add(iron,new T.TorusGeometry(.44,.015,6,40).translate(nx,1.57,26.5));
   for(let i=-7;i<=7;i++){
     const x=i*.058,h=Math.sqrt(.44**2-x*x);
     beam([nx+x,1.57-h,26.5],[nx+x,1.57+h,26.5],.002);
     beam([nx-h,1.57+x,26.5],[nx+h,1.57+x,26.5],.002);
   }
 }
 const x=sx-(d?2.58:1.25),z=d?26.56:30.7,y=d?elevation(x,z,map):.46;
 box(enamel,x,y+.25,z,.95,.5,.62);box(canvas,x,y+.54,z,.985,.11,.66);
 box(iron,x,y+.47,z,.965,.023,.635);
 for(const side of [-1,1]){
   box(iron,x+side*.474,y+.26,z,.03,.21,.22);
   for(const k of [-1,1])box(iron,x+side*.441,y+.046,z+k*.28,.082,.084,.078);
   for(let i=-2;i<=2;i++)box(enamel,x+i*.146,y+.235,z+side*.31,.046,.32,.016);
 }
 for(const side of [-1,1])box(iron,x+side*.29,y+.47,z,.055,.18,.691);
 for(const side of [-1,1])beam([x+side*.16,y+.59,z],[x+side*.16,y+.67,z],.018);
 beam([x-.16,y+.67,z],[x+.16,y+.67,z],.022);
 for(const [mat,parts] of batches){
   const mesh=new T.Mesh(scope.own(mergeGeometries(parts)),mat);
   mesh.castShadow=mesh.receiveShadow=true;mesh.name='river-furniture';
   if(mat===timber){mesh.userData.wet=true;mesh.layers.enable(1);}
   root.add(mesh);parts.forEach(g=>g.dispose());
 }
 for(const [src,values,name] of [[wood,{map:bark,bumpMap:bark,bumpScale:.084,color:'#99816a'},'driftwood'],
   [cuts,{map:bark,color:'#eacc95'},'heartwood']]){
   const mesh=new T.Mesh(src.geometry(scope),material({...values,roughness:.89,vertexColors:true,side:T.DoubleSide}));
   mesh.name=name;mesh.userData.wet=true;
   mesh.receiveShadow=mesh.castShadow=true;mesh.layers.enable(1);root.add(mesh);
 }
 return root;
}
