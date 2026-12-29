import * as T from '../vendor/three.module.js';

// Centimetres in model space. The collection builder centres, fits and bakes
// all parts once per template, including the furthest coral and crystal tips.
const tau=Math.PI*2,signs=[-1,1];
const gilt=0xdca052,light=0xffdf95,midnight=0x173048,bronze=0x8e5932;
const jade=0x408b83,patina=0x275962,ivory=0xf5deb9,blue=0x1477aa;


function lathe(p,x,y,z,profile,color,segments=24){
  const geo=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),segments);
  return p.add(geo,x,y,z,color);
}
function plinth(p,y,r){
  p.drum(0,y+1.5,0,r*.97,r,3,midnight,16);
  p.drum(0,y+3.4,0,r*.94,r*.98,1,gilt,16);
  p.drum(0,y+5,0,r*.79,r*.9,2.4,patina,16);
  p.drum(0,y+6.5,0,r*.83,r*.83,1,light,16);
}
function pearl(p,x,y,z,r){
  p.add(new T.SphereGeometry(r,32,20),x,y,z,0xe1f7ff);
}

function sentinel(p){
  const {oval,drum,ring,bar,curve,relief}=p;
  plinth(p,0,16);
  // A cast bronze guardian, with a pleated mantle falling around the feet.
  const robe=[[14,7],[13,10],[9,23],[7,34],[6,40],[8,46],[9,50],[4,53],[0,53]];
  lathe(p,0,0,0,robe,jade,28).scale.z=.72;
  for(let i=0;i<18;i++){
    const a=tau*i/18;
    const pleat=robe.slice(0,6).map(([r,y])=>[r*Math.cos(a+.011*y),y,.72*r*Math.sin(a+.011*y)]);
    curve(pleat,i%3===0?.68:.45,i%3===0?gilt:0x65a999);
  }
  for(const y of [38,40])drum(0,y,0,6.8,7.2,1.2,gilt).scale.z=.79;
  for(const s of signs){
    const shoulder=[s*8,50,0],elbow=[s*14,39,1],hand=s<0?[-19,45,5]:[19,52,3];
    oval(...shoulder,4,3.5,4,patina);
    bar(shoulder,elbow,3.2,jade,2.4);
    bar(elbow,hand,2.45,jade,1.64);
    oval(...hand,2.2,2.6,2,jade);
    ring(s*8,50,3.6,2.6,.54,gilt);
    curve([[s*8,52,0],[s*11,36,-5],[s*15,23,-7],[s*13,9,-4]],2.8,patina);
    curve([[s*8,52,2],[s*11,36,-2.6],[s*15,23,-4.6],[s*13,9,-1.6]],.56,gilt);
    curve([[s*9,51,3],[s*6,48,5],[0,45,6.2]],1,gilt);
  }
  oval(0,45,7,1.8,2.6,1,0x71e8de);
  drum(0,54,0,3,3.6,6,jade);
  oval(0,61,-2,7,9,6,patina);
  oval(0,60,1,5.6,7.6,5.8,0x76b1a1);
  for(const s of signs){
    oval(s*2.3,61,6.15,1.36,.4,.4,midnight).rotation.z=s*.15;
    curve([[s*4.3,63,5],[s*2.5,63,6.1],[s*.6,62.4,6.5]],.4,patina);
    ring(s*5.9,58,2,1.6,.46,gilt);
    for(let i=0;i<3;i++)curve([[s*4,66,3-i*2],[s*(6+i),60,2-i*2],[s*(6+i),55,-i],[s*(8+i),51,-1-i]],.97,patina);
  }
  oval(0,59.8,6.7,.8,1.8,.81,jade);
  oval(0,57.6,6.2,1.45,.35,.33,patina);
  ring(0,61,-5,14,.95,gilt);ring(0,61,-5,12,.47,light);
  for(let i=-5;i<=5;i++){
    const a=i*.26,x=Math.sin(a),y=Math.cos(a);
    bar([14*x,61+14*y,-5],[x*(i%2?17:19),61+y*(i%2?17:19),-5],1,light,.09);
  }
  drum(0,65,0,6.4,6,2,gilt);
  for(let i=-2;i<=2;i++){
    const x=i*2.55;
    relief([[x-1.6,65],[x,73-Math.abs(i)*2],[x+1.6,65]],4.5-.48*i*i,1,light);
  }
  oval(0,65,5.9,1.4,1.9,.9,blue);
  // Pearl in one hand, three-tined bronze spear in the other.
  pearl(p,-19,50,5,4.3);
  drum(19,35,3,.85,1.04,68,gilt);
  for(const s of signs)curve([[19,64,3],[19+s*4.5,67,3],[19+s*5,73,3]],.86,gilt);
  for(const s of [-1,0,1]){
    const x=19+s*5,y=s?72:75;
    bar([x,y-4,3],[x,y,3],.94,gilt);
    bar([x,y,3],[x,y+6,3],1.6,light,.04);
  }
}

