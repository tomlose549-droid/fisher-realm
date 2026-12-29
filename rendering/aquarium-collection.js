import * as T from '../vendor/three.module.js';
import {buildShowpiece} from './aquarium-showpieces.js';

// Local units are centimetres. The finished models are baked once per gallery.
const tau=Math.PI*2,brass=0xe0a54e,gold=0xffd780,cream=0xffeed2,ink=0x173344,teal=0x158a87,
  oak=0xc08652,walnut=0x734336,rust=0xbe483a,smoke=0x435463,stone=0xad9d85,chalk=0xe4cfaa;
const sides=[-1,1];
function parts(root){
  const palette=new Map();
  function add(geo,x,y,z,color){
    if(!palette.has(color))palette.set(color,new T.MeshBasicMaterial({color}));
    const m=new T.Mesh(geo,palette.get(color));m.position.set(x,y,z);root.add(m);return m;
  }
  function box(x,y,z,w,h,d,c){return add(new T.BoxGeometry(w,h,d),x,y,z,c);}
  function drum(x,y,z,top,bottom,h,c,n=20){return add(new T.CylinderGeometry(top,bottom,h,n),x,y,z,c);}
  function oval(x,y,z,a,b,d,c){
    const small=Math.max(a,b,d)<=5;
    const m=add(new T.SphereGeometry(1,small?7:12,small?4:8),x,y,z,c);m.scale.set(a,b,d);return m;
  }
  function disc(x,y,z,r,h,c){
    const m=drum(x,y,z,r,r,h,c,32);m.rotation.x=Math.PI/2;return m;
  }
  function ring(x,y,z,r,t,c,arc=tau){
    return add(new T.TorusGeometry(r,t,6,Math.max(5,Math.ceil(arc*(r<12?3:5.6))),arc),x,y,z,c);
  }
  function bar(a,b,r,c,end=r,n=8){
    const p=new T.Vector3(...a),q=new T.Vector3(...b),mid=p.clone().lerp(q,.5);
    const m=drum(mid.x,mid.y,mid.z,end,r,q.distanceTo(p),c,n);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),q.sub(p).normalize());return m;
  }
  function curve(points,r,c){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return add(new T.TubeGeometry(path,points.length*3,r,6,false),0,0,0,c);
  }
  function relief(points,z,depth,c){
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    return add(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),0,0,z,c);
  }
  function bolts(x,y,z,r,n,size,c){
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      drum(x+r*Math.cos(a),y+r*Math.sin(a),z,size,size,.7,c,6).rotation.x=Math.PI/2;
    }
  }
  return {add,box,drum,oval,disc,ring,bar,curve,relief,bolts};
}

