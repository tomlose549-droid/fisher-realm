import {residents} from './aquarium-stock.js';
import {sizes,shape,decorHeight,modelScale,isStone,stoneHeight,stonePile,supportLift} from './aquarium-layout.js';
import {sandHeight} from './aquarium-plots.js';

const {sin,cos,PI,hypot}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const turn=a=>Math.atan2(sin(a),cos(a));
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// Height of the suction disc in the Blender rig, measured from the body axis.
// A small overlap with the grain surface prevents daylight under the lip.
const discDepth=.0715;
const snout=.464;

// Fit the underside to the relief under the *fish*, not the highest point
// anywhere in its turning circle. Only sculpted beds need these samples.
function bedContact(sand,L,x,z,yaw){
  const c=cos(yaw)*L,s=sin(yaw)*L;
  const height=(f,w)=>sand(x-f*c+w*s,z+f*s+w*c);
  let pitch=clamp(Math.atan2(height(snout,0)-height(-.36,0),L*(snout+.36)),-.32,.32);
  const bank=clamp(Math.atan2(height(.18,-.18)-height(.18,.18),L*.36),-.22,.22);
  const cb=cos(bank),sb=sin(bank);
  let y,cp,sp;
  // Transform contact points by the same roll and pitch as the skinned rig.
  // The suction rim is elliptical. A point at its centre can miss a ridge.
  const support=(f,w,depth)=>{
    const down=depth*cb+w*sb;
    return height(f*cp+down*sp,w*cb-depth*sb)+L*(down*cp-f*sp);
  };
  // If the body lands first on a mound, tip the head down about the
  // supporting fin. Bound the correction on sharp steps in sculpted sand.
  for(let pass=0;pass<3;pass++){
    cp=cos(pitch);sp=sin(pitch);
    let lip=-Infinity;
    for(let i=0;i<8;i++){
      const a=i*PI/4;
      lip=Math.max(lip,support(snout+.026*cos(a),.037*sin(a),discDepth));
    }
    y=lip;
    let correction=0;
    for(let i=0;i<9;i++){
      const f=.4-i*.11,w=i<2?.07:i<6?.16:.025;
      const depth=i<2?.054:i<6?.066:.062;
      const h=Math.max(support(f,0,.061),support(f,w,depth),support(f,-w,depth));
      y=Math.max(y,h);
      correction=Math.max(correction,(h-lip)/(L*(snout-f)));
    }
    if(pass===2||correction<.001||pitch<=-.36)break;
    pitch=Math.max(-.36,pitch-Math.min(.145,correction));
  }
  return {y,pitch,bank};
}