function palace(p){
  const {box,drum,bar,ring,relief,oval}=p;
  function dome(x,y,z,r){
    drum(x,y,z,r,r*1.05,2,gilt);
    lathe(p,x,y,z,[[r,0],[r*1.06,r*.31],[r*.94,r*.64],[r*.63,r*.89],[r*.21,r*1.12],[0,r*1.4]],blue);
    const ribs=r>10?12:r>5?8:0;
    for(let i=0;i<ribs;i++){
      const a=tau*i/ribs;
      p.curve([[1,0],[1.06,.31],[.94,.64],[.63,.89],[.21,1.12],[0,1.4]].map(([k,h])=>
        [x+Math.cos(a)*r*k,y+h*r,z+Math.sin(a)*r*k]),r*.027,0x65cdce);
    }
    bar([x,y+r*1.18,z],[x,y+r*1.63,z],.64,gilt,.12);
    oval(x,y+r*1.42,z,1,1,1,light);
  }
  for(let i=0;i<3;i++)box(0,1+i*2,0,96-i*4,2,42-i*2,i===1?bronze:ivory);
  box(0,16,-5,82,21,21,0xd5b086);
  for(const s of signs){
    for(const x of [19,30]){
      box(s*x,13,7,9,14,2,midnight);
      p.disc(s*x,20,7,4.6,2,midnight);
      ring(s*x,20,8,4.6,.88,gilt,Math.PI);
      for(const side of signs){
        const column=s*x+side*4.6;
        drum(column,13,8,.76,1,14,ivory,8);
        for(const y of [7,19])drum(column,y,8,1.26,1.26,1.5,gilt,8);
      }
      for(let i=0;i<5;i++)drum(s*x-4+i*2,8,10,.29,.4,4,ivory,6);
      box(s*x,10,10,10,.68,.86,gilt);
    }
    const x=s*40;
    drum(x,20,1,4.6,6,29,ivory,8);
    for(const y of [10,28,34,43])drum(x,y,1,6,5,1.7,gilt,8);
    drum(x,39,1,4,4,9,midnight,8);
    for(let i=0;i<8;i++){
      const a=tau*i/8;
      drum(x+4*Math.cos(a),39,1+4*Math.sin(a),.5,.6,8,ivory,6);
    }
    dome(x,44,1,4.5);dome(s*24,28,-5,8);
  }
  for(const y of [25,27])box(0,y,-2,82,1.6,26,y===25?jade:gilt);
  box(0,24,0,28,36,31,ivory);
  drum(0,44,0,14,15,5,patina,16);dome(0,47,0,14);
  for(const s of signs){
    drum(s*13,24,16,1.1,1.5,36,ivory,12);
    for(const y of [8,37,42])drum(s*13,y,16,1.7,1.7,1,gilt);
    dome(s*13,43,16,2.1);
  }
  for(const [w,h,z,c] of [[11,38,15.5,blue],[9.6,36,16,gilt],[8.8,35,16.5,midnight]]){
    relief([[-w,6],[-w,h-12],[-w*.76,h-6],[0,h],[w*.76,h-6],[w,h-12],[w,6]],z,.6,c);
  }
  for(let i=-3;i<=3;i++)box(i*2.15,14,17.4,1.96,16,1,0x207579);
  ring(0,26,17.5,3.3,.55,gilt);oval(0,26,17.6,1.4,1.4,.7,light);
}

