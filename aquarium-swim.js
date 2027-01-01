import {residents} from './aquarium-stock.js';
import {sizes,shape,decorHeight,modelScale,isStone,stoneHeight,stonePile,supportLift} from './aquarium-layout.js';
import {sandHeight} from './aquarium-plots.js';

const {sin,cos,PI,hypot}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const turn=a=>Math.atan2(sin(a),cos(a));

// Work in the tank's local metres. Reserve the swept radius of a turning fish,
// including the tail fan. Obstacles are collected once, never per render frame.
export function habitat(tank,crests){
  const spec=residents[tank.resident.name],L=spec.length,bottom=!!spec.bottom;
  const {width,depth,circle,height}=sizes[tank.type],water=height*(tank.fill??100)/100;
  const radius=L*.55+.012,halfW=width/2-radius,halfD=depth/2-radius;
  const crown=L*(bottom?.34:.29)+.01,belly=L*(bottom?.078:.25)+.005;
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
    let y=sand(x,z),perch=true;
    const r=radius+extra;
    if(tank.sculpt||tank.levels){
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
      if(near&&b.top>y){y=b.top;perch=!!b.perch&&hypot(x-b.perch.x,z-b.perch.z)<Math.min(b.w,b.d)*.65;}
    }
    return {y,perch};
  }
  const ceiling=water-crown;
  let start=null,best=Infinity;
  // Prefer clear foreground and a low bed. The bounded search also handles
  // cylinders, small tanks, high terrain and half-filled displays.
  for(let j=0;j<=8;j++)for(let i=0;i<=16;i++){
    const x=halfW*(i/8-1),z=halfD*(1-j/4);
    if(!inside(x,z))continue;
    const f=floor(x,z),min=f.y+belly;
    if(min>ceiling)continue;
    const score=f.y+(bottom&&!f.perch?2:0)+.14*Math.abs(x/halfW-.08)+.18*Math.abs(z/halfD-.72);
    if(score<best){
      start={x,z,y:bottom?min:mix(min,ceiling,.45)};best=score;
    }
  }
  if(!start)return {error:'水下空间不足，请提高水位、移开造景或将鱼放回仓库。'};
  return {L,bottom,water,ceiling,belly,inside,floor,sand,perches,start};
}

// Smooth, finite bouts of locomotion. Only the simulation clock advances;
// there are no timers or gameplay RNG calls in the aquarium.
export function swimmer(pool,seed=1){
  const {L,bottom,water,belly,ceiling,inside,floor,start}=pool;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pose={...start,yaw:0,pitch:0,tail:0,amplitude:0,stroke:0,fold:0,state:'rest'};
  let age=0,duration=bottom?2.5:.55,breath=17+9*rnd(),leg,count=0;
  function plan(trySurface=true){
    const air=trySurface&&bottom&&breath<=0&&water-pose.y>L*1.06;
    const sprint=!bottom&&(count%5===3||rnd()<.12);
    const a={x:pose.x,z:pose.z,y:pose.y};
    const origin=floor(a.x,a.z).y;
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
      const d=target?hypot(target.x-a.x,target.z-a.z)-.45*L:L*range*(.18+.82*rnd())*(i>15?.35:1);
      const x=a.x-d*cos(yaw),z=a.z+d*sin(yaw);
      if(!inside(x,z))continue;
      const end=floor(x,z);
      if(target&&Math.abs(end.y-climb.top)>.002)continue;
      let low=Math.max(end.y,origin);
      const n=Math.ceil(d/.045);
      for(let j=0;j<n;j++){
        const u=(j+.5)/n;
        low=Math.max(low,floor(mix(a.x,x,u),mix(a.z,z,u),d/(2*n)).y);
      }
      if(low+belly>ceiling)continue;
      if(air&&low>a.y-belly+.006)continue;
      const angle=turn(yaw-pose.yaw);
      const score=target?10:d/L-.18*Math.abs(angle)-(bottom?4*(low-a.y+belly)+(!end.perch?1:0):2*(low+belly));
      if(score<=best)continue;
      best=score;
      const y=bottom?end.y+belly:mix(end.y+belly,ceiling,.12+rnd()*.42);
      chosen={a,x,z,y,air,sprint,yaw:pose.yaw,angle,entry:Math.max(low+belly,a.y),
        exit:Math.max(low+belly,y),low,d};
    }
    if(!chosen&&air)return plan(false);
    if(!chosen){duration=.85;return;}
    leg=chosen;count++;
    if(air)breath=32+28*rnd();
    pose.state='turn';duration=.09+Math.abs(leg.angle)*(bottom?.55:.19);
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
      }
      return;
    }
    pose.state='rest';duration=bottom?3.1+4.7*rnd():.42+1.14*rnd();
  }
  function tick(dt){
    age+=dt;breath-=dt;
    const u=Math.min(1,age/duration),s=ease(u),state=pose.state;
    pose.gulp=state==='surface'&&u>.393&&u<.475;
    let effort=0;
    if(state==='turn'){
      pose.yaw=leg.yaw+s*leg.angle;
      effort=.32*sin(PI*u);
    }else if(state==='surface'){
      // Turn the head up before rising, skim the meniscus at the mouth,
      // pivot there and retrace the clear corridor down to the substrate.
      const q=Math.min(1,u/.43,(1-u)/.43),pivot=ease(Math.max(0,Math.min(1,(u-.43)/.14)));
      const f=ease(q),pitch=1.29*ease(Math.min(1,q*3));
      pose.pitch=pitch*cos(pivot*PI);
      pose.yaw=leg.yaw+leg.angle+PI*pivot;
      pose.x=mix(leg.a.x,leg.x,f);pose.z=mix(leg.a.z,leg.z,f);
      const cap=water-L*mix(.48,.54,pivot);
      const needed=leg.a.y+L*.5*sin(pitch);
      pose.y=Math.min(cap,Math.max(needed,mix(leg.a.y,cap,f)));
      effort=.95*sin(q*PI);
    }else if(state!=='rest'){
      const {a,x,z,y,entry,exit,low}=leg;
      const rise=entry>a.y?.22:0,fall=exit>y?.22:0;
      const f=ease(Math.min(1,Math.max(0,(u-rise)/(1-rise-fall))));
      pose.x=mix(a.x,x,f);pose.z=mix(a.z,z,f);
      pose.y=u<rise?mix(a.y,entry,ease(u/rise)):u>1-fall?mix(exit,y,ease((u-1+fall)/fall)):mix(entry,exit,f);
      const tilt=.52*Math.atan2(exit-entry,leg.d)*sin(PI*f);
      const room=Math.max(0,Math.min(pose.y-low-belly,ceiling-pose.y));
      pose.pitch=Math.sign(tilt)*Math.min(Math.abs(tilt),room*1.8/L);
      effort=sin(PI*u)*(bottom?.78:leg.sprint?1:.21);
    }
    pose.tail+=dt*2*PI*(bottom?.19+1.38*effort:.65+4.8*effort);
    pose.amplitude=bottom?.009+.53*effort:.018+.20*effort;
    pose.stroke+=dt*2*PI*(bottom?.24:.85+effort*.85);
    pose.fold=bottom?.12+.48*effort:Math.max(0,effort-.25);
    if(u===1)next();
  }
  return {pose,step(dt){
    while(dt>1e-8){const delta=Math.min(dt,.04);tick(delta);dt-=delta;}
    return pose;
  }};
}
