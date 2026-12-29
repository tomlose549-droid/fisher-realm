import * as T from '../vendor/three.module.js';

const tau=Math.PI*2,signs=[-1,1];
const gilt=0xdca052,light=0xffdf95,midnight=0x132739,bronze=0x8e5932;
const patina=0x275962,ivory=0xf5deb9;

function pedestal(p,w,d,h){
  for(const [y,r,thickness,c] of [[.07,1,.14,midnight],[.16,.97,.04,gilt],[.52,.92,.68,0x203b44],[.88,.96,.045,gilt],[.95,1,.10,midnight]]){
    p.drum(0,h*y,0,w*r,w*r,h*thickness,c,48).scale.z=d/w;
  }
  p.box(0,.53*h,d*.92,w*.45,h*.32,.25,gilt);
  for(const s of signs)p.box(0,(.53+s*.056)*h,d*.92+.15,w*(s<0?.2:.29),h*.025,.1,bronze);
}

// Parametric skins for curved sails, fins and the glazed bells. Each
// surface shares its normals across the grid, including the reverse face.
function skin(p,cols,rows,at,color){
  const pos=[],idx=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    pos.push(...at(i/cols,j/rows));
    const k=j*(cols+1)+i;
    if(i&&j)idx.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(idx);g.computeVertexNormals();
  const n=g.attributes.normal.array,count=pos.length/3;
  g.setAttribute('normal',new T.Float32BufferAttribute([...n,...n.map(x=>-x)],3));
  g.setAttribute('position',new T.Float32BufferAttribute([...pos,...pos],3));
  g.setIndex([...idx,...idx.reverse().map(k=>k+count)]);
  return p.add(g,0,0,0,color);
}

function whaleSong(p){
  const {curve,oval,bar}=p;
  pedestal(p,42,16,10);
  // The two whales share an arched spine but differ in scale and roll.
  function whale(x,y,z,k,roll){
    const at=(u,v,w)=>[x+u*k,y+k*(v*Math.cos(roll)-w*Math.sin(roll)),z+k*(v*Math.sin(roll)+w*Math.cos(roll))];
    const spine=new T.CatmullRomCurve3([
      [-48,8,0],[-47,9,5],[-43,10,8],[-32,11,10.5],[-18,11,11],[-4,8,9.8],[10,2,7],
      [24,-5,4.6],[34,-6,2.7],[42,-2,2.1],[45,1,0]
    ].map(v=>new T.Vector3(...v)));
    const section=(u,a)=>{
      const v=spine.getPoint(u);
      return at(v.x,v.y+v.z*Math.cos(a),.88*v.z*Math.sin(a));
    };
    const body=0x206879,belly=0xb1d8cd;
    skin(p,42,18,(u,t)=>section(u,(t-.5)*3.77),body);
    skin(p,42,12,(u,t)=>section(u,1.885+t*(tau-3.77)),belly);
    for(const s of signs){
      const line=(a,start,end)=>Array.from({length:14},(_,i)=>section(start+(end-start)*i/13,s*a));
      curve(line(1.88,.01,.82),.34*k,gilt);
      curve(line(1.62,.015,.305),.38*k,midnight);
      for(let j=0;j<7;j++)curve(line(2.05+j*.155,.06,.44+j*.018),.16*k,0x5a9394);
      const eye=section(.312,1.51*s);
      oval(...eye,1.3*k,1.2*k,.88*k,gilt);
      oval(eye[0],eye[1],eye[2]+s*.52*k,.87*k,.81*k,.71*k,midnight);
      // Long swept pectoral fins and a notched two-lobed fluke.
      skin(p,20,10,(u,t)=>at(-18+23*u+3*Math.sin(u*3)+(t-.5)*10*Math.sqrt(1-u),
        7-27*u+8*u*u+1.6*Math.sin(t*Math.PI)*(1-u),s*(6+12*u)),0x154c62);
      skin(p,18,10,(u,t)=>at(42+u*11+(t-.5)*(6+9*Math.sin(u*Math.PI))*(1-u**3),
        -2+u*9+(t-.5)*5*(1-u)+1.2*Math.sin(u*4),s*u*17),body);
    }
    skin(p,16,5,(u,v)=>at(8+13*u+4*v,8-9*u+6*v*Math.sin(Math.PI*u),0),body);
  }
  for(const s of signs){
    for(let i=0;i<3;i++){
      const b=i*3;
      curve([[s*(28-b),9,0],[s*(18-b),17,-2],[s*4,25,-4],[s*(5+b),35,-6],[s*(8+b),49,-5]],1.2-i*.24,i===1?light:gilt);
    }
  }
  whale(0,46,-4,1,-.2);
  whale(-10,24,9,.49,.29);
  bar([-12,9,7],[-12,26,9],.9,gilt);
}