function underwater(type,{box,drum,oval,disc,ring,bar,curve,relief,bolts}){
  switch(type){
    case 'beacon': {
      drum(0,2,0,15,17,4,smoke,12);
      for(let i=0;i<5;i++){
        const r=12-i;
        drum(0,9+i*10,0,r-1,r,10,i%2?rust:cream);
        if(i%2===0)box(0,10+i*10,r-.35,2.6,5,1,ink);
      }
      drum(0,55,0,12,10,3,ink);drum(0,62,0,6,6,11,gold);
      for(let i=0;i<8;i++){
        const a=tau*i/8,x=Math.cos(a),z=Math.sin(a);
        drum(6*x,62,6*z,.52,.52,11,ink,6);drum(11*x,59,11*z,.37,.37,6,ink,5);
      }
      ring(0,62,0,11,.46,ink).rotation.x=Math.PI/2;
      drum(0,70,0,1,9,6,rust);oval(0,74,0,1.5,1.5,1.5,brass);
      break;
    }
    case 'wreck': {
      relief([[-38,21],[-26,1],[22,0],[38,20],[16,15],[8,11],[1,15],[-15,13]],-12,24,walnut);
      for(const s of sides){
        for(let i=0;i<3;i++)box(0,4+i*3.8,s*12,54+i*4,1.4,1.2,oak);
        for(let i=-2;i<=2;i++)box(i*12,8,s*13,1.7,14,1.5,0x49352d).rotation.z=-i*.14;
      }
      bar([-6,12,0],[4,53,0],2,walnut,1.2);bar([-17,44,0],[18,40,0],1.1,oak);
      relief([[1,42],[16,40],[18,21],[13,26],[11,22],[8,28],[4,25]],.2,1,0xe1c596);
      relief([[0,42],[-16,44],[-22,24],[-11,29],[-9,24],[-4,29]],-.5,1,0xcfad7e);
      relief([[4,53],[19,51],[13,49],[19,46],[3,47]],0,1,rust);
      curve([[-33,19,0],[-11,28,0],[3,50,0]],.5,brass);
      box(26,18,0,12,4,22,oak).rotation.z=.23;
      break;
    }
    case 'treasure': {
      box(0,7,3,34,14,21,walnut);
      for(let i=0;i<3;i++)box(0,3+i*4,13.6,33,3.2,1,oak);
      box(0,21,-10,34,17,5,walnut).rotation.x=-.38;
      box(0,21,-7.6,31,14,1,0x932b43).rotation.x=-.38;
      for(const s of sides){
        box(12*s,7,3,2,14.4,23,brass);box(12*s,21,-10,2,18,6,brass).rotation.x=-.38;
      }
      for(const y of [1,14])box(0,y,3,35,1.7,23,brass);
      for(let i=0;i<22;i++)drum(Math.sin(i*2.4)*13,15+Math.sin(i*5)*1.4,i%4*4-4,2.6,2.6,1.4,gold,10).rotation.z=i*.31;
      for(let i=-1;i<=1;i++)oval(i*8,18,6,2.7,2.7,2.7,[teal,0xfc5164,cream][i+1]);
      box(0,12,15,6,7,1.2,gold);disc(0,12,16,1.1,1,ink);
      break;
    }
    case 'divingBell': {
      drum(0,3,0,14,16,6,0x914522);drum(0,15,0,11,14,21,brass);
      oval(0,25,0,11,9,11,brass);
      for(const y of [5,25])drum(0,y,0,y===5?15:12,y===5?15:12,1.7,walnut);
      ring(0,35,0,3.2,1.15,brass);
      disc(0,16,13,8.8,3,walnut);disc(0,16,14.7,6.4,1,0x154b56);
      ring(0,16,15,7,1,gold);bolts(0,16,15,8.2,10,.55,cream);
      for(let i=-1;i<=1;i++)box(i*3,16,15.7,.7,12,1,brass);
      box(0,16,15.7,13,.7,.8,brass);
      break;
    }
    case 'anchor': {
      oval(0,3,0,17,4,10,smoke);
      ring(0,43,0,5.2,1.9,ink);box(0,24,0,4,34,4,ink);box(0,34,0,27,3,4,brass);
      curve([[-18,19,0],[-12,11,0],[0,7,0],[12,11,0],[18,19,0]],2.2,ink);
      for(const s of sides)relief([[s*21,25],[s*11,18],[s*21,14]],-2,4,ink);
      curve([[0,47,1],[8,38,4],[-3,27,3],[-2,17,-3],[7,10,4],[14,3,6]],1.15,oak);
      break;
    }
    case 'submarine': {
      oval(0,12,0,22,11,10,0xffb51f);box(-20,13,0,7,13,3,rust);
      bar([-21,12,0],[-27,12,0],1.4,ink);
      for(const s of sides)oval(-26,12+s*4,0,1.3,4,2,brass).rotation.x=.45;
      box(1,23,0,11,7,9,0xf38d18);box(1,27,0,12,1.4,10,ink);
      curve([[1,27,0],[1,33,0],[3,36,0],[7,36,0]],1.55,ink);
      bar([6,36,0],[9,36,0],2.3,rust);
      for(const x of [-10,1,12]){
        const z=x===1?10:8.6;
        disc(x,13,z,4.3,2,ink);disc(x,13,z+1.1,3.2,.4,0x55bace);
        oval(x-1,14,z+1.5,1,.65,.4,cream);
      }
      for(const s of sides)box(0,1.5,s*5,25,3,2.5,smoke);
      break;
    }
    case 'pagoda': {
      box(0,2,0,26,4,26,stone);
      for(let i=0;i<5;i++){
        const w=28-i*2.7,y=4+i*11;
        box(0,y+4,0,w*.56,8,w*.56,rust);
        box(0,y+4,w*.282,w*.24,6,1,gold);
        box(0,y+4,w*.29,.8,6,1,walnut);
        drum(0,y+10,0,w*.36,w*.7,5,ink,4).rotation.y=Math.PI/4;
        box(0,y+7,0,w,1.2,w,brass);
      }
      drum(0,66,0,.3,2,10,brass);oval(0,69,0,1.7,1.7,1.7,gold);
      break;
    }
    case 'torii': {
      for(const s of sides){
        drum(s*17,21,0,2.3,3.1,42,rust).rotation.z=s*.052;
        drum(s*18,4,0,3.4,4,8,ink);
        box(s*18,1,0,12,2,17,stone);
      }
      box(0,32,0,49,3.5,5,rust);box(0,41,0,54,4,7,rust);
      relief([[-30,48],[-19,45],[19,45],[30,48],[28,43],[17,42],[-17,42],[-28,43]],-4,8,ink);
      box(0,37,2,6,10,2,brass);box(0,37,3,4,8,1,ink);
      curve([[-16,29,0],[0,25,0],[16,29,0]],.7,brass);
      for(let i=-1;i<=1;i++)box(i*8,23+Math.abs(i),0,1.8,5,1,cream).rotation.z=.25;
      break;
    }
    case 'ruins': {
      box(0,2,0,54,4,24,stone);box(0,5,0,51,3,21,chalk);
      for(let i=-1;i<=1;i++){
        const x=i*17,h=i===1?13:34;
        drum(x,8,0,7,7.7,4,stone);drum(x,10+h/2,0,4,5,h,chalk,12);
        for(let j=0;j<10;j++){
          const a=tau*j/10;
          bar([x+5*Math.cos(a),10,5*Math.sin(a)],[x+4*Math.cos(a),10+h,4*Math.sin(a)],.7,cream,.6,5);
        }
        if(i<1)box(x,45,0,14,4,14,stone);
      }
      box(-9,50,0,37,6,16,chalk);box(-9,54,0,39,2,17,stone);
      for(let i=0;i<6;i++)oval(-23+i*2,54-i*2,9,2.2,2,1.5,i%2?0x48864f:0x78aa4a);
      break;
    }
    case 'tubes': {
      oval(0,3,0,15,4,12,0x334159);
      for(let i=0;i<7;i++){
        const a=tau*i/6,x=i===6?0:Math.cos(a)*10,z=i===6?0:Math.sin(a)*9;
        const h=i===6?41:26+Math.cos(a*2+.3)*7-z*.65,r=i===6?5.4:4.5;
        bar([x*.75,3,z*.75],[x,h,z],3,i%2?0x3773bf:0x4352aa,r,12);
        ring(x,h,z,r-.45,.86,0x7fe6ef).rotation.x=Math.PI/2;
        drum(x,h+.12,z,r-.65,r-.65,.36,0x1d2865,12);
        for(let j=0;j<4;j++)oval(x*(.8+j*.05),h*(.41+j*.14),z+3.3,1,1,1,0x6885e8);
      }
      break;
    }
    case 'fanCoral': {
      oval(0,2,0,12,3,7,0x803944);
      function branch(x,y,z,a,n,len){
        const end=[x+Math.sin(a)*len,y+Math.cos(a)*len,z+Math.sin(x*9+y)*1.1];
        bar([x,y,z],end,.4+n*.26,[0xffae72,0xf66866,0xe43454,0x982f49][n],.31+n*.2,6);
        if(n)for(const s of sides)branch(...end,a*.8+s*.44,n-1,len*.79);
        else oval(...end,.76,.9,.76,0xffc692);
      }
      for(let i=-3;i<=3;i++)branch(0,2,0,i*.37,3,11.5-Math.abs(i)*.5);
      break;
    }
    case 'plates': {
      drum(0,13,0,3,7,26,0x614282,9);
      for(let i=0;i<12;i++){
        const a=i*2.4,r=11-i*.42,x=Math.cos(a)*r*.84,z=Math.sin(a)*r*.84,y=5+i*2.25;
        const cup=drum(x,y,z,r,r*.21,4,i%2?0x904dba:0xc954aa,14);
        const lip=ring(x,y+2,z,r,.65,0xffacdc);lip.rotation.x=Math.PI/2;
        const tilt=.14*Math.cos(a);
        cup.rotation.z=tilt;lip.rotation.order='ZXY';lip.rotation.z=tilt;
        drum(x,y+2.1,z,r*.72,r*.72,.3,0xb067c5,12).rotation.z=tilt;
        oval(x,y+2.5,z,r*.35,1.4,r*.35,0xffb565);
      }
      break;
    }
    default:return false;
  }
  return true;
}

