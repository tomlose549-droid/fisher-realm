import * as T from '../../vendor/three.module.js';
import {riverBank} from '../../maps/amazon-confluence.js';
import {bankPlantHeight} from '../../foliage-support.js';

// Light catches the top of each cluster. Keep the underside cool even in full sun.
function crownGeometry(){
  const geo=new T.DodecahedronGeometry(1),p=geo.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const h=.5+.5*p.getY(i);
    colors.push(.23+.86*h,.44+.64*h,.68+.15*h);
    p.setY(i,p.getY(i)+.12*Math.sin(p.getX(i)*7+p.getZ(i)*3));
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

// One folded, arching blade. Local +Z points out from the rosette.
export function bladeGeometry(){
  const geo=new T.BufferGeometry(),pos=[],colors=[],faces=[];
  for(let j=0;j<=4;j++){
    const t=j/4,w=[.015,.73,1,.78,.005][j];
    for(let k=-1;k<=1;k++){
      pos.push(k*w,1.7*t-1.23*t*t-.09*w*Math.abs(k),t);
      colors.push(.27+t*.83,.44+.56*t,.38+.43*t);
    }
    if(j)for(let k=0;k<2;k++){
      const n=j*3+k;faces.push(n-3,n,n+1,n-3,n+1,n-2);
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(faces);geo.computeVertexNormals();
  return geo;
}

export function growRainforest({config,forest,range,pool,beam,barkMat,standard,waterEnd}){
  const {water}=config, [bx,,bz]=config.spawn.position;
  const trunk=pool(new T.CylinderGeometry(.71,1,1,8),barkMat);
  const limb=pool(new T.CylinderGeometry(.54,1,1,6),barkMat);
  const cord=pool(new T.CylinderGeometry(.8,1,1,4,1,true),standard('#525730'),false);
  const leaf=standard('#ffffff',{vertexColors:true,flatShading:true});
  const crown=pool(crownGeometry(),leaf), shrub=pool(new T.IcosahedronGeometry(1),standard('#ffffff',{flatShading:true}));
  const blades=pool(bladeGeometry(),standard('#ffffff',{vertexColors:true,side:T.DoubleSide}),false);
  const stone=pool(new T.DodecahedronGeometry(1),standard('#ffffff',{flatShading:true}),false);
  const greens=forest?['#1c5945','#296640','#408143','#6d9836','#a1ba45']:['#1f5b39','#378038','#609933','#91b432','#c3c942'];
  const pick=(a,b)=>greens[Math.floor(range(a,b))];
  let treeCount=0,removedUnsupported=0;
  const height=(x,z)=>bankPlantHeight(x,z,water);
  const nearStation=(x,z)=>x>=water.platform.minX-.45&&x<=water.platform.maxX+.45&&z>=water.platform.minZ-.8&&z<=water.platform.maxZ+.6;
  function fan(base,size,count=9){
    for(let i=0;i<count;i++){
      const r=size*range(.62,1.23);
      blades.add(base,[r*range(.11,.21),r*range(.55,1.7),r],[0,i*2.4,range(-.2,.2),'YXZ'],pick(1,5));
    }
  }
  function vine([x,y,z],length){
    let p=[x,y,z];
    for(let i=1;i<=4;i++){
      const q=[x+.13*Math.sin(i*1.4),y-length*i/4,z+i*.06];
      beam(cord,p,q,.027);
      if(i<4)blades.add(q,[.11,.28,.45],[0,i*2,0],pick(1,4));
      p=q;
    }
  }
  function canopy([x,y,z],r,detail){
    crown.add([x,y,z],[r,r*.58,r*.89],[0,range(0,6),.1],pick(1,3));
    for(let i=0;i<detail;i++){
      const a=i*2.4,s=range(.36,.67)*r,h=range(-.22,.48);
      crown.add([x+Math.cos(a)*r*.74,y+r*h,z+Math.sin(a)*r*.73],[s,s*.69,s],[0,a,.18],h<0?pick(0,2):pick(2,5));
    }
  }
  function tree(x,z,side,h,r,close){
    if(nearStation(x,z)){removedUnsupported++;return;}
    treeCount++;
    const base=[x,height(x,z)-.19,z],elbow=[x-side*range(-1,1),h*.42,z+range(-1,1)];
    const top=[elbow[0]-side*range(-1,2),h,elbow[2]+range(-1.8,1.8)];
    beam(trunk,base,elbow,r);beam(trunk,elbow,top,r*.76);
    canopy(top,h*.36,close?5:2);
    for(let i=0;i<(close?4:2);i++){
      const a=i*2.4+z,reach=h*range(.22,.41);
      const tip=[elbow[0]+Math.sin(a)*reach,h*range(.53,.93),elbow[2]+Math.cos(a)*reach];
      beam(limb,elbow,tip,r*.49);canopy(tip,h*.21,close?3:0);
      if(close&&i===0)vine(tip,range(1.8,4.6));
    }
    if(!close)return;
    for(let i=0;i<7;i++){
      const a=i*.898+z,dx=Math.sin(a)*r,dz=Math.cos(a)*r;
      const knee=[x+dx*2.3,range(.55,1.3),z+dz*2.3],tx=x+dx*4.7,tz=z+dz*4.7;
      const toe=side*(tx-riverBank(tz,side,water))<0?-.28:height(tx,tz)-.15;
      beam(limb,[x,range(1.6,3.4),z],knee,r*.66);
      beam(limb,knee,[tx,toe,tz],r*.39);
    }
  }
  for(const side of [-1,1]){
    const bank=z=>riverBank(z,side,water);
    // Lower and upper layers overlap so the sky never shows through bare poles.
    for(let z=-156;z<Math.min(waterEnd,170);z+=range(5,8)){
      const x=bank(z)+side*range(13,16);
      crown.add([x,5,z],[8.5,7,9],[0,z,0],pick(0,2));
      crown.add([x,11,z],[8,range(4,11),8],[0,z,.1],pick(1,3));
    }
    for(let z=-106;z<Math.min(waterEnd,160);z+=range(5.3,8.7)){
      const close=Math.hypot(bank(z)-bx,z-bz)<58;
      const offset=range(.63,3)+(side<0&&z>19&&z<37?6:0);
      tree(bank(z)+side*offset,z,side,range(10,20),range(.49,1.05),close);
    }
    for(let z=-81;z<125;z+=range(1.05,2.25)){
      const x=bank(z)+side*range(.48,2);
      if(nearStation(x,z)){removedUnsupported++;continue;}
      const size=range(.65,2.3)*(side<0&&z>18&&z<39 ? .35 : 1);
      shrub.add([x+side*1.4,Math.min(.6,size),z],[size*1.4,size,size*1.5],[0,z,0],pick(0,3));
      if(Math.hypot(x-bx,z-bz)>64)continue;
      fan([x,height(x,z)-.04,z],range(.72,2.1)*(side<0&&z>21&&z<25 ? .36 : 1));
      const sx=bank(z)+side*.27;
      stone.add([sx,.09,z],[.55,range(.16,.5),.66],[0,z,.24],z%2>1?'#908253':'#58583b');
    }
  }
  // Broken understory in front of the distant forest, leaving space at the camp.
  for(const side of [-1,1])for(let z=-100;z<93;z+=range(1.3,3.25)){
    const x=riverBank(z,side,water)+side*range(4.3,7.1);
    if(side<0&&z>18&&z<39)continue;
    for(let i=0;i<3;i++){
      const h=i*2.5+range(1,2.4),r=range(1.85,3.8);
      shrub.add([x+side*i,h,z],[r,r*.84,r*1.27],[0,z,.18],pick(0,3));
      shrub.add([x-side*1.6,h-.71,z+.3],[r*.46,r*.5,r*.67],[0,h,-.3],pick(1,4));
    }
  }
  // Close the far bend with lower, overlapping silhouettes in the haze.
  for(let i=0;i<13;i++){
    const z=-104-i*3.7;
    crown.add([riverBank(z,1,water)+3,2.6,z],[7,4+2*Math.cos(i),7],[0,i,0],greens[1]);
  }
  // Palms along the channel break up the silhouette at eye level.
  for(const side of [-1,1])for(let z=-54;z<=47;z+=range(3.2,6)){
    if(side<0&&z>17&&z<39)continue;
    const x=riverBank(z,side,water)+side*range(1.6,3.1);
    const p=[x-side*1.5,range(2.3,5.3),z+.7];
    beam(limb,[x,height(x,z)-.09,z],p,.20);
    fan(p,range(1.7,2.9),15);
    for(let i=0;i<8;i++)blades.add(p,[.32,1.7,2.35],[.71,i*.785,0,'YXZ'],pick(1,4));
  }
  if(!forest){
    // A bough frames the dock, with space below it for the pole.
    const x=riverBank(20,-1,water)-1;
    const joint=[x+2,5.2,20],tip=[x+6.3,7.5,19];
    beam(trunk,[x,.1,20],joint,.87);beam(limb,joint,tip,.53);
    canopy(tip,2.27,6);canopy(joint,2.25,4);
    for(const t of [.16,.62,.77])vine(joint.map((v,i)=>v+t*(tip[i]-v)),range(1.7,3.7));
    const bloom=pool(new T.OctahedronGeometry(1),standard('#ff5522'));
    for(let i=0;i<9;i++){
      const z=range(15.2,18.5),x=riverBank(z,-1,water)-range(.51,.69),p=[x,height(x,z),z];
      fan(p,2.35);
      const end=[x+1.03,range(2.25,3.6),z];
      beam(cord,p,end,.027);
      for(let j=0;j<5;j++)bloom.add([end[0]+.06*(j%2),end[1]-.11*j,z],[.13,.24,.13],[0,0,j%2 ? .72 : -.72]);
    }
  }
  return {treeCount,removedUnsupported,fan,vine,trunk,limb,cord,details:[blades,stone,cord]};
}
