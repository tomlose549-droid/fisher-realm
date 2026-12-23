import * as T from '../../vendor/three.module.js';
import {rng} from '../config.js';
import {bagPoint,opening,inBag} from '../../maps/snack-room.js';

const {sin,cos,PI}=Math;
const palette=[
  ['#ffdb27','#f39504','#fff2a7'],['#f14328','#b41715','#ff9b27'],
  ['#a7dc2a','#149458','#f7ff89'],['#24c8e4','#165db4','#b3ffff'],
  ['#ff8926','#d84210','#ffe958'],['#2fd1ac','#007d7a','#c6ffe5']
];
// Original, unlettered packaging. Paint a single print per colour, shared
// between the pillow packs and the curved labels on the tins.
function print(colors,tier,outer=false){
  const canvas=document.createElement('canvas'),size=outer?{low:512,medium:1024,high:1536}[tier]:{low:256,medium:512,high:768}[tier];
  canvas.width=size;canvas.height=size*1.25;
  const c=canvas.getContext('2d'),rand=rng(972);
  c.scale(size/512,size/512);
  const bg=c.createLinearGradient(48,0,380,640);
  bg.addColorStop(0,colors[1]);bg.addColorStop(.46,colors[0]);bg.addColorStop(1,colors[1]);
  c.fillStyle=bg;c.fillRect(0,0,512,640);
  c.fillStyle=colors[2];c.globalAlpha=.15;
  for(let i=0;i<30;i++){
    const a=i*PI/15;
    c.beginPath();c.moveTo(270,353);
    for(const b of [a,a+.07])c.lineTo(270+840*sin(b),353+840*cos(b));
    c.fill();
  }
  c.globalAlpha=1;
  for(const [y,color] of [[520,colors[2]],[534,colors[0]],[550,colors[1]]]){
    c.fillStyle=color;c.beginPath();c.moveTo(-5,y);
    c.bezierCurveTo(160,y-150,320,y+75,520,y-90);
    c.lineTo(520,650);c.lineTo(-5,650);c.fill();
  }
  function crisp(x,y,angle,scale){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
    c.beginPath();c.moveTo(-122,-42);
    c.bezierCurveTo(-80,-102,-58,-78,13,-40);
    c.bezierCurveTo(78,-8,108,-44,126,-25);
    c.bezierCurveTo(154,1,64,105,-26,78);
    c.bezierCurveTo(-102,58,-144,-11,-122,-42);
    const col=c.createLinearGradient(-48,62,27,-53);
    for(const [v,t] of [[0,'#b35a00'],[.22,'#f3a41b'],[.49,'#ffda52'],[.77,'#fff3ac'],[1,'#ffb333']])col.addColorStop(v,t);
    c.fillStyle=col;c.shadowColor='#4d210492';c.shadowBlur=12;c.shadowOffsetY=8;c.fill();
    c.shadowColor='transparent';c.strokeStyle='#fff4ab';c.lineWidth=3;c.stroke();
    c.clip();
    for(let j=0;j<650;j++){
      c.fillStyle=j%3?'#ad550031':'#fffde997';
      c.beginPath();c.arc(rand()*270-135,rand()*180-90,.4+rand()*2.5,0,PI*2);c.fill();
    }
    c.restore();
  }
  if(outer){
    // Wrap the print around the torn opening. No badge, wordmark or type.
    for(const [y,ink] of [[498,'#ffe575'],[501,'#fff5b2'],[506,'#ef8415'],[508,'#df3715'],[518,'#ff9f09'],[520,'#ffe75b']]){
      c.fillStyle=ink;c.beginPath();c.moveTo(-1,y+25);
      c.bezierCurveTo(140,y+109,338,y-40,515,y+34);
      c.lineTo(515,650);c.lineTo(-1,650);c.fill();
    }
    for(const [x,y,rot,s] of [[68,145,.7,.48],[456,220,-.7,.54],[56,350,-.6,.46],[110,433,.4,.38],[406,418,-.35,.54],
      [307,543,-.36,.29],[349,516,-.72,.24],[201,531,.5,.3],[175,558,.4,.31],[259,96,.12,.6]])crisp(x,y,rot,s);
    for(let i=0;i<530;i++){
      c.save();c.translate(rand()*512,rand()*640);c.rotate(rand()*6);
      c.fillStyle=i%7?'#fffee1ad':'#648821';c.fillRect(0,0,rand()*2,rand()*2.6);c.restore();
    }
  }else{
    crisp(256,405,.24,1.21);crisp(325,320,-.44,1.03);crisp(192,280,.47,1.12);crisp(320,160,-.45,.66);
    for(let i=0;i<80;i++){
      const a=rand()*PI*2,r=152+rand()*68;
      c.save();c.translate(256+r*sin(a),307+r*cos(a));c.rotate(a*5);
      c.fillStyle=i%4?'#fffadc':'#5e8621';c.fillRect(0,0,2+rand()*5,2+rand()*6);c.restore();
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.wrapS=T.RepeatWrapping;
  return map;
}

export function wrapperPrint(tier){
  return print(['#ffdc19','#f98100','#fffcd0'],tier,true);
}

// A closed pillow with tapered shoulders, welded ribs, pinched corners and
// short diagonal tension folds. Local Y is the length of each package.
function pouch(n){
  const positions=[],uv=[],color=[],index=[];
  const rows=n<=8?[0,.055,.21,.5,.79,.945,1]:[0,.012,.025,.04,.053,...Array.from({length:n+1},(_,i)=>.065+.87*i/n),.947,.96,.975,.988,1];
  for(const side of [1,-1]){
    for(const [j,v] of rows.entries()){
      for(let i=0;i<=n;i++){
        const u=i/n,x=u*2-1,near=Math.min(v,1-v);
        const f=Math.max(0,Math.min(1,(near-.05)*2.25));
        const swell=(1-x*x)**.55*Math.sin(f*PI*.5)**.55;
        const crimp=near<=.054;
        const wrinkle=sin(31*x+5*v)+.46*sin(53*x+15*v)+.25*sin(18*x-22*v);
        const z=.44*swell+.032*(1-.85*swell)*wrinkle*(1-x*x)+.026*cos(23*v+6*x)*swell;
        const y=2.56*(v-.5)+(near===0?(i%2?.014:-.014):.012*sin(6*x));
        positions.push(x*(.98-.14*sin(v*PI)),y,
          .046*wrinkle*(1-f)+side*(crimp?(.009+(j%2)*.009)*(1-x**12):Math.max(0,z)));
        uv.push(u,v);
        const b=(crimp?.42+(j%2)*.26:.54+.45*swell+.037*wrinkle);
        color.push(b,b,b);
        const k=positions.length/3-1,l=k-n-1;
        if(i&&j)index.push(...(side===1?[l-1,l,k,l-1,k,k-1]:[l-1,k,l,l-1,k-1,k]));
      }
    }
  }
  const count=positions.length/6;
  for(let i=0;i<=n;i++){
    for(const k of [i,rows.length*(n+1)-1-i]){
      if(i){const l=k<n+1?k-1:k+1;index.push(k,l,k+count,k+count,l,l+count);}
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setIndex(index);g.computeVertexNormals();return g;
}
function tube(n){
  const g=new T.CylinderGeometry(.548,.548,2.53,n,1,true);
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,.5+2*uv.getX(i));
  return g;
}
function rim(n){
  const points=n<=16?[[0,-1.25],[.563,-1.25],[.54,-1.19],[.54,1.17],[.58,1.2],[.58,1.3],[.49,1.28],[0,1.28]]:
    [[0,-1.25],[.49,-1.25],[.5,-1.28],[.55,-1.28],[.562,-1.26],[.562,-1.21],[.544,-1.2],
    [.54,1.16],[.574,1.17],[.578,1.195],[.566,1.21],[.58,1.23],[.58,1.29],[.566,1.315],
    [.525,1.32],[.5,1.283],[.46,1.28],[.447,1.29],[.42,1.28],[0,1.28]];
  return new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),n);
}

// Test both packages' local axes so cans don't slice through their
// neighbours. Only the thin crimped ends of a pouch may overlap slightly.
function overlaps(a,b){
  const x=b.x-a.x,z=b.z-a.z;
  if(x*x+z*z>16)return false;
  const c=Math.abs(a.u*b.u+a.v*b.v),s=Math.abs(a.u*b.v-a.v*b.u);
  return Math.abs(x*a.u-z*a.v)<a.w+b.w*c+b.h*s &&
    Math.abs(z*a.u+x*a.v)<a.h+b.h*c+b.w*s &&
    Math.abs(x*b.u-z*b.v)<b.w+a.w*c+a.h*s &&
    Math.abs(z*b.u+x*b.v)<b.h+a.h*c+a.w*s;
}

export function packs(tier){
  const group=new T.Group(),low=tier==='low',high=tier==='high',rand=rng(673);
  const n=low?12:high?32:20;
  const coarse=low?4:high?8:6;
  const models=[[pouch(n),tube(n),rim(n)],[pouch(coarse),tube(coarse*2),rim(coarse*2)]],rows=[];
  const totals=[0,0];
  const add=(type,tint,x,y,z,s,yaw,lean,roll,shade=1,detail=0)=>{
    const m=new T.Object3D();
    m.position.set(x,y,z);m.rotation.set(lean,yaw,roll,'YXZ');m.scale.setScalar(s);
    m.updateMatrix();rows.push({type,tint,matrix:m.matrix,shade,detail});totals[type]++;
  };
  // A loose bank of packs rests against the liner. The centre remains clear
  // of tall objects, even looking across the opening at an oblique angle.
  for(let i=0;i<26;i++){
    const a=.65+i*(2*PI-1.3)/25;
    const [x,z]=bagPoint(Math.round(a*opening.segments/(2*PI)),.919+rand()*.048);
    const type=i%3===1||i%7===0?1:0;
    const s=(.97+rand()*1.14)*(1.16-.22*cos(a))*(i%5===2?.67:1);
    add(type,[0,1,2,0,3,4,1,5,0,2,3][i%11],x,s*(.03+rand()*.5),z,s,
      Math.atan2(-x,-z)+rand()*.65-.325,-.27+rand()*.82,(rand()-.5)*(i%4===3?3.1:1.5));
  }
  // Foreground accents. Positions and colours are fixed
  // across quality switches, independent of game or encounter randomness.
  add(0,0,-7.1,.38,-10.8,1.49,.35,-.18,.26);
  add(1,1,-6.1,.24,-8.5,1.09,2.43,1.34,.24);
  add(1,2,7.5,.63,-11.8,1.68,-.35,-.16,-.37);
  add(0,3,6.7,.17,-9.1,1.22,-.9,.74,.58);
  // A loose top layer over staggered rows of darker packets seen
  // through the gaps. All placements are visual, independent of the cast.
  const placed=[];
  for(let i=0;i<6200;i++){
    const x=36*rand()-18,z=-2-42*rand();
    if(!inBag(x,z,.97))continue;
    const type=rand()<.44?1:0,yaw=rand()*PI*2;
    const size=(.69+.43*Math.min(1,-z/22))*(1.09+rand()*.22-.41*i/6200);
    const box={x,z,u:cos(yaw),v:sin(yaw),w:size*(type?.566:.84),h:size*(type?1.28:1.12)};
    if(placed.some(p=>overlaps(box,p)))continue;
    placed.push(box);
    const lean=(rand()-.46)*.52;
    const tint=rand()<.25?0:Math.floor(rand()*palette.length);
    const y=-size*((type?.55:.43)+.45*Math.abs(lean))+.24*(rand()-.5);
    add(type,tint,x,y,z,size,yaw,lean-PI/2,0,.65+rand()*.31,z<-12?1:0);
  }
  for(let z=-2.55;z>-45;z-=1.85){
    for(let x=-18+rand();x<18;x+=1.28){
      if(!inBag(x,z,.99))continue;
      const type=rand()<.34?1:0;
      add(type,Math.floor(rand()*palette.length),x,-1.53+rand()*.13,z,.82+rand()*.17,
        rand()*PI*2,rand()*.23-1.65,0,.22+rand()*.16,1);
    }
  }
  const metal=low?new T.MeshPhongMaterial({color:0xe5e7e0,shininess:55}):
    new T.MeshStandardMaterial({color:0xe2e1dc,metalness:.62,roughness:.27});
  const prints=palette.map(colors=>print(colors,tier));
  for(let kind=0;kind<3;kind++)for(let i=0;i<(kind===2?1:palette.length);i++){
    const items=rows.filter(r=>kind===2?r.type===1:r.type===kind&&r.tint===i);
    if(!items.length)continue;
    const params={map:prints[i],vertexColors:kind===0,side:T.DoubleSide};
    const mat=kind===2?metal:low?new T.MeshPhongMaterial({...params,shininess:38,specular:0x443628}):
      new T.MeshStandardMaterial({...params,roughness:kind===0?.31:.39,metalness:kind===0?.18:.11});
    for(const [detail,geometry] of models.entries()){
      const batch=items.filter(r=>r.detail===detail);
      if(!batch.length)continue;
      const mesh=new T.InstancedMesh(geometry[kind],mat,batch.length);
      mesh.name=['sachet','potato-tube','rolled-rims'][kind];
      const color=new T.Color();
      batch.forEach((item,k)=>{
        mesh.setMatrixAt(k,item.matrix);
        mesh.setColorAt(k,color.setScalar(item.shade));
      });
      mesh.receiveShadow=true;mesh.castShadow=!low;
      group.add(mesh);
    }
  }
  group.userData.counts={pouches:totals[0],tubes:totals[1]};
  return group;
}
