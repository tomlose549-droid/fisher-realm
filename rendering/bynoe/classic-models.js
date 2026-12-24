import * as T from '../../vendor/three.module.js';
import {classicElevation as elevation,rng,MAP} from './config.js';

const V=T.Vector3,up=new V(0,1,0);
const yaw=MAP.spawn.yaw,origin=new V(...MAP.spawn.position);
export const local=(right,forward,y)=>new V(right,y,-forward).applyAxisAngle(up,yaw).add(new V(origin.x,0,origin.z));

// A few shared faceted shapes. Vertex tint keeps undersides cool even without a shadow map.
function shape(scope,geometry,tint){
  const pos=geometry.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const v=tint(pos.getX(i),pos.getY(i),pos.getZ(i));
    colors.push(v,v,.035+v*.93);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return scope.own(geometry);
}
function foliage(scope){
  const geom=new T.DodecahedronGeometry(1);
  const p=geom.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const scale=1+.13*Math.sin(11*x+5*z+8*y);
    p.setXYZ(i,x*scale,(y+.15*x)*scale,z*scale);
  }
  geom.computeVertexNormals();
  return shape(scope,geom,(x,y,z)=>.66+.34*y+.09*z);
}
function blade(scope){
  // Cupped leaf with a raised midrib. Stem is at the local origin.
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, -.46,.26,.38, 0,.36,.38, .46,.26,.38,
    -.37,.28,.73, 0,.35,.73, .37,.28,.73, 0,.16,1
  ],3));
  geo.setIndex([0,1,2,0,2,3,1,4,2,4,5,2,2,5,3,5,6,3,4,7,5,5,7,6]);
  geo.computeVertexNormals();
  return shape(scope,geo,(x,y,z)=>.41+z*.49+y*.6);
}
function spray(scope){
  const geo=new T.BufferGeometry(),p=[],r=rng(123);
  for(let i=0;i<9;i++){
    const a=i*2.4,k=.48+r()*.51;
    const point=(rad,height,width)=>p.push(Math.sin(a)*rad+Math.cos(a)*width,height,Math.cos(a)*rad-Math.sin(a)*width);
    point(0,0,0);point(.44*k,.12,-.16);point(.44*k,.12,.16);
    point(.44*k,.12,.16);point(.44*k,.12,-.16);point(k,r()*.48-.27,0);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.computeVertexNormals();
  return shape(scope,geo,(x,y,z)=>.42+.82*Math.hypot(x,z));
}
function canvas(scope){
  const geo=new T.PlaneGeometry(.91,.47,12,4).rotateX(-Math.PI/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,.45*p.getX(i)**2+.31*p.getZ(i)**2);
  geo.computeVertexNormals();
  return shape(scope,geo,(x,y,z)=>.83+y*1.6);
}
export function models(scope,root){
  const cursor=new T.Object3D(),batches=new Map();
  const types={
    wood:shape(scope,new T.CylinderGeometry(.76,1,1,7,1,true),(x,y,z)=>.76+.13*Math.sin(x*13+z*4)+y*.13),
    stem:shape(scope,new T.CylinderGeometry(.38,1,1,4,1,true),()=>.9),
    metal:scope.own(new T.CylinderGeometry(1,1,1,8)),
    crown:foliage(scope),stone:scope.own(new T.IcosahedronGeometry(1)),
    bough:shape(scope,new T.OctahedronGeometry(),(x,y,z)=>.67+.33*y),spray:spray(scope),
    leaf:blade(scope),box:scope.own(new T.BoxGeometry()),canvas:canvas(scope)
  };
  function add(kind,position,size,color,rotation){
    cursor.position.copy(position);
    cursor.scale.set(...size);
    if(rotation.isQuaternion)cursor.quaternion.copy(rotation);
    else cursor.rotation.set(...rotation,'YXZ');
    cursor.updateMatrix();
    if(!batches.has(kind))batches.set(kind,[]);
    batches.get(kind).push([cursor.matrix.clone(),new T.Color(color)]);
  }
  function stick(a,b,r,color,kind='wood'){
    const delta=b.clone().sub(a),len=delta.length();
    if(len<.0001)return;
    const rot=new T.Quaternion().setFromUnitVectors(up,delta.normalize());
    add(kind,a.clone().lerp(b,.5),[r,len+(kind==='metal'?0:r*.58),r],color,rot);
  }
  function finish(){
    const details=[];
    for(const [kind,list] of batches){
      const g=types[kind];
      const mat=scope.own(new T.MeshStandardMaterial({
        vertexColors:!!g.attributes.color,flatShading:true,roughness:.94,
        side:['leaf','stem','wood','spray','canvas'].includes(kind)?T.DoubleSide:T.FrontSide
      }));
      const mesh=scope.own(new T.InstancedMesh(g,mat,list.length));
      mesh.name='bynoe-'+kind;
      list.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      root.add(mesh);
      if(!['wood','crown','bough'].includes(kind))details.push(mesh);
    }
    batches.clear();
    return details;
  }
  return {add,stick,finish};
}

// Grounded props beside the player. All coordinates are relative to the fishing station,
// never to the camera, so looking around or tracking a fish leaves the equipment in place.
export function station({add,stick}){
  const grey=0x445359,tube=0x293538,cloth=0x8c776c;
  const bar=(a,b,r,c=tube)=>stick(a,b,r,c,'metal');
  const box=(p,w,h,d,c,a=yaw,tilt=0)=>add('box',p,[w,h,d],c,[tilt,a,0]);
  const foot=(u,d)=>{const p=local(u,d,0);p.y=elevation(p.x,p.z)-.08;return p;};
  const chair=(u,d,y)=>local(u-.06,d,y);
  for(const s of [-1,1]){
    const edge=s*.47;
    bar(foot(edge-.06,.33),chair(edge,1.03,.96),.035);
    bar(foot(edge-.06,1.01),chair(edge,.31,.91),.034);
    bar(chair(edge,.57,1.05),chair(edge,1.04,1.05),.051,grey);
    bar(chair(edge,.98,.82),chair(edge,.98,1.04),.03);
    bar(chair(edge,.36,.84),chair(edge,.59,1.04),.03);
    box(chair(edge,.83,1.072),.105,.038,.42,0x263238);
    box(chair(edge,.96,.95),.094,.093,.091,grey);
  }
  const seat=chair(0,.87,.94);
  add('canvas',seat,[1,1,1],cloth,[0,yaw,0]);
  for(const d of [.635,1.105]){
    const seam=x=>chair(x,d,.957+.45*x*x);
    for(let i=-6;i<6;i++)bar(seam(i*.076),seam((i+1)*.076),.016,0x635241);
  }
  const angle=yaw-1.1;
  const base=local(1.13,1.54,0),scale=.69;
  base.y=elevation(base.x,base.z)-.04;
  const pt=(x,y,z)=>new V(x,y,z).multiplyScalar(scale).applyAxisAngle(up,angle).add(base);
  const part=(x,y,z,w,h,d,c)=>box(pt(x,y,z),w*scale,h*scale,d*scale,c,angle);
  // Charcoal shell, raised lid, three tiered trays and individual coloured lures.
  part(0,.117,0,1.03,.29,.57,grey);
  part(0,.271,0,1,.028,.55,0x273336);
  box(pt(0,.43,-.34),1.04*scale,.38*scale,.045*scale,0x69777a,angle,-.34);
  for(const x of [-.5,.5])part(x,.36,-.28,.038,.21,.105,0x89928e);
  for(const x of [-.32,.32])part(x,.225,.298,.11,.083,.03,0x191e21);
  const r=rng(81),colors=[0xf2c633,0xe26437,0xa5c85c,0xf3e1ac,0x66abb1,0xee8a64];
  for(let j=0;j<3;j++){
    const h=.285+j*.064,z=.18-j*.195;
    part(0,h,z,.974,.038,.18,0x555d58);
    for(const dz of [-.09,.09])part(0,h+.037,z+dz,.984,.066,.014,0xa29780);
    for(let k=0;k<=5;k++){
      const x=-.48+.192*k;
      part(x,h+.037,z,.012,.065,.18,0xb5aa91);
      if(k===5)break;
      const a=angle+r()*.8-.4;
      add('stone',pt(x+.095,h+.049,z),[.073*scale,.026*scale,.025*scale],colors[(k*2+j)%6],[0,a,0]);
      part(x+.045,h+.069,z,.014,.008,.018,0x202121);
      part(x+.155,h+.05,z,.038,.012,.02,0xd1ccb4);
    }
  }
  return {chairs:[{position:seat.toArray(),horizontalDistance:Math.hypot(.06,.87)}],tackleBox:base.toArray()};
}