function clipper(p){
  const {box,drum,curve,bar,oval}=p,wood=0x703e27,cord=0x493328;
  pedestal(p,43,13,8);
  for(const x of [-22,20]){
    box(x,11,0,2,6,15,wood);
    for(const s of signs)bar([x,10,s*6],[x,16,s*9],.8,gilt);
  }
  // Loft the hull up from its keel to the two swept gunwales.
  const side=(u,v,s)=>{
    const end=Math.abs(u*2-1);
    return [(u-.5)*(73+13*v),12+14*v+5*end**3,s*(1+9*Math.sin(v*1.66))*(1-u**4)*(.73+.27*Math.sin(u*4))];
  };
  for(const s of signs){
    skin(p,36,10,(u,v)=>side(u,v,s),0x1b3547);
    for(const h of [.22,.49,.88,1]){
      const line=Array.from({length:23},(_,i)=>side(i/22,h,s));
      curve(line,h===1?.7:.38,h===.22?wood:gilt);
    }
    for(let i=0;i<14;i++){
      const [x,y,z]=side(.045+.054*i,.68,s);
      oval(x,y,z,1.1,1.1,.55,gilt);oval(x,y,z+s*.27,.76,.76,.49,midnight);
    }
  }
  skin(p,32,3,(u,v)=>side(u,1,2*v-1),0xb17545);
  skin(p,6,6,(u,v)=>side(0,u,2*v-1),wood);
  box(-34,31,0,13,7,15,wood);box(-34,35,0,14,1,16,midnight);
  for(let i=0;i<5;i++)box(-39+i*2.5,32,7.6,1.7,2.4,.4,light);
  bar([33,27,0],[57,39,0],.87,wood,.33);
  for(const [x,h,w] of [[-27,67,18],[-2,79,26],[23,69,20]]){
    bar([x,26,0],[x,h,0],1,wood,.42);
    for(let i=-1;i<=1;i++)bar([x+i*4,26,-6],[x,h-11,-1],.15,cord);
    const top=h-6;
    drum(x,top,0,2.1,1.3,1.5,gilt);
    skin(p,10,2,(u,v)=>[x-11*u,h-v*(3.4-u*2)-1.4*u,1.6*Math.sin(8*u)],0xb83634);
    for(let j=0;j<3;j++){
      const y=top-2-j*(top-33)/3,span=w*(.59+j*.205),drop=(top-33)/3-1;
      const sail=(u,v)=>[x+(u-.5)*span*(1+.12*v)+1.6*Math.sin(v*3.14),
        y-drop*v-1.6*v*Math.sin(Math.PI*u),(.5-u)*span*.23+4*Math.sin(Math.PI*v)+1.4];
      bar(sail(-.07,0),sail(1.07,0),.41,wood);
      skin(p,12,9,sail,j===1?0xffe7b3:0xfff4d6);
      for(let i=0;i<=5;i++)curve(Array.from({length:6},(_,k)=>sail(i/5,k/5)),.105,0xc69258);
      curve([sail(0,1),sail(.5,1),sail(1,1)],.23,bronze);
    }
  }
  for(const [x,h,ex,eh] of [[-41,32,-27,66],[-27,66,-2,78],[-2,78,23,68],[23,68,57,39]]){
    bar([x,h,0],[ex,eh,0],.19,cord);
  }
  skin(p,10,6,(u,v)=>[26+u*27+9*v*(1-u),64-26*u-24*v*(1-u),-2-Math.sin(Math.PI*v)*3*(1-u)],ivory);
}