function hall(type,{box,drum,oval,disc,ring,bar,curve}){
  function legs(w,d,h){
    for(const i of sides)for(const j of sides)bar([i*w,0,j*d],[i*(w-4),h,j*(d-3)],2.2,walnut,3);
  }
  switch(type){
    case 'lounge': {
      legs(33,30,28);
      box(0,28,0,73,7,68,walnut);
      box(0,38,2,63,14,62,0x247f79);
      box(0,62,-31,72,57,13,0x226463).rotation.x=-.14;
      for(const s of sides){
        box(36*s,43,1,11,31,67,teal);box(36*s,59,1,12,3,68,oak);
        box(36*s,43,34,4,30,2,oak);
        for(let i=0;i<2;i++)disc(s*14,64+i*14,-21-i*2,1.65,2,brass);
      }
      const pillow=oval(-9,55,-11,21,12,9,0xe89745);pillow.rotation.z=.18;
      for(const x of [-20,1])box(x,55+(x+9)*.18,-4,2,16,1,cream).rotation.z=.18;
      break;
    }
    case 'tea': {
      legs(37,21,39);
      box(0,15,0,72,3,41,walnut);box(0,39,0,80,4,48,walnut);box(0,43,0,86,5,54,oak);
      for(let i=0;i<3;i++){
        box(-18,47+i*3,2,29,3,21,[rust,teal,ink][i]).rotation.y=i*.11;
        box(-18,47+i*3,2,28,1.7,21.5,cream).rotation.y=i*.11;
      }
      drum(20,46,1,12,10,1.5,teal);drum(20,51,1,7,5,9,cream);
      drum(20,55.6,1,6,5,.4,walnut);ring(27,51,1,3.4,1.1,cream);
      break;
    }
    case 'bookcase': {
      box(0,78,-16,108,151,4,walnut);
      for(const s of sides)box(52*s,78,0,5,155,36,oak);
      for(let i=0;i<5;i++)box(0,i*37+5,0,110,5,38,i===4?walnut:oak);
      const covers=[teal,rust,cream,0x547e96,brass,ink,0x9ba965];
      for(let row=0;row<4;row++){
        for(let j=0;j<9;j++){
          const x=(j-4)*10,y=7+row*37,h=18+(j*7+row*5)%13;
          if((row===1&&j<3)||(row===3&&j>5))continue;
          box(x,y+h/2,2,8.9,h,24,covers[(row*3+j)%7]);box(x,y+h*.74,14.3,7,1.6,1,gold);
        }
        if(row%2){
          const x=row===1?-35:35,y=7+row*37;
          oval(x,y+10,1,11,11,10,teal);drum(x,y+21,1,6,5,8,teal);drum(x,y+25,1,6,6,2,gold);
        }
      }
      break;
    }
    case 'telescope': {
      for(let i=0;i<3;i++){
        const a=i*tau/3+.2,x=40*Math.sin(a),z=40*Math.cos(a);
        bar([x,0,z],[0,95,0],2.5,walnut,4);
        bar([x,0,z],[x*.92,7.6,z*.92],2.9,brass);
        bar([0,36,0],[x*.62,36,z*.62],1.1,brass);
      }
      drum(0,98,0,10,8,12,ink);drum(0,108,0,4,4,12,brass);
      const pt=x=>[x,119+x*.38,0];
      for(const [a,b,r,c] of [[-48,-32,4,ink],[-34,-12,6,brass],[-14,37,10,brass],[36,47,13,ink],[45,49,14,brass]]){
        bar(pt(a),pt(b),r,c,r,24);
      }
      for(const x of [-13,0,29])bar(pt(x),pt(x+3),11,walnut,11,20);
      disc(0,116,11,7,4,ink);disc(0,116,14,4,3,gold);
      break;
    }
    case 'porcelain': {
      const blue=0x24519c;
      drum(0,4,0,15,13,8,blue);oval(0,26,0,22,24,22,cream);
      drum(0,50,0,10,9,14,cream);
      for(const [y,r] of [[14,19.6],[37,20.2],[54,10.3],[58,11]])drum(0,y,0,r,r,2,blue);
      for(let i=0;i<16;i++){
        const a=tau*i/16;
        oval(21*Math.cos(a),26,21*Math.sin(a),2.5,7,2.5,blue).rotation.z=Math.sin(a)*.35;
      }
      for(let i=0;i<8;i++){
        const a=i*2.4,x=Math.cos(a)*27,z=Math.sin(a)*24,y=92+i%3*12;
        bar([0,52,0],[x,y,z],.95,0x487348,.65,6);
        oval(.65*x,y-13,.65*z,5,14,4,0x589354).rotation.z=-x*.045;
        for(let j=0;j<5;j++){
          const b=tau*j/5;
          oval(x+Math.cos(b)*5,y+Math.sin(b)*5,z,4.8,4.8,3,i%2?0xff999c:cream);
        }
        oval(x,y,z+2.3,3.6,3.6,3.6,brass);
      }
      break;
    }
    case 'radio': {
      legs(31,16,52);box(0,54,0,74,6,38,walnut);
      box(0,75,0,72,38,36,oak);box(0,75,18,66,32,2,walnut);
      box(-13,75,19,34,25,1,ink);
      for(let i=-3;i<=3;i++)box(-13,75+i*3.5,20,34,1.3,1,oak);
      box(17,82,20,24,9,1,cream);
      for(let i=-4;i<=4;i++)box(17+i*2.5,83,21,.6,i%2?2:4,1,ink);
      box(13,82,21,1,8,1,rust);
      for(const x of [10,24]){disc(x,67,21,5.5,3,ink);disc(x,67,23,3.8,2,brass);}
      break;
    }
    case 'bonsai': {
      legs(33,19,49);box(0,50,0,80,5,46,walnut);
      box(0,59,0,58,14,32,teal);box(0,66,0,61,3,34,brass);box(0,68,0,56,2,31,0x494635);
      curve([[-6,67,0],[8,82,2],[-8,98,0],[2,117,0]],5,walnut);
      for(const [x,y,z,r] of [[-23,91,1,20],[23,99,-3,19],[-16,110,3,17],[5,122,-2,20],[5,91,12,13]]){
        bar([0,y-13,0],[x,y, z],3,walnut,1.6);
        oval(x,y,z,r,8,r*.7,0x1c5841);
        oval(x-2,y+5,z,r*.89,7,r*.62,0x488147);
        oval(x+3,y+9,z,r*.55,4,r*.42,0x84ac4b);
      }
      break;
    }
    default:return false;
  }
  return true;
}
function onWall(type,{box,oval,disc,ring,bar,relief,bolts}){
  switch(type){
    case 'helm': {
      ring(0,0,0,25,3.2,walnut);ring(0,0,2.9,25,.62,brass);
      for(let i=0;i<8;i++){
        const a=tau*i/8,x=Math.cos(a),y=Math.sin(a);
        bar([x*5,y*5,0],[x*35,y*35,0],1.8,oak,1.45);
        oval(x*34,y*34,0,4,2.4,2.4,walnut).rotation.z=a;
        disc(x*25,y*25,3,1.7,1,brass);
      }
      disc(0,0,0,8,8,walnut);disc(0,0,4,6,2,brass);disc(0,0,5,3,1,ink);break;
    }
    case 'buoy': {
      ring(0,0,0,31,.95,oak);
      for(let i=0;i<8;i++){
        const a=tau*i/8;
        const section=ring(0,0,0,21,7,i%2?cream:0xed4a29,tau/8+.002);
        section.rotation.z=a-tau/16;section.scale.z=.77;
        if(i%2===0)box(28*Math.cos(a),28*Math.sin(a),0,8,3,2,brass).rotation.z=a;
      }
      break;
    }
    case 'porthole': {
      disc(0,0,-2,41,5,ink);disc(0,0,.5,37,1,0xee8969);
      disc(-8,9,1.5,12,.8,0xffdf8a);
      for(const [i,c] of [0x8d5276,0x346584,0x19788b,0x16445d].entries()){
        const edge=Array.from({length:41},(_,j)=>{
          const x=(j-20)*1.8;
          const y=3-7*i+3*Math.cos(j*.29+i*1.8)+Math.sin(j*.44);
          return [x,Math.max(-Math.sqrt(37**2-x*x),y)];
        });
        const bottom=edge.map(([x])=>[x,-Math.sqrt(37**2-x*x)]).reverse();
        relief([...edge,...bottom],2+i*.55,.5,c);
      }
      for(let i=0;i<4;i++)box(-8,-6-i*4,4.4,12-i*2,.8,.4,gold);
      ring(0,0,2,36,3.6,brass);bolts(0,0,3,40,12,1.22,gold);break;
    }
    case 'compass': {
      ring(0,0,-2,28,1.2,brass);ring(0,0,-2,24,.5,brass);
      for(let i=0;i<8;i++){
        const a=i*tau/8,l=i%2?26:41;
        for(const s of sides){
          const star=relief([[0,0],[s*6.5,7],[0,l]],i%2?-1:1,2,s===1?(i===0?rust:ink):gold);
          star.rotation.z=a;
        }
      }
      disc(0,0,3,6,2,brass);disc(0,0,4,3,1,teal);break;
    }
    case 'weaving': {
      box(0,3,-1,68,78,2,cream);bar([-41,43,0],[41,43,0],2,walnut);
      for(let i=-3;i<=3;i++)box(i*10,42,1,5,10,3,oak);
      disc(11,18,.4,13,.7,0xeb8e48);
      relief([[-34,10],[-21,22],[4,-2],[22,12],[34,2],[34,-34],[-34,-34]],1,1,0xc56649);
      relief([[-34,-13],[-8,10],[11,-7],[24,4],[34,-5],[34,-34],[-34,-34]],2.1,.7,teal);
      relief([[-34,-5],[-13,-18],[9,-8],[34,-17],[34,-35],[-34,-35]],3,.6,ink);
      for(let i=-11;i<=11;i++){
        const x=i*2.95;
        bar([x,-36,0],[x,-50+Math.abs(i)*.57,0],1.23,i%2?chalk:oak,.64);
      }
      break;
    }
    case 'lunar': {
      bar([-64,0,-1],[64,0,-1],.64,brass);
      for(let i=-2;i<=2;i++){
        const x=i*26,r=14-Math.abs(i)*1.7;
        disc(x,0,0,r,3,ink);ring(x,0,1,r,.8,brass);
        if(!i){disc(x,0,2,r-1,1,gold);continue;}
        const edge=Array.from({length:25},(_,j)=>{
          const a=j*Math.PI/24;
          return [Math.sign(i)*(r-1)*Math.sin(a),(r-1)*Math.cos(a)];
        });
        const shadow=edge.map(([a,b])=>[a*(Math.abs(i)===1?-.33:.46),b]).reverse();
        relief([...edge,...shadow].map(([a,b])=>[x+a,b]),2,.7,cream);
      }
      break;
    }
    default:return false;
  }
  return true;
}

