import * as T from '../../vendor/three.module.js';
import {ResourceScope} from '../resources.js';
import {grove,terrain} from './terrain.js';
import {rng,classic,classicElevation as elevation,MAP} from './config.js';
import {models,local,station} from './classic-models.js';
import {makeTide} from './classic-water.js';

const V=T.Vector3,TAU=2*Math.PI;
const offset=(p,a,d,h)=>new V(p.x+Math.sin(a)*d,p.y+h,p.z+Math.cos(a)*d);
const {riverBank}=classic;
const ground=(x,z,buried=0)=>new V(x,elevation(x,z)-buried,z);
const fromSeat=p=>Math.hypot(p.x-MAP.spawn.position[0],p.z-MAP.spawn.position[2]);

function banks(scope){
  // Tile mottled sand and fine grains on the existing bank UVs. No image request.
  const noise=rng(40),size=128,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=TAU*x/size,b=TAU*y/size;
    const value=179+34*noise()+17*Math.sin(a*3+Math.cos(5*b))+14*Math.sin(7*b-a)+13*Math.cos(10*a+3*b)+10*Math.cos(21*b+8*a);
    pixels.set([value,value,value,255],4*(x+y*size));
  }
  const grain=scope.own(new T.DataTexture(pixels,size,size));
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.magFilter=T.LinearFilter;
  grain.minFilter=T.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
  const mud=scope.own(new T.MeshStandardMaterial({color:0xae957f,roughness:1,map:grain}));
  const bank=terrain(scope,mud,true);
  for(const mesh of bank.children){
    const {position:p,color:c}=mesh.geometry.attributes;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      const shade=.56+.18*Math.sin(2.3*x+z)*Math.sin(z*3.8)+.27*Math.cos(z*.74+x*.83);
      const gap=T.MathUtils.smoothstep(Math.hypot(x-9,z-24),.45,3.2);
      const f=(1-gap)*.97+gap*shade;
      c.setXYZ(i,c.getX(i)*f,c.getY(i)*f,c.getZ(i)*f);
    }
  }
  return bank;
}