function mapleGarden(p){
  let state=69821;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  pedestal(p,47,24,12);
  p.oval(0,11,0,45,4,22,0x485937);
  for(let i=0;i<19;i++){
    const a=i*2.4,r=7+random()*30,x=Math.cos(a)*r,z=Math.sin(a)*r*.48;
    const m=p.add(new T.DodecahedronGeometry(1),x,14,z,i%2?0x354346:0x5c625f);
    m.scale.set(5,2+random()*6,5);m.rotation.y=i;
    p.oval(x+1,16,z,6,2+random()*2,5,i%2?0x889b42:0x607b37);
  }
  // Layered sprays of individually angled maple leaves. Build by colour
  // in small batches so the editor never has to manage a node per leaf.
  const autumn=[0x862629,0xbb3420,0xe54921,0xf9701f,0xffac36,0x9d2621];
  const clouds=autumn.map(()=>[]);
  function spray(x,y,z,r){
    for(let i=0;i<170;i++){
      const a=random()*tau,d=Math.sqrt(random()),dx=r*d*Math.cos(a),dz=r*d*Math.sin(a)*.79;
      const dy=(random()-.4)*r*.37+r*.29*(1-d*d);
      const size=.8+random()*1.65,angle=random()*tau;
      const shade=Math.max(0,Math.min(4,Math.floor(1+dy*6/r+random()*1.8)));
      const buf=clouds[random()<.14?5:shade],c=Math.cos(angle),s=Math.sin(angle);
      const vertex=(u,v,h)=>[x+dx+size*(u*c-v*s),y+dy+size*h,z+dz+size*(u*s+v*c)];
      const root=vertex(0,0,.12),pitch=random()-.64;
      for(let j=-1;j<=1;j++){
        const tip=vertex(j*.76,j===0?1.5:.87,pitch);
        const l=vertex(j*.42-.33,.44,-.24),b=vertex(j*.42+.33,.44,.02);
        buf.push(...root,...l,...tip,...root,...tip,...b);
      }
    }
  }
  const bark=0x503129;
  function limb(path,thickness){
    const axis=new T.CatmullRomCurve3(path.map(v=>new T.Vector3(...v)));
    const steps=path.length*4,geo=new T.TubeGeometry(axis,steps,thickness,8);
    const pos=geo.attributes.position;
    for(let i=0;i<=steps;i++){
      const center=axis.getPointAt(i/steps);
      for(let j=0;j<=8;j++){
        const index=i*9+j;
        const v=new T.Vector3().fromBufferAttribute(pos,index).lerp(center,.88*i/steps);
        pos.setXYZ(index,v.x,v.y,v.z);
      }
    }
    geo.computeVertexNormals();
    p.add(geo,0,0,0,bark);
  }
  for(let i=0;i<9;i++)limb([[-8,22,0],[-9+Math.sin(i*2.4)*10,17,Math.cos(i*2.4)*8],[-9+Math.sin(i*2.4)*15,14,Math.cos(i*2.4)*11]],2.6);
  const spine=[[-9,16,0],[-12,25,-1],[-8,33,1],[2,39,1],[5,45,-1],[1,54,-2],[6,61,0],[3,67,2]];
  limb(spine,5.3);
  const pads=[[-33,38,1,13,2],[26,38,-5,14,3],[-19,46,-12,14,3],
    [33,48,6,13,4],[-26,53,7,16,4],[6,48,12,12,4],[18,56,-10,17,5],
    [-9,59,-5,16,5],[15,62,7,14,6],[1,67,1,15,6]];
  for(const [x,y,z,r,j] of pads){
    const start=spine[j],bend=[(start[0]+x)*.5,y-7,z*.62],end=[x,y-3,z];
    limb([start,bend,end,[x+1,y+2,z]],1.9);
    for(let k=0;k<4;k++){
      const a=k*2.4,tx=x+Math.sin(a)*r*.48,tz=z+Math.cos(a)*r*.39;
      limb([bend,[tx*.78+bend[0]*.22,y-3+Math.sin(a)*2,tz], [tx,y,tz]],.83);
      spray(tx,y+random()*2,tz,r*.7);
    }
  }
  for(const [i,pos] of clouds.entries()){
    for(let j=0;j<pos.length;j+=27000){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos.slice(j,j+27000),3));g.computeVertexNormals();
      p.add(g,0,0,0,autumn[i]);
    }
  }
  // Stone garden lantern nestled among the rocks.
  for(const [y,r,b,h,c] of [[18,5,6,3,0x647172],[23,2,2.7,9,0x83918c],[28,5,3,2,0x526061],
    [32,3,3,6,0xffc870],[36,6,7,1,0x374848],[38,1,6,4,0x506261],[41,1.2,1.5,2,0x76827a]]){
    p.drum(20,y,10,r,b,h,c,6);
  }
  for(let i=0;i<6;i++)p.drum(20+3.2*Math.cos(i*tau/6),32,10+3.2*Math.sin(i*tau/6),.4,.4,7,0x3c4947,6);
}

