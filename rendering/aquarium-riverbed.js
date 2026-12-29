import * as T from '../vendor/three.module.js';

const tau=Math.PI*2;
const palette=(...colors)=>colors.map(c=>new T.Color(c));

// Author in centimetres. Soil contact, rock strata and bark ridges are baked
// into one indexed mesh per template, shared by every copy in the gallery.
export function riverbedGeometry(type,random,detail,width,depth,height){
  const pos=[],colors=[],indices=[],low=detail<.6,high=detail>.8;
  const moss=palette(0x556f28,0x809e3e,0x4b732f,0x729749);
  const gravel=palette(0x63564a,0x83817c,0xa28d72,0xc2b497,0x5d6664,0x82664d);
  function point(x,y,z,c,shade){
    pos.push(x,Math.max(0,y),z);
    colors.push(c.r*shade,c.g*shade,c.b*shade);
  }
  function surface(n,levels,at){
    for(let j=0;j<=levels;j++)for(let i=0;i<=n;i++){
      const k=pos.length/3,a=tau*(i%n)/n;
      at(a,j/levels,j);
      if(i&&j)indices.push(k-n-2,k-1,k,k,k-n-1,k-n-2);
    }
  }
  // Flatten the bottoms of the worn stones instead of balancing on a point.
  function stone(x,z,w,h,d,color,y=0,tilt=0){
    const seed=random()*tau,small=w<3.6,steps=small?(low?3:4):(low?5:8);
    surface(small?(low?5:7):high?16:11,steps,(a,t)=>{
      const v=t*Math.PI,r=Math.sin(v)*(1+.07*Math.sin(3*a+seed)+.04*Math.cos(5*a-v));
      const u=r*Math.cos(a),b=r*Math.sin(a),rise=.4-.6*Math.cos(v)+tilt*u;
      const fleck=.93+.07*Math.sin(14*b+7*u+seed)+.045*Math.cos(21*rise+seed);
      point(x+w*u,y+Math.max(0,h*rise),z+d*b,color,(.52+.54*rise)*fleck);
    });
  }
  function tuft(x,y,z,r){
    for(let i=0;i<(low?4:8);i++){
      const a=i*2.4,l=r*(.24+random()*.74),dx=l*Math.cos(a),dz=l*Math.sin(a);
      stone(x+dx,z+dz*.7,r*.53,r*(.28+random()*.4),r*.38,moss[i%4],y-.17*r);
    }
  }
  if(type==='dragonRidge'){
    const slate=palette(0x556169,0x70777a,0x394953,0x8b938e),calcite=new T.Color(0xc4c1af);
    function peak(x,z,w,d,h,lean,phase){
      const shade=slate[phase%4],tone=new T.Color();
      const levels=high?35:low?15:24;
      surface(high?26:16,levels,(a,t,j)=>{
        const facet=Math.sin(5*a+phase+.75*t)+.54*Math.cos(9*a-3*t);
        const step=1-.15*(t>.38)-.13*(t>.68)-.11*(t>.86);
        const r=step*(1-.37*t)*(1-t**14)**.42*(1+.18*facet+.053*Math.sin(j*4+phase+a*3));
        const u=Math.cos(a)*r,v=Math.sin(a)*r,strata=t+.11*u+.035*v+.014*facet;
        const vein=Math.max(0,1-Math.abs(Math.sin(strata*12+phase))/.25);
        tone.copy(shade).lerp(calcite,vein*.76);
        const light=(.66+.13*facet+.12*Math.sin(strata*24))*(.59+.7*t);
        point(x+w*u+lean*t,h*t*(1+.16*u+.036*Math.cos(4*a)*r),z+d*v,tone,light);
      });
    }
    peak(-6,-3,14,10,50,9,0);peak(-18,-1,9,8,32,7,1);
    peak(9,3,11,8,29,8,2);peak(21,-5,7,7,17,6,1);
    peak(-8,7,8,6,18,6,2);peak(-24,4,6,6,13,5,3);
    for(let i=0;i<21;i++){
      const x=random()*54-27,z=10+random()*4,r=1.3+random()*3.3;
      stone(x,z,r,r*(.65+random()),r*.84,slate[i%4]);
    }
    for(const p of [[-17,3,10,4],[-1,2,13,3.5],[16,2,10,4],[23,1,5,3]])tuft(...p);
  }else if(type==='tangledRoots'){
    const bark=palette(0x70422d,0x865236,0x5b372b);
    // Taper a fluted cross section along a bent spine. Branches start inside
    // their parent wood, and the tips of the lower roots return to the sand.
    function limb(path,r,end,phase=0){
      const axis=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
      const steps=path.length*(low?2:4),frames=axis.computeFrenetFrames(steps,false);
      const centers=axis.getSpacedPoints(steps),p=new T.Vector3();
      surface(r>3?(low?10:19):8,steps,(a,t,j)=>{
        const b=a+t*1.7+phase,furrow=Math.sin(5*b+.6*Math.sin(8*t))+Math.cos(8*b)*.42;
        const radius=t===1?0:(end+(r-end)*(1-t)**1.33)*(1+.14*furrow+.11*Math.sin(14*t+phase));
        p.copy(centers[j]).addScaledVector(frames.normals[j],radius*Math.cos(a))
          .addScaledVector(frames.binormals[j],-radius*Math.sin(a));
        point(p.x,p.y,p.z,bark[phase%3],(.69+furrow*.29)*(.65+.43*Math.min(1,p.y/13)));
      });
    }
    limb([[-6,1,0],[-10,13,1],[-5,21,0],[7,29,-2],[10,39,-4],[21,49,-6]],10,.28);
    limb([[-7,16,0],[-16,23,-2],[-23,25,-6],[-28,34,-8],[-35,37,-6]],5,.17,1);
    limb([[-21,25,-5],[-21,34,-3],[-16,41,-2],[-17,46,0]],2,.12,2);
    limb([[-5,21,0],[-3,29,3],[-6,35,7],[-4,45,9]],3,.12,2);
    limb([[6,29,-2],[15,30,4],[24,36,6],[35,37,4]],4,.2,1);
    limb([[23,35,6],[25,40,9],[30,44,10]],1.5,.12,0);
    limb([[10,39,-4],[8,44,-8],[10,51,-12]],2,.15,2);
    for(let i=0;i<10;i++){
      const a=i*2.4,dx=Math.cos(a)*(26+random()*10),dz=Math.sin(a)*(14+random()*6);
      const start=[-8,9+random()*7,0],fork=[dx*.63-3,5+random()*3,dz*.58];
      limb([start,[dx*.31-7,9,dz*.35+2],fork,[dx*.83,2,dz*.89],[dx,0,dz]],4+random()*2,.48,i);
      limb([fork,[fork[0]+3,3,fork[2]+1],[dx*.89+4,0,dz*.67+3]],1.65,.16,i+1);
    }
    for(const p of [[-14,20,1,3.2],[-11,19,3,3.7],[7,31,1,3],[10,31,3,2.6],[-8,10,7,4]])tuft(...p);
  }else{
    // A gravel bar: large embedded stones with scattered smaller cobbles.
    const outcrops=[[-17,-2,8,7,7],[-3,-4,11,12,9],[12,1,8,8,7],[22,-5,5,5,4],
      [-10,7,7,5,5],[4,8,6,4,5],[22,6,4,3,3],[-24,5,5,4,4]];
    for(const [i,s] of outcrops.entries())stone(...s,gravel[(i+1)%6],0,.16*Math.sin(i));
    for(let i=0;i<(low?50:95);i++){
      const a=i*2.4,r=.64+random()*.36,x=Math.cos(a)*r*29,z=Math.sin(a)*r*16;
      const k=.62+random()**2*2.7;
      stone(x,z,k,k*(.64+random()*.37),k*.78,gravel[i%6]);
    }
    for(const p of [[-18,1,5,3.7],[-12,1,1,3],[9,1,7,2.6],[17,1,-6,3.4]])tuft(...p);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  const size=geo.boundingBox.getSize(new T.Vector3()),center=geo.boundingBox.getCenter(new T.Vector3());
  geo.translate(-center.x,-geo.boundingBox.min.y,-center.z);
  geo.scale(width/size.x,height/size.y,depth/size.z);
  geo.computeVertexNormals();
  return geo;
}