function moonReef(p){
  const {add,oval,bar,drum}=p;
  const rock=[0x36535b,0x49696c,0x5b7773,0x597879,0x7f9286],red=0xef6254;
  function boulder(x,y,z,r,i){
    const m=add(new T.DodecahedronGeometry(1),x,y,z,rock[i%5]);
    m.rotation.set(i*.92,i*.42,i*.23);
    m.scale.set(r,r*(.82+.18*Math.sin(i)),r*.96);
  }
  for(let i=0;i<23;i++){
    const a=-.67+i*.201,x=32*Math.cos(a),y=28+32*Math.sin(a);
    boulder(x,y,0,11+2*Math.cos(3*i),i);
    boulder(x+3*Math.sin(i),y-1,7,6+2*Math.cos(i),i+1);
    if(i%2===0)oval(x,y+4,9,6,2,5,i%3?0x69a657:0x9bb74d).rotation.z=a-1.57;
  }
  for(const s of signs){
    for(let i=0;i<6;i++)boulder(s*(20+i*4),5,i%2?4:-5,7+i%3,i);
    for(let i=0;i<5;i++){
      const x=s*(26+i*2.8),z=11+Math.sin(i*2)*3,h=11+i%3*3;
      drum(x,h*.5,z,2,1.4,h,0xe89836,8);
      drum(x,h,z,1.5,1.5,.3,0x923e34,8);
    }
    for(let i=0;i<5;i++){
      const x=s*(28+i),y=21+i*3;
      drum(x,y,12,6-i*.45,1.8,2.5,i%2?0xef7669:0xba4881,12).rotation.z=s*.23;
    }
  }
  function coral(x,y,z,a,h,n){
    const end=[x+h*Math.sin(a),y+h*Math.cos(a),z+Math.sin(x)*1.1];
    bar([x,y,z],end,n*.35+.32,n===0?0xff9b69:red,n*.3+.28,6);
    if(n)for(const s of signs)coral(...end,a*.79+s*.56,h*.69,n-1);
    else oval(...end,.65,.74,.65,0xffc080);
  }
  coral(-17,55,5,-.48,10,3);coral(21,49,7,.53,8,3);
  coral(-16,4,8,-.13,7,3);coral(37,4,-3,.25,8,3);
}

function orrery(p){
  const {ring,drum,oval,bar,bolts}=p;
  plinth(p,0,19);
  lathe(p,0,7,0,[[14,0],[13,2],[7,4],[5,8],[5,11],[9,13],[0,13]],bronze);
  drum(0,14,0,6,7,2,light);
  const y=43;
  ring(0,y,0,25,1.45,midnight);ring(0,y,.9,25,.64,gilt);
  bolts(0,y,1.48,25,32,.49,light);
  for(const s of signs){
    const arc=ring(0,y,0,22,1.08,gilt);
    arc.rotation.set(0,s*.96,s*.45,'ZXY');
    p.curve([[s*12,8,0],[s*16,14,0],[s*19,24,0],[s*21,29,0]],1.3,gilt);
  }
  const equator=ring(0,y,0,26,1.4,0x3a9d9c);
  equator.rotation.set(1.26,0,.38,'ZXY');
  for(let i=0;i<12;i++){
    const a=i*tau/12,v=new T.Vector3(26*Math.cos(a),26*Math.sin(a),0).applyEuler(equator.rotation);
    oval(v.x,y+v.y,v.z,1.7,1.7,1.7,light);
  }
  bar([-9,17,0],[9,69,0],.68,light);
  oval(0,y,0,7,7,7,gilt);
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    bar([6*Math.cos(a),y+6*Math.sin(a),0],[11*Math.cos(a),y+11*Math.sin(a),0],1.4,light,.05);
  }
  oval(9,69,0,2.4,2.4,2.4,0x47c7c2);
}

