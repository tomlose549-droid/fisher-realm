import {Color} from '../vendor/three.module.js';

const tau=Math.PI*2;
const radial=([x,y,z],a,r,h=0)=>[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r];

// One indexed mesh per template. The common foliage shader bends these
// vertices in the current, keeping each holdfast and pedal disc stationary.
export function reefGeometry(type,random,detail){
  const positions=[],colors=[],motion=[],indices=[];
  const kelp=type==='giantKelp',low=detail<.6,high=detail>.8;
  function vertex([x,y,z],c,shade){
    positions.push(x,y,z);
    colors.push(c.r*shade,c.g*shade,c.b*shade);
    if(kelp)motion.push(5*y+3*x,.84*y*y);
    else motion.push(x*14+z*6+y*9,Math.max(0,y-.05)*2.35);
    return positions.length/3-1;
  }
  function stitch(k,stride){
    indices.push(k-stride-1,k-1,k,k,k-stride,k-stride-1);
  }
  // Each row gives a centre, radius, pigment and brightness. Round stems,
  // bulbs and tentacles use the same smoothly shaded cross sections.
  function tube(rows,sides){
    for(const [i,[center,radius,tint,light]] of rows.entries()){
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides,dot=Math.sin(a-.62);
        const k=vertex(radial(center,a,radius),tint,light*(.74+.27*dot+.32*Math.max(0,dot)**12));
        if(i&&j)stitch(k,sides+1);
      }
    }
  }
  if(kelp){
    const stem=new Color(0xa59633),gold=new Color(0xeabe4c);
    const blades=low?10:high?17:14,steps=low?8:high?16:12;
    for(const [i,height] of [1,.72,.52].entries()){
      const a=i*2.42-.24;
      const path=t=>radial([.031*Math.sin(t*8+i)*t,height*t,.013*Math.sin(t*10)*t],
        a,(i?.062:.025)*(.25+.75*t),0);
      // Sample stalk and blade origins on the same rings to avoid floating
      // leaves at low detail. Keep the terminal blade at exactly one unit.
      const rows=[];
      for(let j=0;j<=blades;j++){
        const t=j/blades,p=path(.89*t);
        rows.push([p,.005-.003*t,stem,.34+.73*t]);
        if(!j)continue;
        const dir=a+j*2.52,phase=random()*tau;
        const length=j===blades?.11*height:Math.min((.105+.073*random())*Math.sqrt(height),height*(.98-.89*t));
        const spread=(j===blades?.033:.063+.035*random())*(1-.21*t);
        const color=new Color(0x22562a).lerp(new Color(0xb6bb39),.06+.46*t+.31*random());
        const bulb=radial(p,dir,.006,.009);
        tube([[p,.0025,stem,.6],[bulb,.007,gold,.85],[radial(bulb,dir,.003,.009),.002,gold,1]],low?4:6);
        for(let m=0;m<=steps;m++){
          const v=m/steps,wave=phase+v*13;
          const tip=radial(bulb,dir,spread*Math.sin(v*2.2),v*(length-.009));
          const center=radial(tip,dir+tau/4,.013*Math.sin(v*Math.PI)*Math.sin(wave*.53));
          const width=(.001+.019*Math.sin(Math.PI*v)**.64)*(1+.19*Math.sin(wave*1.7));
          for(let side=-1;side<=1;side++){
            const point=radial(center,dir+.7*Math.sin(wave)+tau/4,width*side,
              width*side*.34*Math.cos(wave)*Math.sin(v*Math.PI));
            const k=vertex(point,color,(.34+.46*t+.27*v)*(side===0?1.27:.78+side*.23*Math.cos(wave)));
            if(m&&side!==-1)stitch(k,3);
          }
        }
      }
      tube(rows,low?4:7);
    }
  }else{
    const bubble=type==='bubbleTip',carpet=type==='mintCarpet';
    const base=new Color(bubble?0xa82755:carpet?0x087872:0x644091);
    const flesh=new Color(bubble?0xff6866:carpet?0x24d6a4:0xcca0fa);
    const tips=new Color(bubble?0xffcf89:carpet?0xc7ff66:0x84eaff);
    const disc=carpet?.14:.089,top=carpet?.038:.048;
    const origin=[0,0,0],at=y=>[0,y,0];
    tube([[origin,.079,base,.33],[at(.006),.092,base,.58],[at(.015),.095,base,.78],
      [at(top-.011),disc,base,1],[at(top),disc,flesh,.87],[at(top-.008),.034,base,1],
      [at(top),.021,tips,1],[at(top-.012),0,base,.45]],low?16:32);
    // Staggered concentric whorls around the open centre. The three profiles
    // have different lengths, densities, curvature and terminal shapes.
    const rings=carpet?4:3;
    for(let ring=0;ring<rings;ring++){
      const f=ring/(rings-1),count=Math.round((carpet?14+23*f:bubble?9+9*f:11+11*f)*(low?.72:1));
      for(let j=0;j<count;j++){
        const a=tau*(j+.35*random())/count+ring*2.4,phase=tau*random();
        const foot=radial(at(top-.012),a,.037+f*(disc-.041));
        const h=(carpet?.052+.013*Math.cos(6*a):bubble?.182-.106*f:.24-.089*f)*(.78+.22*random());
        const reach=(carpet?.024:bubble?.058:.065)*(.8+.25*random())*(.53+.47*f);
        const tint=flesh.clone().lerp(base,random()*.29);
        const rows=[],steps=carpet?5:low?7:high?12:9;
        for(let m=0;m<=steps;m++){
          const t=m/steps;
          const axis=radial(foot,a,reach*t,h*t);
          const center=radial(axis,a+tau/4,(carpet?.006:bubble?.012:.024)*t*Math.sin(phase+t*(bubble?4:8)));
          const r=carpet?.0105*(1-.3*t):bubble?.008+.011*Math.exp(-(((t-.83)/.14)**2)):.0085-.005*t;
          const pigment=tint.clone().lerp(tips,Math.max(0,(t-.66)/.34)**1.45);
          rows.push([center,r,pigment,.4+.87*t]);
          if(m===steps)rows.push([radial(center,a,0,r*.82),0,tips,1.42]);
        }
        tube(rows,low?4:carpet?5:high?8:6);
      }
    }
  }
  return {positions,colors,motion,indices};
}
