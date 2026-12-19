import * as THREE from '../vendor/three.module.js';

// A single spray per branch tip. Folded leaves meet at their stem.
function spray(){
  const vertices=[],colors=[];
  for(let i=0;i<8;i++){
    const a=i*2.4,l=.66+.32*Math.sin(i*4.1)**2;
    const point=(d,y,w,shade)=>{
      vertices.push(d*Math.sin(a)+w*Math.cos(a),y,d*Math.cos(a)-w*Math.sin(a));
      colors.push(shade,shade,.05+.88*shade);
    };
    const left=()=>point(.42*l,.15,-.15,.87),right=()=>point(.42*l,.15,.15,.94);
    point(0,0,0,.48);left();right();
    right();left();point(l,.29*Math.sin(a*3.8),0,1.2);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

function crown(){
  const g=new THREE.DodecahedronGeometry(1),p=g.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.14*Math.sin(x*9+y*5+z*4);
    p.setXYZ(i,x*k,(y+.13*z)*k,z*k);
    const v=.72+.42*y-.12*x;
    colors.push(v,v,.22+.75*v);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

export function classicGrove({pool,mat,range,height,origin}){
  const wood=pool(new THREE.CylinderGeometry(.59,1,1,6,1,true),mat('#ffffff',{flatShading:true}));
  const leaves=pool(spray(),mat('#ffffff',{side:THREE.DoubleSide,vertexColors:true,flatShading:true}),false);
  const canopy=pool(crown(),mat('#ffffff',{vertexColors:true,flatShading:true}));
  const understory=pool(new THREE.OctahedronGeometry(1),mat('#ffffff',{flatShading:true}));
  const green=[0x316837,0x508a32,0x61982e,0x86b937,0x9ec739];
  const shade=[0x174933,0x285f33,0x3a752c,0x649330];
  const up=new THREE.Vector3(0,1,0),turn=Math.PI*2;
  const offset=(p,a,r,h)=>new THREE.Vector3(p.x+r*Math.cos(a),p.y+h,p.z+r*Math.sin(a));
  function branch(a,b,r){
    const delta=b.clone().sub(a);
    wood.add(a.clone().lerp(b,.5).toArray(),[r,delta.length()+r*.7,r],
      new THREE.Quaternion().setFromUnitVectors(up,delta.normalize()),0x674932);
  }
  function bunch(p,r,near,palette){
    const tilt=range(0,turn);
    const tint=palette[Math.floor(range(0,palette.length))];
    canopy.add(p.toArray(),[r*1.2,r*.87,r],[range(-.3,.3),tilt,.1],tint);
    for(let j=0;j<(near?6:3);j++){
      const a=tilt+j*2.4,w=r*range(.36,.61),bud=offset(p,a,r*.92,range(-.46,.53)*r);
      understory.add(bud.toArray(),[w*1.3,w,w],[a,a,.26],palette[j%palette.length]);
      if(near)leaves.add(offset(bud,a,w*.47,-.22*w).toArray(),[w,w,w],[range(-.65,.86),a,.13],green[(j+2)%5]);
    }
  }
  let count=0;
  function tree(x,z,h,frame=false){
    count++;
    const near=Math.hypot(x-origin.x,z-origin.z)<26;
    const base=new THREE.Vector3(x,height(x,z)-.21,z),a=range(0,turn);
    const fork=offset(base,a,h*.052,h*.37),top=offset(fork,a+.9,h*.084,h*.51);
    branch(base,fork,h*.041);branch(fork,top,h*.028);
    bunch(top,h*.267,near,green);
    for(let i=0;i<(near?6:4);i++){
      const dir=a+i*2.4,start=fork.clone().lerp(top,range(.01,.48));
      const joint=offset(start,dir,h*.14,h*range(.05,.14));
      const end=offset(joint,dir+.37,h*range(.07,.16),h*range(.08,.19));
      if(frame&&Math.abs(end.x)<5.8)end.y+=2.35;
      branch(start,joint,h*.021);branch(joint,end,h*.012);
      bunch(end,h*range(.157,.225)*(frame?.71:1),near,i%3===0?shade:green);
    }
    if(!frame)return fork;
    // Low outer limbs frame the sky, leaving the 23 m casting corridor open.
    const side=Math.sign(x);
    for(let i=0;i<3;i++){
      const start=base.clone().lerp(fork,.64+i*.12);
      const joint=new THREE.Vector3(side*(5.93+i*.42),3.75+i*.94,25.3-i*.98);
      const tip=new THREE.Vector3(side*(4.35+i*.63),4.88+i*1.45,24-i*1.55);
      branch(start,joint,.135);branch(joint,tip,.09);
      for(let j=0;j<7;j++){
        const node=joint.clone().lerp(tip,j/6),dir=j*2.4;
        const twig=offset(node,dir,range(.64,1.2),range(.15,.74));
        branch(node,twig,.039);
        bunch(twig,range(.39,.73),true,green);
        // A finer, irregular fringe against the sky.
        const end=offset(twig,dir,.72,-.58);
        branch(twig,end,.018);
        for(let k=1;k<=4;k++){
          const p=twig.clone().lerp(end,k/4);
          leaves.add(p.toArray(),[.39,.61,.42],[k*.44,dir+k,.45],green[(k+j)%5]);
        }
      }
    }
  }
  return {tree,branch,bunch,green,shade,wood,canopy,leaves,understory,get count(){return count;}};
}

export function plantGrove({pool,mat,range,coast,height,origin}){
  const grove=classicGrove({pool,mat,range,height,origin});
  const {tree,bunch,leaves,understory,green,shade}=grove,turn=Math.PI*2;
  // Leave all three existing chair clearings open.
  for(let i=0;i<88;i++){
    const p=coast(2.18+(i+range(-.34,.34))*5.06/88,range(1.09,1.31));
    tree(p.x,p.z,range(6.2,12.7));
  }
  for(let i=0;i<41;i++){
    const p=coast(i*turn/41,range(1.4,1.76));
    tree(p.x,p.z,range(9,17));
  }
  for(const side of [-1,1]){
    tree(side*7,28.4,9.8,true);tree(side*14,31,11);tree(side*8,40,9);tree(side*16,24,10);
  }
  for(let i=0;i<325;i++){
    const p=coast(i*turn/325,range(1.038,1.14));
    if(p.z>23&&Math.abs(p.x)<15)continue;
    const w=range(.42,1.58);
    p.y=height(p.x,p.z)+w*.43;
    bunch(p,w,Math.hypot(p.x-origin.x,p.z-origin.z)<22,shade);
  }
  // Lower bands of distant woodland hide the open ground between trunks.
  for(let i=0;i<184;i++){
    const p=coast(i*turn/184,range(1.31,1.57));
    const r=p.z<30?range(2.2,4.9):range(1.5,2.9);
    p.y=height(p.x,p.z)+r*.46;
    understory.add(p.toArray(),[r*1.36,r,r],[0,i*2.4,range(-.2,.2)],shade[i%3]);
  }
  for(let i=0;i<75;i++){
    const x=range(-27,27),z=range(34.8,39.2);
    const p=new THREE.Vector3(x,height(x,z),z);
    p.y+=.35;
    bunch(p,range(.62,1.28),true,green);
  }
  return {count:grove.count,leaves,understory};
}