function pearlShell(p){
  // Two cupped scallop valves share a hinge. The flutes run all the way
  // from the hinge to the wavy rim on both faces of each valve.
  const {add,oval,curve}=p;
  for(const upper of [false,true]){
    const edge=[],cols=88,rows=12;
    const at=(i,j)=>{
      const u=i/cols,t=j/rows,a=(u-.5)*2.6,f=Math.cos(11*tau*u);
      const r=(upper?49:46)*t*(1+.036*f);
      const x=.86*r*Math.sin(a);
      const h=12*Math.sin(Math.PI*t)*(.55+.45*Math.cos(a))+t*(1.8*f+1.9);
      return upper?[x,6+r*Math.cos(a),-15+h*.46+t*6]:[x,6+t*7-h*.61,-15+r*Math.cos(a)];
    };
    for(let k=0;k<11;k++){
      const pos=[],idx=[],n=9;
      for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
        pos.push(...at(k*8+i,j));
        const v=j*n+i;
        if(i&&j)idx.push(v-n-1,v-n,v,v-n-1,v,v-1);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setIndex([...idx,...idx.reverse()]);
      add(geo.toNonIndexed(),0,0,0,k%2?0xf2b899:0xffdabe).geometry.computeVertexNormals();
      geo.dispose();
    }
    for(let i=0;i<=cols;i+=2)edge.push(at(i,rows));
    curve(edge,.8,0xffedcb);
    for(const i of [0,cols])curve([at(i,0),at(i,4),at(i,8),at(i,rows)],.75,ivory);
  }
  oval(0,4,0,24,4,19,0xc57875);
  pearl(p,0,19,6,13);
  for(const s of signs)for(let i=0;i<4;i++)oval(s*(10+3*i),8+i*.6,15-4*i,2.6,2.6,2.6,0xffe4ad);
}

function amethyst(p){
  const {add,bar}=p;
  const colors=[0x7140c6,0xb392ef,0x9969ec,0x59298e,0x997bdf];
  function crystal(x,y,z,r,h,a,i){
    const tip=[x+h*Math.sin(a),y+h*Math.cos(a),z+h*.13];
    const cap=[tip[0]+r*Math.sin(a)*1.6,tip[1]+r*Math.cos(a)*1.6,tip[2]+r*.21];
    bar([x,y,z],tip,r*.8,colors[i%5],r,6);
    bar(tip,cap,r,i%2?0xd6beff:0xb4a1ff,0,6);
  }
  p.oval(0,23,-3,29,23,10,0x391f60);
  for(let i=0;i<16;i++){
    const a=-.35+i*.255,x=27*Math.cos(a),y=17+29*Math.sin(a);
    const m=add(new T.IcosahedronGeometry(11,0),x,y,0,0x354158);
    m.rotation.set(i,i*.73,0);m.scale.z=1.4;
    for(let j=0;j<3;j++){
      const r=21+j*3,b=a+j*.084;
      crystal(r*Math.cos(b),17+r*Math.sin(b),8+j*1.8,2.24,2.6+2*Math.sin(i*5+j),b+Math.PI/2,i+j);
    }
  }
  for(let i=0;i<12;i++){
    const x=(i-5.5)*5;
    const m=add(new T.DodecahedronGeometry(9),x,6,1,i%2?0x485672:0x26354b);
    m.rotation.y=i*2.3;
    m.scale.set(1,.93,1.7);
    crystal(x,7,8,3.3,5+4*Math.cos(i),.48*Math.sin(i),i);
  }
  for(let i=-2;i<=2;i++)crystal(i*5,4,6,4.6,27-Math.abs(i)*7+3*Math.sin(4*i),i*.25+.1,i+3);
  for(const s of signs)crystal(s*25,4,12,4,11,s*.46,2);
}
export function buildShowpiece(type,parts){
  ({sentinel,palace,moonReef,orrery,pearlShell,amethyst})[type](parts);
}