// Work in the tank's local metres. Reserve the swept radius of a turning fish,
// including the tail fan. Obstacles are collected once, never per render frame.
export function habitat(tank,crests){
  const spec=residents[tank.resident.name],L=spec.length,bottom=!!spec.bottom;
  const {width,depth,circle,height}=sizes[tank.type],water=height*(tank.fill??100)/100;
  const radius=L*.55+.012,halfW=width/2-radius,halfD=depth/2-radius;
  const crown=L*(bottom?.34:.29)+.01,belly=bottom?L*discDepth:L*.25+.005;
  const uneven=!!(tank.sculpt||tank.levels);
  if(Math.min(halfW,halfD)<.016)return {error:'这条鱼在缸中无法转身，请换更大的鱼缸。'};
  const sand=(x,z)=>sandHeight(tank,x/width,z/depth);
  const obstacles=tank.items.map(o=>{
    const s=shape(o),stone=isStone(o);
    const h=stone?stonePile(o,tank.items).reduce((n,b)=>n+stoneHeight(b),0):
      decorHeight[o.type]*modelScale(o)+supportLift(o,tank.items);
    const crest=crests?.get(o.id);
    return {x:o.x,z:o.z,c:cos(o.yaw),s:sin(o.yaw),w:s.width/2,d:s.depth/2,circle:s.circle,
      perch:crest??(stone||o.type==='rock'||o.type==='wood'?o:null),top:crest?.y??sand(o.x,o.z)+h};
  });
  const perches=obstacles.filter(b=>b.perch);
  const inside=(x,z)=>circle?hypot(x,z)<=halfW:Math.abs(x)<=halfW&&Math.abs(z)<=halfD;
  function floor(x,z,extra=0){
    let y=sand(x,z),obstacle=null;
    const r=radius+extra;
    if(uneven){
      for(let k=1;k<=3;k++)for(let i=0;i<16;i++){
        const a=PI*i/8;
        y=Math.max(y,sand(x+cos(a)*r*k/3,z+sin(a)*r*k/3));
      }
    }
    for(const b of obstacles){
      const dx=x-b.x,dz=z-b.z;
      if(Math.abs(dx)>b.w+b.d+r||Math.abs(dz)>b.w+b.d+r)continue;
      const near=b.circle?hypot(dx,dz)<b.w+r:
        hypot(Math.max(0,Math.abs(dx*b.c-dz*b.s)-b.w),Math.max(0,Math.abs(dx*b.s+dz*b.c)-b.d))<r;
      if(near&&b.top>y){y=b.top;obstacle=b;}
    }
    return {y,obstacle};
  }
  const ceiling=water-crown;
  let start=null,best=Infinity;
  // Prefer clear foreground and a low bed. The bounded search also handles
  // cylinders, small tanks, high terrain and half-filled displays.
  for(let j=0;j<=8;j++)for(let i=0;i<=16;i++){
    const x=halfW*(i/8-1),z=halfD*(1-j/4);
    if(!inside(x,z))continue;
    const f=floor(x,z),min=f.y+belly;
    if(min>ceiling||bottom&&f.obstacle)continue;
    const score=f.y+.14*Math.abs(x/halfW-.08)+.18*Math.abs(z/halfD-.72);
    if(score<best){
      start={x,z,y:bottom?min:mix(min,ceiling,.45)};best=score;
    }
  }
  // A rock shelf can fill a small tank. Try a real point of support before
  // rejecting a site with no clear patch of substrate.
  if(bottom&&!start)for(const b of perches){
    for(let i=0;i<12;i++){
      const yaw=i*PI/6,x=b.perch.x+snout*L*cos(yaw),z=b.perch.z-snout*L*sin(yaw);
      if(!inside(x,z)||b.top+belly>ceiling||floor(x,z).obstacle!==b)continue;
      start={x,z,y:b.top+belly,yaw};
      break;
    }
    if(start)break;
  }
  if(!start)return {error:'水下空间不足，请提高水位、移开造景或将鱼放回仓库。'};
  return {L,bottom,water,ceiling,belly,inside,floor,sand,perches,start,uneven};
}

