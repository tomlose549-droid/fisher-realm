import {Color} from '../vendor/three.module.js';

const tau=Math.PI*2;
const radial=([x,y,z],a,d,h)=>[x+Math.cos(a)*d,y+h,z+Math.sin(a)*d];

// One indexed surface per plant template. Leaves and stems share the same
// displacement at each junction, with the roots anchored in the substrate.
export function plantGeometry(type,random,detail){
  const positions=[],colors=[],motion=[],indices=[];
  const high=detail>.8,low=detail<.6;
  function vertex([x,y,z],color,shade){
    positions.push(x,y,z);
    colors.push(color.r*shade,color.g*shade,color.b*shade);
    motion.push(x*6+y*2.5,y*y*1.35);
    return positions.length/3-1;
  }
  function join(k,stride){
    indices.push(k-stride-1,k-1,k,k,k-stride,k-stride-1);
  }
  function stalk(path,radius,tint){
    const sides=low?3:5,steps=low?5:9;
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=path(t);
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides;
        const k=vertex(radial(p,a,radius*(1-.4*t),0),tint,(.24+.7*t)*(.78+.22*Math.sin(a)));
        if(i&&j)join(k,sides+1);
      }
    }
  }
  // A folded blade with a light midrib and independently turning edges.
  function blade(steps,color,profile){
    for(let i=0;i<=steps;i++){
      const [p,angle,width,light,roll]=profile(i/steps);
      for(let side=-1;side<=1;side++){
        const fold=side && p[1]>0 ? side*Math.sin(roll)-.26 : 0;
        const q=radial(p,angle,width*side*Math.cos(roll),width*fold);
        const k=vertex(q,color,light*(side===0?1.2:side===1?.65:.89));
        if(i&&side!==-1)join(k,3);
      }
    }
  }
  if(type==='anubias'){
    // Young leaves stand upright in the centre. Mature blades spread out
    // from the rhizome, with a raised midrib and rippled, rolled margins.
    const n=low?13:19,rows=high?18:12,cols=low?6:10;
    for(let i=0;i<n;i++){
      const a=i*2.4+.63,f=Math.sqrt(i/n),h=.178-.132*f+.029*random();
      const path=t=>radial([0,h*t,0],a,.074*f*(.22+.78*t*t),0);
      stalk(path,.004,new Color(0x79b748));
      const base=path(1),width=.04+.018*random(),roll=random()-.5;
      const green=new Color(0x197142).lerp(new Color(0x9ed943),.66*(1-f)+.26*random());
      for(let j=0;j<=rows;j++){
        const t=j/rows,w=width*Math.sin(Math.PI*t)**.65*(1.17-.4*t);
        const axis=radial(base,a,(.068+.074*f)*t,(.118-.148*f)*t+.045*Math.sin(t*Math.PI));
        for(let l=0;l<=cols;l++){
          const u=2*l/cols-1,ripple=Math.sin(t*27+u*2+i);
          const side=w*u*(1+.065*ripple),vein=Math.cos(37*t-5*Math.abs(u));
          const p=radial(axis,a+tau/4,side,side*roll+w*u*u*(.16*ripple-.36)+w*.035*vein);
          const k=vertex(p,green,(.64+.44*t+.16*u+.088*vein)*(u===0?1.53:1));
          if(j&&l)join(k,cols+1);
        }
      }
    }
  }else if(type==='tigerLotus'){
    // Leave the sinus open behind the petiole. Each pad has its own
    // radial veins, copper highlights and irregular wine-red markings.
    const n=low?8:11,sectors=high?48:low?24:36,rings=low?5:8;
    for(let i=0;i<n;i++){
      const a=i*2.4+.15,f=Math.sqrt(i/n),h=.364-.288*f*f+random()*.042;
      const path=t=>radial(radial([0,h*t,0],a,.169*f*(.1+.9*t),0),a+tau/4,.024*Math.sin(Math.PI*t),0);
      stalk(path,.0036,new Color(0xbc683c));
      const base=path(1),r=.074+.022*random(),roll=.064*(random()-.5),tilt=.032+.026*Math.cos(4*i);
      const red=new Color(0x9d2636).lerp(new Color(0xf69141),random()*.73);
      const wine=new Color(0x651339),tone=new Color();
      for(let j=0;j<=sectors;j++){
        const b=(2*j/sectors-1)*(Math.PI-.16),u=Math.cos(b),v=Math.sin(b);
        for(let l=0;l<=rings;l++){
          const t=l/rings,d=r*t*(.96+.04*Math.sin(7*b+i));
          const p=radial(radial(base,a,d*u,tilt*t*u),a+tau/4,d*v,
            .014*t*t+.009*t*Math.sin(5*b+i)+roll*t*v);
          const spots=Math.sin(11*t*u+i)*Math.cos(14*t*v)+.38*Math.sin(20*t*v+i);
          tone.copy(red).lerp(wine,Math.max(0,Math.min(.82,spots*1.6-.58)));
          const k=vertex(p,tone,(.89+.22*Math.sin(a+b)+.33*(j%(sectors/12)===0)+.2*(1-t))*(1-.34*f*f));
          if(j&&l)join(k,rings+1);
        }
      }
    }
  }else if(type==='pennywort'){
    // Tilted, shallow cups with scalloped rims and spokes radiating from the petiole.
    const n=low?12:17,sectors=high?40:20;
    for(let i=0;i<n;i++){
      const a=i*2.4+.4,f=Math.sqrt(i/n),h=.216-.148*f*f+.053*random();
      const size=.045+.024*random(),tilt=.34+.48*random();
      const curve=t=>radial(radial([0,h*t,0],a,.15*f*(.38+.62*t),0),a+1.57,.018*Math.sin(t*4),0);
      stalk(curve,.0033,new Color(0x80b845));
      const center=curve(1),green=new Color(0x2e9b54).lerp(new Color(0xabe043),random()*.65+.25*(1-f));
      for(let j=0;j<=sectors;j++){
        const b=tau*j/sectors,r=size*(.965+.035*Math.cos(10*b));
        for(const t of [0,.2,.72,1]){
          const u=r*t*Math.cos(b),v=r*t*Math.sin(b);
          const p=radial(radial(center,a,u*Math.cos(tilt),-u*Math.sin(tilt)),a+tau/4,v,
            r*(t*.32-t*t*.16+.04*t*Math.cos(5*b)));
          const k=vertex(p,green,(.83+.19*Math.sin(b+a)+.27*(j%(sectors/10)===0?1:0)+.44*(1-t)**4)*(1-.43*f*f));
          if(j&&t)join(k,4);
        }
      }
    }
  }else if(type==='corkscrew'){
    const n=low?10:15;
    for(let i=0;i<n;i++){
      const a=i*2.4,f=Math.sqrt(i/n),h=.655-.32*f*f+.032*random();
      const twist=(1.1+.85*random())*tau,w=.011+.013*random();
      const tint=new Color(0x168774).lerp(new Color(0x8ee951),random());
      blade(Math.ceil(13+17*detail),tint,t=>{
        const b=a+t*twist;
        const axis=radial([0,h*t,0],a,f*(.03+.105*t*t),0);
        const p=radial(axis,b,(.009+.032*t)*Math.sin(2.25*t),0);
        return [p,b+tau/4,w*(.35+.65*Math.sin(t*2.8))*(1-t**9),(.17+t)*(.83+.19*Math.cos(b)),.22*Math.sin(b)];
      });
    }
  }else if(type==='rotala'||type==='cabomba'){
    const red=type==='rotala',n=red?8:5;
    for(let i=0;i<n;i++){
      const a=i*2.4+.6,f=Math.sqrt(i/n),h=(red?.462:.41)-.19*f*f+.024*random();
      const curve=t=>radial(radial([0,h*t,0],a,f*(.035+.105*t),0),a+tau/4,.026*Math.sin(5*t+a),0);
      stalk(curve,red?.004:.003,new Color(red?0xc06841:0x8ac83d));
      const levels=red?11:low?6:9;
      for(let j=0;j<levels;j++){
        const v=j/(levels-1),p=curve(.1+.9*(1-(1-v)**1.34));
        const b=a+j*1.61,light=(.3+.69*v)*(.83+.27*random());
        if(red){
          const color=new Color(0x82243f).lerp(new Color(0xff7149),v**1.3);
          for(const side of [0,Math.PI]){
            const length=(.056+.026*random())*(1-.68*v**5);
            blade(low?4:6,color,t=>[
              radial(p,b+side,t*length,t*(.018+.026*v)+.015*Math.sin(Math.PI*t)),
              b+side+tau/4,.016*(1-.52*v**5)*Math.sin(Math.PI*t)**.76,light*(.6+.58*t),.42*Math.cos(b+t)
            ]);
          }
        }else{
          // Opposed fans of fine, forked leaves, rotated at each stem node.
          const green=new Color(0x269964).lerp(new Color(0xbfe844),v*.9);
          const rays=low?5:8,length=.083*(1-.43*v**6);
          for(const side of [0,Math.PI])for(let l=0;l<rays;l++){
            const angle=b+side+2.64*(l/(rays-1)-.5);
            const d=length*(.83+.17*Math.cos(l*2));
            const fork=radial(p,angle,d*.54,.017);
            const k=vertex(radial(p,angle+tau/4,-.004,0),green,light*.54);
            vertex(radial(p,angle+tau/4,.004,0),green,light*.76);
            for(const sign of [-1,0,1])vertex(radial(fork,angle+tau/4,sign*.006,.002*sign),green,light*(1+.19*sign));
            for(const sign of [-1,1]){
              const tip=radial(fork,angle+sign*.23,d*.46,.014+.021*v+.009*Math.sin(l+sign));
              vertex(tip,green,light*1.27);
            }
            indices.push(k,k+1,k+3,k,k+3,k+2,k+1,k+4,k+3,k+2,k+3,k+5,k+3,k+4,k+6);
          }
        }
      }
    }
  }
  return {positions,colors,motion,indices};
}