function seaNettle(p){
  pedestal(p,20,20,8);
  // The rear brass arm curves above the bell and holds the glass mobile.
  p.curve([[0,8,-11],[-11,20,-13],[-21,48,-12],[-13,65,-6],[0,68,0],[2,64,0]],1.13,gilt);
  p.oval(2,63,0,2,2,2,light);
  const bell=(a,v)=>{
    const r=17*Math.sin(v*1.53)*(1+.048*Math.cos(a*16)*v);
    return [2+r*Math.cos(a),45+17*Math.cos(v*1.55)+1.4*Math.cos(a*16)*v**5,r*Math.sin(a)];
  };
  const enamel=[0x166694,0x1a91ac,0x43c5c3,0x9ee5ce];
  for(let j=0;j<4;j++)skin(p,80,5,(u,v)=>bell(tau*u,(j+v)*.25),enamel[j]);
  for(let i=0;i<16;i++){
    const a=i*tau/16;
    p.curve(Array.from({length:8},(_,j)=>bell(a,j/7)),.26,i%2?light:0x91e2d8);
    const [x,y,z]=bell(a,1);
    p.oval(x,y,z,.79,.84,.79,light);
    const h=15+13*(.5+.5*Math.sin(i*5));
    p.curve(Array.from({length:14},(_,j)=>{
      const t=j/13;
      return [x+t*(3.4*Math.sin(t*9+i)-4),y-t*h,z*(1-.42*t)+t*Math.sin(t*11+i)*2];
    }),.29,i%2?0x43b5c2:gilt);
  }
  for(let i=0;i<6;i++){
    const a=tau*i/6;
    skin(p,4,36,(u,t)=>{
      const r=(7+Math.cos(t*19+i)*1.7)*(1-.48*t)+(u-.5)*4.6;
      return [2+Math.cos(a+t*6)*r-5*t,47-t*(32+4*Math.sin(i*7))+1.5*u*Math.sin(t*28),Math.sin(a+t*6)*r];
    },i%2?0xa9ebe1:0x379daf);
  }
}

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

export function buildShowpiece(type,p){
  if(type==='pearlShell'){
    pedestal(p,36,23,20);
    const raised={...p,add:(geo,x,y,z,c)=>p.add(geo,x,y+20,z+2,c),
      oval:(x,y,z,...args)=>p.oval(x,y+20,z+2,...args),
      curve:(path,...args)=>p.curve(path.map(([x,y,z])=>[x,y+20,z+2]),...args)};
    pearlShell(raised);
  }else ({whaleSong,clipper,mapleGarden,orrery,seaNettle})[type](p);
}