// Fit the actual vertices, including diagonal overhangs, inside the placement footprint.
export function buildCollectible(root,type,size,wall){
  const p=parts(root);
  if(size.tier)buildShowpiece(type,p);
  else if(!underwater(type,p)&&!hall(type,p)&&!onWall(type,p))return false;
  const bounds=new T.Box3().setFromObject(root,!!size.tier),mid=bounds.getCenter(new T.Vector3());
  const span=bounds.getSize(new T.Vector3());
  let scale=Math.min(.01,size.width/span.x,size.depth/span.z);
  if(size.tier)scale=Math.min(size.width/span.x,size.depth/span.z,size.height/span.y);
  if(wall)scale=Math.min(scale,wall.height/span.y);
  if(size.circle){
    const point=new T.Vector3();
    let radius=0;
    for(const part of root.children){
      const pos=part.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(part.matrix);
        radius=Math.max(radius,Math.hypot(point.x-mid.x,point.z-mid.z));
      }
    }
    scale=Math.min(scale,size.width/(2*radius));
  }
  const origin=new T.Vector3(mid.x,wall?mid.y:bounds.min.y,mid.z);
  for(const m of root.children){
    m.position.sub(origin).multiplyScalar(scale);m.scale.multiplyScalar(scale);
  }
  return true;
}