function mangroves({stick,add}){
  const r=rng(8314),pick=items=>items[Math.floor(r()*items.length)];
  const bark=[0x5c5245,0x685d4c,0x675849,0x756957,0x4e483e];
  const greens=[0x597a39,0x43692f,0x728e41,0x688938,0x839d49,0x38613b];
  const under=[0x234633,0x395830,0x405b31,0x526b36];
  const leaf=(p,a,l,c,tilt=.04)=>add('leaf',p,[l*.43,l*.82,l],c,[tilt,a,(r()-.5)*.64]);
  function tuft(p,a,size){
    for(let i=0;i<6;i++)leaf(p,a+i*2.4,size*(.5+.6*r()),pick(greens),r()*.75-.48);
  }
  function cluster(p,size,near,dark=false){
    const palette=dark?under:greens;
    add(near?'crown':'bough',p,[size*1.3,size*.77,size],pick(palette),[r()*.32,r()*TAU,r()*.29]);
    if(!near)return;
    for(let j=0;j<5;j++){
      const a=j*1.26+r()*.52,w=size*(.37+r()*.37);
      const bud=offset(p,a,size*.87,size*(r()-.46)*.87);
      add('bough',bud,[w,w*.74,w*1.13],pick(palette),[r(),a,r()]);
      if(fromSeat(bud)<19)add('spray',offset(bud,a,w*.5,-w*.28),[w,w,w],pick(greens),[r()-.3,a,0]);
    }
  }
  function roots(base,s,hero){
    const count=hero?17:7;
    for(let k=0;k<count;k++){
      const a=-s*Math.PI/2+(r()-.5)*4.9;
      const length=(hero?1.45:.85)*(.65+r()*1.55);
      const start=offset(base,a,.05,.31+r()*(hero?1.66:1.08));
      const knee=offset(base,a,length*.59,.35+(start.y-base.y)*.38);
      const toe=offset(base,a+.12,length,0);toe.y=Math.max(-.24,elevation(toe.x,toe.z)-.13);
      if(fromSeat(toe)<1.85||fromSeat(knee)<1.25)continue;
      const mid=knee.clone().lerp(toe,.61);mid.y+=.12;
      const c=pick(bark),w=(.038+r()*.066)*(hero?1:.74);
      stick(start,knee,w,c);stick(knee,mid,w*.79,c);stick(mid,toe,w*.6,c,'stem');
      if(hero||k%3===0){
        const fork=offset(knee,a+.76,length*.36,0);
        fork.y=Math.max(-.22,elevation(fork.x,fork.z)-.1);
        stick(knee,fork,w*.51,0x493b32,'stem');
      }
    }
  }
  let trees=0;
  const sites=grove(classic).filter(([x,z])=>fromSeat({x,z})<62),fringe=[];
  for(const [z,s,h] of [[18.1,1,8.3],[16.4,-1,10.2],[17.5,-1,8.4],[25.85,1,7.4]]){
    sites.push([riverBank(z,s)+s*.24,z,h,1.12,true]);
  }
  for(const [x,z,h,width,hero] of sites){
    const base=ground(x,z),dist=fromSeat(base),s=x>riverBank(z,1)-.1?1:-1;
    const near=dist<23,edge=Math.abs(x-riverBank(z,s))<3.5;
    if(!hero&&dist<4.6)continue;
    trees++;
    const color=pick(bark),w=(.135+h*.011)*width,a=TAU*r();
    const join=offset(base,a,h*.055,h*.35);
    const crown=offset(join,a+.6,h*.08,h*.49);
    if(edge&&dist<33&&dist>5)fringe.push({base,join,s});
    stick(ground(x,z,.18),join,w*1.27,color);
    stick(join,crown,w,color);
    cluster(crown,h*.34,near);
    if(edge&&dist<30)roots(base,s,hero);
    if(dist>31)continue;
    for(let i=0;i<4;i++){
      const dir=a+1.57*i;
      const b=base.clone().lerp(join,.52+.47*r());
      const joint=offset(b,dir,h*(.1+.08*r()),h*.13);
      const end=offset(joint,dir+.37,h*.13,h*(.07+.17*r()));
      stick(b,joint,w*.74,color);stick(joint,end,w*.57,color,'stem');
      cluster(end,h*(.135+.09*r()),near,i===0);
    }
  }
  // Recessed thickets keep the creek dense without hiding the exposed prop roots.
  for(let j=0;j<255;j++){
    const z=-23+r()*88,s=j%2?1:-1,x=riverBank(z,s)+s*(2.1+r()*6.6);
    const p=ground(x,z);
    if(fromSeat(p)<5.3)continue;
    const size=1.08+r()*1.6;
    p.y+=size*.54;
    cluster(p,size,fromSeat(p)<23,true);
  }
  for(let j=0;j<95;j++){
    const z=-6+r()*45,s=j%2?1:-1,x=riverBank(z,s)+s*(.76+r()*1.7);
    const p=ground(x,z);
    if(fromSeat(p)<5.6)continue;
    const size=.38+r()*.93;
    p.y+=size*.44;
    cluster(p,size,fromSeat(p)<19,true);
  }
  // Layer smaller shrubs in front of the closed canopy on the far bend.
  for(let j=0;j<64;j++){
    const z=-30+r()*35,x=riverBank(z,-1)-r()*8;
    const p=ground(x,z);
    p.y+=2.1+r()*4.3;
    add('crown',p,[3.1,2.6,3.2],pick(greens),[r(),r()*TAU,r()]);
  }
  const scrub=rng(3145);
  for(let i=0;i<95;i++){
    const z=-16+scrub()*30,p=ground(riverBank(z,-1)-.35-scrub()*.95,z);
    const size=.46+scrub()*.74;
    p.y+=size*.54;
    add('crown',p,[size,size*.85,size],under[i%4],[scrub(),i*2.4,scrub()]);
    for(let j=0;j<3;j++){
      const bud=offset(p,1.1+scrub(),size*.65,(scrub()-.26)*size);
      add('spray',bud,[size,size,size],greens[(i+j)%6],[scrub()*.6,2.4*j,0]);
    }
  }
  // Low spreading branches lean over the tide, with finer leaf silhouettes at their tips.
  for(const [z,s] of [[18.1,1],[17.5,-1],[16.4,-1],[14,1],[10,-1],[4,-1],[8,1],[20,-1]]){
    const trunk=fringe.filter(t=>t.s===s).sort((a,b)=>Math.abs(a.base.z-z)-Math.abs(b.base.z-z))[0];
    if(!trunk)continue;
    for(let j=0;j<9;j++){
      const start=trunk.base.clone().lerp(trunk.join,.58+.42*r());
      const end=offset(start,-s*1.57+(r()-.5)*3,1.1+r()*1.65,-.35-r()*.92);
      stick(start,end,.037,pick(bark),'stem');
      for(let k=0;k<6;k++){
        const a=k*2.4,p=start.clone().lerp(end,.4+k*.12),length=.25+r()*.46;
        const bud=offset(p,a,length,r()*.36-.17);
        stick(p,bud,.015,0x544431,'stem');
        add('spray',bud,[.48,.58,.49],pick(greens),[.3*r(),a,.44-r()]);
      }
    }
  }
  // Near left: a branch from the bank reaches out over a mostly submerged log.
  const left=ground(riverBank(25.85,1)+.24,25.85,0);
  const bend=local(-2.16,1.22,.89),tip=local(-1.77,2.14,1.11);
  stick(left,bend,.082,0x504333);stick(bend,tip,.056,0x554530,'stem');
  for(let i=1;i<=6;i++){
    const p=bend.clone().lerp(tip,i/6),end=offset(p,r()*TAU,.38,.06+r()*.31);
    stick(p,end,.017,0x645337,'stem');tuft(end,r()*TAU,.26);
  }
  const elbow=local(-1.36,1.59,.49);
  stick(left,elbow,.104,0x47392f);
  for(let i=0;i<7;i++){
    const stem=offset(elbow,i*2.4,.37,.27+r()*.38);
    stick(elbow,stem,.025,0x47392f,'stem');tuft(stem,i*2.4,.34);
  }
  return trees;
}