// Smooth, finite bouts of locomotion. Only the simulation clock advances;
// there are no timers or gameplay RNG calls in the aquarium.
export function swimmer(pool,seed=1){
  const {L,bottom,water,belly,ceiling,inside,floor,start}=pool;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Keep navigation separate from balance and respiration. Small movements
  // during a pause never accumulate in the target of the next swim.
  const pose={yaw:0,...start,pitch:0,state:'rest'};
  const ground=floor(start.x,start.z);
  let floorY=ground.y,bedWeight=ground.obstacle?0:1;
  const view={...pose,tail:0,stroke:0,fold:0,amplitude:0};
  let age=0,duration=bottom?2.5:.55,breath=17+9*rnd(),leg,count=0;
  let clock=0,drive=0,curve=0,settle=1;
  const phase=2*PI*(seed%997)/997;
  const corridor=[];
  let seat;
  function plan(trySurface=true){
    const air=trySurface&&bottom&&breath<=0&&water-pose.y>L*1.06;
    const sprint=!bottom&&(count%5===3||rnd()<.12);
    const a={x:pose.x,z:pose.z,y:pose.y};
    const origin=floor(a.x,a.z);
    // Occasionally climb onto a reachable, exposed stone or driftwood tip.
    // Sit the mouth just ahead of the centre, directly over the highest point.
    const climb=bottom&&!air&&count%3===2&&pool.perches.find(b=>{
      const distance=hypot(b.perch.x-a.x,b.perch.z-a.z);
      return distance>.54*L&&distance<1.9*L&&b.top+belly<ceiling;
    });
    let best=-Infinity,chosen;
    for(let i=0;i<24;i++){
      const target=i===0&&climb?.perch;
      const yaw=target?Math.atan2(target.z-a.z,a.x-target.x):i===0?pose.yaw:rnd()*2*PI;
      const range=air?Math.min(1.9,(water-a.y)*.69)/L:bottom?1.16:sprint?3.4:1.85;
      const d=target?hypot(target.x-a.x,target.z-a.z)-snout*L:L*range*(.18+.82*rnd())*(i>15?.35:1);
      const x=a.x-d*cos(yaw),z=a.z+d*sin(yaw);
      if(!inside(x,z))continue;
      const end=floor(x,z);
      // Never stop over the bounding disk of a plant or beside a rock.
      // Only a measured summit directly below the mouth counts as a perch.
      if(bottom&&!air&&(target?end.obstacle!==climb:!!end.obstacle))continue;
      let low=Math.max(end.y,origin.y);
      const n=Math.ceil(d/.045);
      let onSand=!origin.obstacle&&!end.obstacle;
      for(let j=0;j<n;j++){
        const u=(j+.5)/n;
        const sample=floor(mix(a.x,x,u),mix(a.z,z,u),d/(2*n));
        low=Math.max(low,sample.y);
        if(sample.obstacle)onSand=false;
        corridor[j]=sample.y;
      }
      if(low+belly>ceiling)continue;
      if(air&&low>a.y-belly+.006)continue;
      if(bottom&&!air&&!onSand&&low>Math.max(origin.y,end.y)+.024)continue;
      const angle=turn(yaw-pose.yaw);
      const score=target?10:d/L-.18*Math.abs(angle)-(bottom?4*(low-a.y+belly):2*(low+belly));
      if(score<=best)continue;
      best=score;
      const y=bottom?end.y+belly:mix(end.y+belly,ceiling,.12+rnd()*.42);
      // Allow simultaneous forward and vertical motion only if the swept
      // corridor is clear for the entire ramp at that end of the path.
      let clearStart=true,clearEnd=true;
      for(let j=0;j<Math.ceil(n*.22);j++){
        if(corridor[j]>origin.y)clearStart=false;
        if(corridor[n-1-j]>end.y)clearEnd=false;
      }
      chosen={a,x,z,y,air,sprint,yaw:pose.yaw,angle,origin,end,onSand,clearStart,clearEnd,
        entry:Math.max(low+belly,a.y),
        exit:Math.max(low+belly,y),low,d};
    }
    if(!chosen&&air)return plan(false);
    if(!chosen){leg=null;duration=.85;return;}
    leg=chosen;count++;
    if(air)breath=32+28*rnd();
    pose.state='turn';duration=.16+Math.abs(leg.angle)*(bottom?.43:.21);
  }
  function next(){
    age=0;
    if(pose.state==='rest'){plan();return;}
    if(pose.state==='turn'){
      if(leg.air){
        pose.state='surface';
        duration=.94+1.78*(water-leg.a.y)/1.7;
      }else{
        pose.state=leg.sprint?'sprint':'glide';
        duration=.44+leg.d/(bottom?.18:leg.sprint?.69:.22)+
          (leg.entry-leg.a.y+leg.exit-leg.y)/.36;
        leg.swimTime=duration;
        // The last few centimetres are unpowered. Momentum carries the
        // tilapia into its pause while the fins open to brake.
        leg.coast=bottom?0:Math.min(leg.sprint?.21:.42,duration*.16);
      }
      return;
    }
    pose.state='rest';duration=bottom?3.1+4.7*rnd():.42+1.14*rnd();
  }
  function travel(elapsed){
    const {a,x,z,y,entry,exit,low,swimTime,coast,origin,end}=leg;
    const u=Math.min(1,elapsed/(swimTime+coast));
    const rise=entry>a.y&&!leg.clearStart?.22:0,fall=exit>y&&!leg.clearEnd?.22:0;
    const f=ease(clamp((u-rise)/(1-rise-fall),0,1));
    const leaving=1-ease(Math.min(1,u/.22)),arriving=1-ease(Math.min(1,(1-u)/.22));
    pose.x=mix(a.x,x,f);pose.z=mix(a.z,z,f);
    pose.y=mix(entry,exit,f)-(entry-a.y)*leaving-(exit-y)*arriving;
    floorY=low-(low-origin.y)*leaving-(low-end.y)*arriving;
    bedWeight=leg.onSand?1:(!origin.obstacle?leaving:0)+(!end.obstacle?arriving:0);
    const tilt=.52*Math.atan2(exit-entry,leg.d)*sin(PI*f)
      +.29*(Math.atan2(entry-a.y,.24*leg.d)*sin(PI*leaving)-Math.atan2(exit-y,.24*leg.d)*sin(PI*arriving));
    const room=Math.max(0,Math.min(pose.y-floorY-belly,ceiling-pose.y));
    pose.pitch=Math.sign(tilt)*Math.min(Math.abs(tilt),room*1.8/L);
  }
  function tick(dt){
    age+=dt;breath-=dt;
    const u=Math.min(1,age/duration),s=ease(u),state=pose.state;
    pose.gulp=0;
    let effort=0,bend=0,lift=0;
    if(state==='turn'){
      pose.yaw=leg.yaw+s*leg.angle;
      bend=clamp(leg.angle,-1,1)*sin(PI*u);
      effort=.48*Math.abs(bend);
      lift=.024*Math.abs(bend);
    }else if(state==='surface'){
      // Turn the head up before rising, skim the meniscus at the mouth,
      // pivot there and retrace the clear corridor down to the substrate.
      const q=Math.min(1,u/.39,(1-u)/.39),pivot=ease(clamp((u-.39)/.22,0,1));
      const f=ease(q),pitch=1.29*ease(Math.min(1,q*3));
      pose.gulp=ease(clamp((u-.345)/.052,0,1))*(1-ease(clamp((u-.411)/.075,0,1)));
      pose.pitch=pitch*(1-2*pivot);
      pose.yaw=leg.yaw+leg.angle+PI*ease(clamp((u-.36)/.28,0,1));
      pose.x=mix(leg.a.x,leg.x,f);pose.z=mix(leg.a.z,leg.z,f);
      const cap=water-L*mix(.48,.54,pivot);
      const needed=leg.a.y+L*.5*sin(pitch);
      pose.y=Math.min(cap,Math.max(needed,mix(leg.a.y,cap,f)));
      bedWeight=leg.origin.obstacle?0:1-ease(Math.min(1,q*4));
      bend=.74*sin(pivot*PI);
      effort=.95*sin(q*PI)+.19*bend;
    }else if(state==='rest'){
      if(leg?.coast)travel(leg.swimTime+age);
    }else{
      travel(age);
      const push=sin(PI*u);
      effort=push*(bottom?.77:leg.sprint?1:.22)*(1+.18*sin(2*PI*u));
      lift=.029*push;
    }
    // The peduncle and fins trail the turn, then damp out over several
    // frames. Keep breathing and fin phases continuous across every state.
    clock+=dt;
    drive=mix(drive,effort,1-Math.exp(-dt/(effort>drive?.068:.18)));
    curve=mix(curve,bend,1-Math.exp(-dt/.115));
    settle=mix(settle,state==='rest'?1:0,1-Math.exp(-dt/.24));
    const t=clock+phase,breathing=sin(t*(bottom?3.25:4.2)+.31*sin(.89*t));
    const pulse=.5+.5*sin(2.42*t+.63*sin(1.61*t));
    view.tail+=dt*2*PI*(bottom?.23+1.39*drive:.59+.25*pulse+4.7*drive);
    view.stroke+=dt*2*PI*(bottom?.31+.28*drive:.72+.31*pulse+.95*drive);
    view.amplitude=bottom?.018+.027*pulse+.51*drive:.029+.025*pulse+.21*drive;
    view.fold=bottom?.16+.13*settle+.037*breathing+.41*drive:Math.max(0,drive-.23)+.029*(1+breathing);
    Object.assign(view,pose,{drive,curve,settle,breathing,bank:0});
    if(bottom){
      if(pool.uneven&&bedWeight>0){
        if(!seat||seat.x!==pose.x||seat.z!==pose.z||seat.yaw!==pose.yaw){
          seat=bedContact(pool.sand,L,pose.x,pose.z,pose.yaw);
          seat.x=pose.x;seat.z=pose.z;seat.yaw=pose.yaw;
        }
        const clearance=state==='surface'?pose.y-leg.a.y:0;
        view.y=mix(pose.y,seat.y+clearance,bedWeight);
        view.pitch+=seat.pitch*bedWeight;
        view.bank=seat.bank*bedWeight;
      }
      if(state!=='surface')view.y=Math.min(ceiling,view.y+lift*L);
    }else{
      const slack=clamp(Math.min(ceiling-pose.y,pose.y-belly-floorY)/(.09*L),0,1);
      const balance=.36+.64*settle;
      view.y+=L*slack*balance*(.012*sin(2.34*t)+.004*breathing);
      view.pitch+=slack*balance*(.034*sin(2.34*t+.89)+.011*breathing);
      view.yaw+=balance*(.055*sin(1.94*t)+.014*sin(view.stroke))+.053*curve;
      view.bank=slack*(.021*sin(view.stroke-.57)-.135*curve);
    }
    if(u>=1-1e-9){next();view.state=pose.state;}
  }
  tick(0);
  return {pose:view,step(dt){
    while(dt>1e-8){const delta=Math.min(dt,.04,duration-age);tick(delta);dt-=delta;}
    return view;
  }};
}