function shoreline({add,stick}){
  const r=rng(4994),grass=[0x64732a,0x839342,0x305832,0x58662c,0x93843e,0xb4a957];
  function blades(p,h,count){
    for(let k=0;k<count;k++){
      const l=h*(.47+.54*r());
      add('leaf',p,[l*(.066+r()*.18),l*.56,l],grass[k%grass.length],[-r()*1.24,r()*TAU,r()-.5]);
    }
  }
  for(let i=0;i<420;i++){
    const z=7+r()*33,s=i%6?1:-1,p=ground(riverBank(z,s)+s*(.09+r()**2*2.7),z,.052);
    if(fromSeat(p)<2.45)continue;
    blades(p,.21+r()**2*.59,5);
  }
  for(let i=0;i<118;i++){
    const z=20.5+r()*5.35;
    const p=ground(riverBank(z,1)+.09+.31*r(),z,.044);
    blades(p,.085+r()*.29,5);
  }
  // Dry twigs, fallen leaves and flecks of gravel break up the bare patch.
  for(let i=0;i<395;i++){
    const z=20+r()*7,x=riverBank(z,1)+.08+r()*3.3;
    const p=ground(x,z,.013),size=.016+.081*r()**2;
    if(i%5===0){
      const end=offset(p,r()*TAU,size*4,0);
      end.y=elevation(end.x,end.z)+.006;p.y+=.026;
      stick(p,end,.006+r()*.009,0x604931,'stem');
    }else add('stone',p,[size,.012+r()*.029,size*.63],i%3?0x746452:0xb39869,[0,r()*TAU,.05]);
  }
  function driftwood(path,radius){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],w=radius*(1-(i-1)/path.length);
      stick(a,b,w,0x554635);
      for(let j=0;j<5;j++){
        const dir=r()*TAU,off=new V(Math.sin(dir),.72,Math.cos(dir)).normalize();
        stick(a.clone().addScaledVector(off,w*.88),b.clone().addScaledVector(off,w*.67),w*.105,j%2?0x897353:0x3e332a,'stem');
      }
    }
  }
  driftwood([local(-3.5,1.82,.21),local(-2.18,2.78,.086),local(-1.63,3.35,-.018),local(-.92,4.48,-.027),local(-.61,5.53,-.06)],.145);
  driftwood([ground(9.76,18.23),new V(8.6,.25,18.24),new V(7.14,.136,18.31),new V(6.03,-.082,17.74)],.184);
  driftwood([ground(-9.9,17.5),new V(-8.04,.28,18.95),new V(-7,.09,21.2),new V(-6.84,-.04,22.1)],.34);
}

export function createMap(parent,camera,renderer){
  const scope=new ResourceScope(),scene=new T.Group(),{background,fog}=parent;
  scene.name='map-bynoe-harbour';
  try{
    const sun=new T.DirectionalLight(0xfff2cf,2.03);
    sun.position.set(-26,42,12);
    scene.add(sun,new T.HemisphereLight(0xe5f4ff,0x968165,1.79),banks(scope));
    const batches=models(scope,scene);
    const treeCount=mangroves(batches);
    shoreline(batches);
    const stationProps=station(batches);
    const details=batches.finish();
    const tide=makeTide(scope,parent,camera,renderer,details);
    scene.add(tide.sheet);
    parent.background=new T.Color(0xb6d7f2);parent.fog=new T.Fog(0xb3ccc0,26,80);
    parent.add(scene);
    return {
      setQuality(){},renderReflection:tide.renderReflection,update:tide.update,
      getDiagnostics:()=>({backend:'classic',...stationProps,treeCount,waterMeshes:1,decorationColliders:0,disposed:scope.closed}),
      dispose(){
        if(scope.closed)return;
        scene.removeFromParent();scene.clear();scope.dispose();
        parent.background=background;parent.fog=fog;
      }
    };
  }catch(error){scope.dispose();throw error;}
}
