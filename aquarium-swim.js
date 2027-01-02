import {residents} from './aquarium-stock.js';
import {sizes,shape,decorHeight,modelScale,isStone,stoneHeight,stonePile,supportLift} from './aquarium-layout.js';
import {sandHeight} from './aquarium-plots.js';

const {sin,cos,PI,hypot}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const turn=a=>Math.atan2(sin(a),cos(a));
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// Progress along a glide with a finite acceleration and a long, unpowered
// middle. The integrated velocity is continuous at both ends.
function glideDistance(t,launch,brake){
  const cruise=1/(1-.5*(launch+brake));
  if(t<launch)return cruise*t*t/(2*launch);
  if(t>1-brake)return 1-cruise*(1-t)*(1-t)/(2*brake);
  return cruise*(t-.5*launch);
}

// Band is a fraction of usable depth above the local substrate. Range is
// measured in body lengths, speeds in metres per second, pauses in seconds.
const riverStyles={
  redfin:  {band:[.42,.76],range:1.04,speed:.083,dash:2.15,turn:.19,pause:2.38,cover:1.78,belly:.16,crown:.16},
  chain:   {band:[.35,.63],range:1.29,speed:.115,dash:3.36,turn:.21,pause:2.85,cover:1.6,belly:.15,crown:.15},
  dempsey: {band:[.18,.49],range:1.65,speed:.142,dash:1.14,turn:.22,pause:1.16,cover:1.28,belly:.27,crown:.32},
  peacock: {band:[.43,.82],range:3.72,speed:.52,dash:2.78,turn:.095,pause:.135,cover:0,belly:.23,crown:.25},
  florida: {band:[.73,.97],range:1.47,speed:.174,dash:2.01,turn:.51,pause:1.42,cover:0,belly:.14,crown:.14},
  longnose:{band:[.79,.99],range:1.68,speed:.154,dash:3.28,turn:.38,pause:1.72,cover:0,belly:.13,crown:.13},
  channel: {band:[.04,.28],range:3.9,speed:.30,dash:1.27,turn:.21,pause:.11,cover:.12,belly:.17,crown:.26},
  oscar:   {band:[.40,.58],range:1.26,speed:.133,dash:1.16,turn:.31,pause:1.31,cover:.29,belly:.34,crown:.37},
  eel:     {band:[.003,.11],range:2.9,speed:.213,dash:0,turn:.26,pause:.055,cover:.43,belly:.081,crown:.103},
  walking: {band:[0,.018],range:2.15,speed:.155,dash:0,turn:.29,pause:.24,cover:.58,belly:.145,crown:.171},
  sucker:  {band:[.014,.112],range:1.93,speed:.172,dash:1.17,turn:.22,pause:.32,cover:.57,belly:.197,crown:.287},
  shiner:  {band:[.59,.82],range:3.7,speed:.271,dash:1.04,turn:.085,pause:.096,cover:.15,belly:.236,crown:.283},
  bass:    {band:[.32,.56],range:1.66,speed:.164,dash:2.41,turn:.19,pause:1.06,cover:1.23,belly:.238,crown:.259},
  bowfin:  {band:[.14,.36],range:2.13,speed:.151,dash:1.39,turn:.24,pause:.39,cover:.84,belly:.19,crown:.183},
  jewel:   {band:[.24,.47],range:1.54,speed:.244,dash:1.08,turn:.083,pause:.29,cover:.91,belly:.31,crown:.298},
  perch:   {band:[.22,.48],range:1.72,speed:.235,dash:1.42,turn:.11,pause:.41,cover:.81,belly:.26,crown:.32},
  redear:  {band:[.03,.16],range:1.28,speed:.116,dash:.86,turn:.2,pause:.8,cover:.76,belly:.32,crown:.34},
  grass:   {band:[.52,.79],range:4.7,speed:.4,dash:2.1,turn:.265,pause:.033,cover:0,belly:.21,crown:.23},
  bluegill:{band:[.39,.62],range:.98,speed:.137,dash:.89,turn:.13,pause:.68,cover:.82,belly:.32,crown:.36},
  whitecat:{band:[0,.18],range:2.1,speed:.185,dash:0,turn:.32,pause:.19,cover:.38,belly:.17,crown:.24},
  maya:    {band:[.19,.47],range:1.88,speed:.221,dash:1.23,turn:.106,pause:.54,cover:.83,belly:.31,crown:.36},
  bullhead:{band:[0,.009],range:1.24,speed:.092,dash:.78,turn:.31,pause:.61,cover:.92,belly:.171,crown:.25}
};

// Tail beats per second (idling + powered), cruise effort and pectoral rate.
const strokes={
  redfin:  {idle:.16,gain:4.4,effort:.054,fin:1.52},
  chain:   {idle:.11,gain:3.28,effort:.042,fin:1.21},
  dempsey: {idle:.32,gain:3.06,effort:.26,fin:.56},
  peacock: {idle:.64,gain:4.47,effort:.361,fin:.85},
  florida: {idle:.22,gain:2.64,effort:.142,fin:.32},
  longnose:{idle:.17,gain:3.35,effort:.103,fin:.29},
  channel: {idle:.49,gain:1.95,effort:.4,fin:.52},
  oscar:   {idle:.26,gain:2.12,effort:.167,fin:.44},
  eel:     {idle:.46,gain:1.12,effort:.45,fin:.57},
  walking: {idle:.36,gain:1.45,effort:.4,fin:.43},
  sucker:  {idle:.54,gain:2.74,effort:.24,fin:.53},
  shiner:  {idle:.9,gain:6.36,effort:.66,fin:1.55},
  bass:    {idle:.24,gain:3.11,effort:.147,fin:.46},
  bowfin:  {idle:.56,gain:2.31,effort:.18,fin:.43},
  jewel:   {idle:.58,gain:5.81,effort:.32,fin:1.93},
  perch:   {idle:.41,gain:5.42,effort:.245,fin:1.08},
  redear:  {idle:.32,gain:3.94,effort:.072,fin:1.08},
  grass:   {idle:.59,gain:1.59,effort:.46,fin:.55},
  bluegill:{idle:.22,gain:4.6,effort:.038,fin:1.86},
  whitecat:{idle:.36,gain:1.5,effort:.39,fin:.38},
  maya:    {idle:.32,gain:3.94,effort:.17,fin:1.08},
  bullhead:{idle:.21,gain:1.5,effort:.39,fin:.38}
};

function depthAboveBed(motion,available,band,L){
  if(motion==='bullhead'||motion==='walking')return Math.min(available*band,.018*L);
  if(motion==='eel')return Math.min(available*band,.17*L);
  if(motion==='sucker')return Math.min(available*band,.22*L);
  if(motion==='whitecat')return Math.min(available*band,.26*L);
  if(motion==='redear')return Math.min(available*band,.48*L);
  return available*band;
}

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
  const motion=spec.motion,carp=motion==='carp',crappie=motion==='crappie';
  const style=riverStyles[motion];
  const crown=L*(style?.crown??(crappie?.37:bottom?.34:motion?.32:.29))+.01;
  const belly=bottom?L*discDepth:L*(style?.belly??(crappie?.36:motion==='nile'?.31:.25))+.005;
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
  let start=null,best=Infinity,lowest=Infinity;
  // Prefer clear foreground and a low bed. The bounded search also handles
  // cylinders, small tanks, high terrain and half-filled displays.
  const cols=carp?64:16;
  for(let j=0;j<=8;j++)for(let i=0;i<=cols;i++){
    const x=halfW*(2*i/cols-1),z=halfD*(1-j/4);
    if(!inside(x,z))continue;
    const f=floor(x,z),min=f.y+belly;
    if(bottom&&f.obstacle)continue;
    lowest=Math.min(lowest,min);
    if(min>ceiling)continue;
    const score=f.y+.14*Math.abs(x/halfW-.08)+.18*Math.abs(z/halfD-.72)
      +(carp&&f.obstacle?.45:0);
    if(score<best){
      const band=style?mix(...style.band,.5):carp?.24:motion==='nile'?.62:.45;
      start={x,z,y:bottom?min:min+depthAboveBed(motion,ceiling-min,band,L)};best=score;
    }
  }
  // A rock shelf can fill a small tank. Try a real point of support before
  // rejecting a site with no clear patch of substrate.
  if(bottom&&!start)for(const b of perches){
    for(let i=0;i<12;i++){
      const yaw=i*PI/6,x=b.perch.x+snout*L*cos(yaw),z=b.perch.z-snout*L*sin(yaw);
      if(!inside(x,z)||floor(x,z).obstacle!==b)continue;
      lowest=Math.min(lowest,b.top+belly);
      if(b.top+belly>ceiling)continue;
      start={x,z,y:b.top+belly,yaw};
      break;
    }
    if(start)break;
  }
  const minFill=Math.ceil((lowest+crown)*100/height);
  if(!start)return {minFill,error:minFill<=100?`水位不足，请至少加到 ${minFill}%。`:'水下空间不足，请移开造景或将鱼放回仓库。'};
  return {L,bottom,water,ceiling,belly,inside,floor,sand,perches,start,uneven,motion,
    minFill,halfW,halfD,circle,height};
}

// Smooth, finite bouts of locomotion. Only the simulation clock advances;
// there are no timers or gameplay RNG calls in the aquarium.
export function swimmer(pool,seed=1){
  const {L,bottom,water,belly,ceiling,inside,floor,start}=pool;
  // Tank seeds are multiples of 1337 (divisible by the seven sectors).
  const routeSeed=(seed^(seed>>>4))>>>0;
  const nile=pool.motion==='nile',carp=pool.motion==='carp',crappie=pool.motion==='crappie';
  const style=riverStyles[pool.motion],perch=pool.motion==='perch',blue=pool.motion==='bluegill';
  const grass=pool.motion==='grass',cat=pool.motion==='bullhead'||pool.motion==='whitecat';
  const {motion}=pool;
  const pike=motion==='redfin'||motion==='chain',jack=motion==='dempsey',peacock=motion==='peacock';
  const florida=motion==='florida',needle=motion==='longnose',gar=florida||needle;
  const eel=motion==='eel',walking=motion==='walking',bow=motion==='bowfin';
  const bass=motion==='bass',sucker=motion==='sucker',shiner=motion==='shiner',channel=motion==='channel';
  const airBreather=walking||bow,nearBed=cat||walking||eel;
  const stroke=strokes[pool.motion];
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Keep navigation separate from balance and respiration. Small movements
  // during a pause never accumulate in the target of the next swim.
  const pose={yaw:0,...start,pitch:0,state:'rest'};
  const ground=floor(start.x,start.z);
  let floorY=ground.y,bedWeight=ground.obstacle?0:1;
  const view={...pose,tail:0,stroke:0,fold:0,amplitude:0};
  let nextDash=pike?1:2,nextSpin=4,wave=0,reverseBlend=0;
  let age=0,duration=bottom?1.15:pike||gar?.92:.36,breath=17+9*rnd(),leg,count=0;
  let clock=0,drive=0,curve=0,settle=1,contact=false;
  const phase=2*PI*(seed%997)/997;
  const corridor=[];
  // Visit different sectors of the clear tank. A goal is a preference, never
  // a teleport: every candidate still has to pass the swept corridor test.
  const {halfW,halfD,circle}=pool;
  const spacious=Math.max(halfW,halfD)>3*L,tall=water>1.3;
  const layers=[.93,null,.07,null];
  const roaming=!(bottom||nearBed||sucker||motion==='redear'||gar||pike||jack||peacock);
  const route=[[.82,-.86],[-.87,-.62],[-.63,.86],[.85,.59],[.12,-.89],[-.87,.21],[.27,.9]];
  let sector=routeSeed%route.length,attempts=0,verticalLeg=0,layerStops=1;
  function destination(){
    const [u,v]=route[sector%route.length];
    const scale=circle?.91/hypot(u,v):1;
    return {x:u*halfW*scale,z:v*halfD*scale};
  }
  let goal=destination();
  let seat;
  // Join the previous heading to the next swim with a short arc. Recheck
  // both the swept arc and its new exit path before moving the centre.
  // The original, already cleared pivot is the fallback in tight cover.
  function roundTurn(path){
    const {a,d,yaw,angle,arc}=path;
    if(path.air||path.reverse||Math.abs(angle)<.07||bottom&&path.end.obstacle)return;
    const extent=gar?.48:grass||channel||nile?.38:blue||perch||jack?.21:pike?.19:bottom?.2:.31;
    const cramped=halfD<.2*L||halfW<.2*L;
    const radius=Math.min(extent*L,d*.34,Math.min(halfD,halfW)*1.45);
    const sign=Math.sign(angle);
    // A long gar in a narrow tank can back the tail into the open side.
    // In open water prefer a forward arc.
    for(const k of cramped?[1,.65,.4,-.55,.24,-.28,.12]:[1,.72,.46,.27,.13,.06]){
      const r=sign*radius*k;
      const cx=a.x+r*sin(yaw),cz=a.z+r*cos(yaw);
      const tx=path.x-cx,tz=path.z-cz;
      const chord=Math.hypot(tx,tz);
      const delta=angle+turn(Math.atan2(tz,-tx)+Math.asin(r*cos(path.tangent)/chord)+path.tangent-yaw-angle);
      const samples=Math.ceil(Math.abs(r*delta)/.02)+1,pad=Math.abs(r*delta)/(2*samples);
      let safe=true,turnFloor=path.origin.y;
      for(let j=1;j<=samples;j++){
        const heading=yaw+delta*(j-.5)/samples;
        const x=cx-r*sin(heading),z=cz-r*cos(heading);
        turnFloor=Math.max(turnFloor,floor(x,z,pad).y);
        if((circle?hypot(x,z)+pad>halfW:Math.abs(x)+pad>halfW||Math.abs(z)+pad>halfD)||
          turnFloor+belly>a.y+1e-6){safe=false;break;}
      }
      if(!safe)continue;
      const x=cx-r*sin(yaw+delta),z=cz-r*cos(yaw+delta);
      const distance=hypot(path.x-x,path.z-z),heading=Math.atan2(path.z-z,x-path.x);
      const curve=arc*distance/d;
      if(!inside((x+path.x)/2+curve*sin(heading),(z+path.z)/2+curve*cos(heading)))continue;
      const stride=hypot(distance,2*curve),steps=Math.ceil(stride/.045);
      const origin=floor(x,z);
      let clearStart=true,clearEnd=true;
      for(let j=0;j<steps;j++){
        const u=(j+.5)/steps,off=2*u*(1-u)*curve;
        const f=floor(mix(x,path.x,u)+off*sin(heading),mix(z,path.z,u)+off*cos(heading),stride/(2*steps));
        if(f.y>path.low+1e-6||path.onSand&&f.obstacle){safe=false;break;}
        if(j<Math.ceil(steps*.22)&&f.y>origin.y)clearStart=false;
        if(steps-1-j<Math.ceil(steps*.22)&&f.y>path.end.y)clearEnd=false;
      }
      if(!safe)continue;
      Object.assign(path,{pivot:{cx,cz,r,turnFloor},a:{x,z,y:a.y},angle:delta,
        arc:curve,d:distance,origin,clearStart,clearEnd});
      return;
    }
  }
  function plan(){
    const air=breath<=0&&(bottom&&water-pose.y>L*1.06||
      airBreather&&water-pose.y>L*.57&&water-floorY>L*1.1);
    const sprint=style?style.dash>0&&count===nextDash:crappie?count%3===1:!bottom&&!carp&&(count%5===3||rnd()<.12);
    const a={x:pose.x,z:pose.z,y:pose.y};
    const origin=floor(a.x,a.z);
    const depthGoal=layers[verticalLeg%layers.length];
    const cycle=(clock/(36+12*Math.max(0,water-1))+.13)%1;
    const sweep=.5-.5*cos(2*PI*cycle);
    const excursion=Math.abs(2*sweep-1)**2;
    const seekAir=airBreather&&breath<5&&!air&&water>L*1.1+belly;
    let toGoal=hypot(goal.x-a.x,goal.z-a.z);
    if(toGoal<Math.min(.72*L,.32*Math.min(halfW,halfD))||attempts>=12){
      sector++;goal=destination();attempts=0;
      toGoal=hypot(goal.x-a.x,goal.z-a.z);
    }
    if(!air)attempts++;
    // Occasionally climb onto a reachable, exposed stone or driftwood tip.
    // Sit the mouth just ahead of the centre, directly over the highest point.
    const climb=bottom&&!air&&count%3===2&&pool.perches.find(b=>{
      const distance=hypot(b.perch.x-a.x,b.perch.z-a.z);
      return distance>.54*L&&distance<1.9*L&&b.top+belly<ceiling;
    });
    const confined=nearBed||channel||sucker||bottom;
    const tight=confined&&floor(a.x,a.z,.023).y>origin.y;
    let best=-Infinity,chosen;
    for(let i=0;i<24;i++){
      const target=i===0&&climb?.perch;
      const home=carp&&!spacious&&count%3===2&&i===0;
      // A bluegill backs away from its last peck, keeping its eyes on target.
      // Test the swept volume as usual, with no change in heading.
      const reverse=!air&&!sprint&&count%5===1&&i<5&&(blue||eel||bow);
      const guided=!air&&!reverse&&!sprint&&i===1;
      const straight=sprint&&(pike||gar||peacock)&&i===1;
      const yaw=straight?(a.x>0?0:PI):reverse?pose.yaw+PI:home?Math.atan2(start.z-a.z,a.x-start.x):target?Math.atan2(target.z-a.z,a.x-target.x):
        guided?Math.atan2(goal.z-a.z,a.x-goal.x):i===0?pose.yaw:rnd()*2*PI;
      const riverRange=reverse?(blue?.27:.92):air&&airBreather?1.25:
        sprint?(grass?5.6:peacock?4.2:pike?2.36:bass?1.4:jack||florida||motion==='oscar'?1.07:1.83):style?.range;
      const range=style?riverRange:air?Math.min(1.9,(water-a.y)*.69)/L:bottom?1.16:crappie?(sprint?1.38:.84):sprint?3.4:1.85;
      // Between plants a full-length stroke often won't fit. Fan out a
      // range of shorter routes before resorting to a tiny reposition.
      const step=confined&&i>=10?(i<16?.5:i<21?.25:.092):i>15?.35:1;
      const strideGoal=pike?L*range:Math.max(L*range,Math.min(.48*Math.max(halfW,halfD),L*(bottom?2.1:nearBed?4:7)));
      const d=home?hypot(start.x-a.x,start.z-a.z):target?hypot(target.x-a.x,target.z-a.z)-snout*L:
        guided?Math.min(toGoal,strideGoal):straight?Math.min(halfW*.9+Math.abs(a.x),L*range*.86):L*range*(.18+.82*rnd())*step;
      if(d<.001)continue;
      const x=a.x-d*cos(yaw),z=a.z+d*sin(yaw);
      if(!inside(x,z))continue;
      const direction=turn(yaw-pose.yaw);
      // Quadratic control point for a broad turn. Both possible tank shapes
      // are convex. Test the same curved track for clearance below.
      let arc=!(sprint||reverse||air||bottom||home||pike||needle)?-(florida?.38:nile?.32:.19)*d*clamp(direction,-1,1):0;
      if(arc&&!inside((x+a.x)/2+arc*sin(yaw),(z+a.z)/2+arc*cos(yaw)))arc=0;
      const end=floor(x,z);
      // Never stop over the bounding disk of a plant or beside a rock.
      // Only a measured summit directly below the mouth counts as a perch.
      if(bottom&&!air&&(target?end.obstacle!==climb:!!end.obstacle))continue;
      let low=Math.max(end.y,origin.y);
      // Near a plant, a wide first sample can overlap the plant even
      // while swimming directly away. Subdivide instead of ignoring it.
      const stride=hypot(d,2*arc),n=Math.ceil(stride/(tight?.008:.045));
      let onSand=!origin.obstacle&&!end.obstacle;
      for(let j=0;j<n;j++){
        const u=(j+.5)/n;
        const offset=2*u*(1-u)*arc;
        const sample=floor(mix(a.x,x,u)+offset*sin(yaw),mix(a.z,z,u)+offset*cos(yaw),stride/(2*n));
        low=Math.max(low,sample.y);
        if(sample.obstacle)onSand=false;
        corridor[j]=sample.y;
      }
      if(low+belly>ceiling)continue;
      // Don't climb the bounding box of a tall plant to find a resting spot.
      if((nearBed||sucker)&&!origin.obstacle&&!onSand)continue;
      if(channel&&low>Math.max(origin.y,.55*water))continue;
      if(air&&low>a.y-belly+.006)continue;
      if(bottom&&!air&&!onSand&&low>Math.max(origin.y,end.y)+.024)continue;
      const tangent=Math.atan2(2*arc,d),angle=reverse?0:turn(direction+tangent);
      const edge=(crappie||style?.cover)&&!end.obstacle&&floor(x,z,L*.46).obstacle;
      const cover=jack?edge?.perch:edge;
      const detour=style&&!origin.obstacle&&!onSand&&!grass&&!channel&&!gar&&!peacock&&!(pike&&sprint)?2.1:0;
      const climbCost=bottom?4*(low-a.y+belly):2*(low+belly)+
        2.4*Math.max(0,low+belly-a.y-.45*d)/L;
      const advance=(toGoal-hypot(goal.x-x,goal.z-z))/Math.max(L,d);
      const explore=(!air&&!sprint&&count>0)?(spacious?1.45:.85)*advance:0;
      const approach=seekAir&&water-end.y>L*1.1?6:0;
      const shortStep=confined&&!air?Math.max(0,.4-d/L):0;
      const pocket=confined&&!air&&floor(x,z,.023).y>end.y;
      const score=reverse||target||home?100:d/L+explore+approach-2*shortStep-(pocket?2:0)
        -(grass?.43:carp?.41:.18)*Math.abs(angle)
        -climbCost-detour+(cover&&!(pike&&sprint)?(style?.cover??.82):0)-(cat&&!onSand?1.35:0)
        +(peacock&&water-low>.72*L?1.1:0)
        -(eel?9*(low+end.y):0);
      if(score<=best)continue;
      best=score;
      const band=style?mix(...style.band,rnd()):bottom?0:nile?.47+rnd()*.39:carp?.11+rnd()*.23:crappie?.36+rnd()*.22:.12+rnd()*.42;
      const min=end.y+belly;
      // Alternate long excursions with the species' preferred layer. The
      // vertical target persists across short strokes in tall exhibits.
      const targetBand=tall?(depthGoal??band):mix(band,.055+.89*sweep,excursion);
      let height=depthAboveBed(motion,ceiling-min,roaming?targetBand:band,L);
      if(tall&&(eel||motion==='whitecat'||motion==='redear')&&depthGoal>.9){
        height=(ceiling-min)*(motion==='redear'?.28:.41);
      }
      if(seekAir)height=Math.min(height,.12*L);
      let y=reverse?Math.max(a.y,min):min+(nearBed&&count%3===0?0:height);
      if(!bottom&&!reverse){
        // A short fin stroke should not make the fish leap vertically.
        const dy=(tall?.78:.55)*d+.047*L;
        const limit=channel||eel?Math.max(min,Math.min(ceiling,water*.59)):ceiling;
        y=clamp(y,Math.max(min,a.y-dy),Math.min(limit,Math.max(min,a.y+dy)));
      }
      // Allow simultaneous forward and vertical motion only if the swept
      // corridor is clear for the entire ramp at that end of the path.
      let clearStart=true,clearEnd=true;
      for(let j=0;j<Math.ceil(n*.22);j++){
        if(corridor[j]>origin.y)clearStart=false;
        if(corridor[n-1-j]>end.y)clearEnd=false;
      }
      chosen={a,x,z,y,air,reverse,sprint,yaw:pose.yaw,angle,arc,tangent,origin,end,onSand,clearStart,clearEnd,
        entry:Math.max(low+belly,a.y),
        exit:Math.max(low+belly,y),low,d};
    }
    // In a narrow clearing the route straight above the resting fish may
    // be the only safe way to breathe. Do not cross a neighbouring plant.
    if(!chosen&&air)chosen={a,x:a.x,z:a.z,air,yaw:pose.yaw,angle:0,origin};
    if(!chosen){pose.state='rest';leg=null;duration=.85;return;}
    leg=chosen;count++;
    roundTurn(leg);
    // A chase can break the surface only with space for the dipped tail.
    if(peacock&&sprint&&water-leg.low>.72*L&&ceiling-leg.entry<Math.min(1.6*L,leg.d)){
      leg.breach=true;
      leg.y=leg.exit=ceiling;
    }
    if(tall&&!air&&!leg.reverse){
      const clear=ceiling-leg.end.y-belly;
      const fraction=(leg.y-leg.end.y-belly)/Math.max(.001,clear);
      const reached=depthGoal===null?--layerStops<=0:depthGoal<.5?fraction<.14:
        fraction>(channel?.49:roaming?.86:motion==='redear'?.24:.35);
      if(reached||attempts===12){verticalLeg++;layerStops=2;}
    }
    // A shorter wait shouldn't turn a pickerel's ambush into repeated dashes.
    if(style&&sprint)nextDash=count+(pike?2:peacock?1:3)+Math.floor((pike?3:4)*rnd());
    if(air)breath=32+28*rnd();
    const rate=style?.turn??(bottom?.43:carp?.36:nile?.30:.21);
    pose.state='turn';
    // Larger fish need time to carry the tail around, even on a tight turn.
    const sweepRate=gar?.55:grass||channel||carp||nile?.46:pike||perch||peacock?.35:.399;
    duration=.11+.46*rate+Math.abs(leg.angle)*Math.max(sweepRate,rate*1.17);
  }
  let feedingHeight=0,lastFeed=-4;
  function forage(){
    // Leave room for several real swims between visits to the substrate.
    if(!(carp||sucker)||count-lastFeed<(sucker?3:4)||floor(pose.x,pose.z).obstacle)return false;
    // The lower lip reaches the bed with the tail raised. Avoid grazing
    // through the waterline or over a ledge on sculpted substrates.
    feedingHeight=pool.sand(pose.x-L*.39*cos(pose.yaw),pose.z+L*.39*sin(pose.yaw));
    if(water-feedingHeight<L*.86||floorY-feedingHeight>.012)return false;
    lastFeed=count;pose.state='feed';duration=sucker?2.67:3.65+.85*rnd();
    return true;
  }
  function next(){
    age=0;
    if(pose.state==='rest'){
      if(florida&&breath<=0&&water-floorY>.46*L){
        pose.state='breathe';duration=3.7+(ceiling-pose.y)*3;
        breath=32+24*rnd();return;
      }
      if(!forage())plan();return;
    }
    if(pose.state==='breathe'){plan();return;}
    if(pose.state==='feed'){plan();return;}
    if(pose.state==='spin'){plan();return;}
    if(pose.state==='turn'&&perch&&leg.sprint){
      pose.state='lock';duration=.46;return;
    }
    if(pose.state==='turn'&&pike&&leg.sprint){
      pose.state='coil';duration=motion==='redfin'?.21:.16;return;
    }
    if(pose.state==='turn'||pose.state==='lock'||pose.state==='coil'){
      if(leg.air){
        pose.state='surface';
        duration=(bow?2.8:walking?1.36:1.32)+(water-leg.a.y)*(bow?3.2:walking?1.43:1.27);
      }else{
        pose.state=leg.reverse?'reverse':leg.sprint&&bass?'stalk':leg.sprint?'sprint':'glide';
        const speed=style?(leg.sprint?style.dash:style.speed):crappie?(leg.sprint?1.16:.125):nile?(leg.sprint?.99:.184):carp?.209:bottom?.18:leg.sprint?.69:.22;
        const climb=leg.entry-leg.a.y+leg.exit-leg.y;
        duration=(leg.sprint&&(style||nile||crappie)?.12:style?.24:.44)+hypot(leg.d,leg.exit-leg.entry)/speed+
          climb/.36;
        // Leave enough time to cross a tall shelf even on a very short leg.
        duration=Math.max(duration,climb/Math.min(.16,.38*L));
        if(pose.state==='stalk')duration+=1.05;
        leg.swimTime=duration;
        // The last few centimetres are unpowered. Momentum carries the
        // tilapia into its pause while the fins open to brake.
        leg.coast=style?(leg.sprint?.047:grass?.032:.093):bottom?0:crappie?.057:carp?.13:nile&&leg.sprint?.065:Math.min(leg.sprint?.21:.42,duration*.16);
        if(needle&&count%4===2&&!leg.sprint)leg.coast=0;
      }
      return;
    }
    if(pose.state==='stalk'){
      pose.state='sprint';
      duration=leg.swimTime-1.05;
      return;
    }
    if(needle&&count%4===2&&pose.state==='glide'){
      pose.state='snap';duration=.77;return;
    }
    if(blue&&count===nextSpin){
      nextSpin+=6+Math.floor(rnd()*6);
      travel(leg.swimTime+leg.coast);
      pose.state='spin';leg.spinStart=pose.yaw;duration=1.88;return;
    }
    pose.state='rest';
    const pause=style?style.pause:bottom?2.03:crappie?1.58:carp?.14:nile?.46:.58;
    // Keep the full coast and the brief surface strike. Short waits must
    // never cut off a glide before it reaches its checked destination.
    duration=Math.max(leg.coast??0,peacock&&leg.sprint?.33:0,pause*(.65+.7*rnd()));
  }
  function travel(elapsed){
    const {a,x,z,y,entry,exit,low,swimTime,coast,origin,end}=leg;
    const u=Math.min(1,elapsed/(swimTime+coast));
    const rise=entry>a.y&&!leg.clearStart?.22:0,fall=exit>y&&!leg.clearEnd?.22:0;
    const progress=clamp((u-rise)/(1-rise-fall),0,1);
    // Long glides carry speed through the middle of the stroke.
    const f=pike&&leg.sprint?1-(1-progress)**4*(1+4*progress):
      leg.sprint?glideDistance(progress,.22,.46):
      (grass||eel||channel||peacock)?glideDistance(progress,.15,.20):ease(progress);
    // Clearance is checked over the first and last 22% of *distance*.
    // A fast launch can cover that distance well before 39% of swim time.
    const leaving=1-ease(Math.min(1,leg.clearStart?Math.max(u/.39,f/.22):u/.22));
    const arriving=1-ease(Math.min(1,leg.clearEnd?Math.max((1-u)/.39,(1-f)/.22):(1-u)/.22));
    pose.x=mix(a.x,x,f);pose.z=mix(a.z,z,f);
    if(leg.arc){
      const heading=leg.yaw+leg.angle-leg.tangent,offset=2*f*(1-f)*leg.arc;
      pose.x+=offset*sin(heading);pose.z+=offset*cos(heading);
      pose.yaw=heading+Math.atan2(2*(1-2*f)*leg.arc,leg.d);
    }
    pose.y=mix(entry,exit,f)-(entry-a.y)*leaving-(exit-y)*arriving;
    // Already high enough to cross a ledge? Keep the breathing motion
    // above that ledge even if the fish needs no dedicated ascent.
    floorY=low-(leg.clearStart||rise?(low-origin.y)*leaving:0)
      -(leg.clearEnd||fall?(low-end.y)*arriving:0);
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
    view.coil=0;view.snap=0;view.contact=false;
    let effort=0,bend=0,lift=0,feed=0;
    const lastX=pose.x,lastZ=pose.z,priorPitch=pose.pitch;
    if(state==='coil'){
      view.coil=(leg.angle<0?-1:1)*s;
    }else if(state==='snap'){
      // Lateral strike and a slower, damped return. Rotate the bill and
      // counter-bend the trunk inside the pre-cleared turning disc.
      view.snap=(leg.angle<0?-1:1)*ease(Math.min(1,u/.34,(1-u)/.66));
      pose.gulp=sin(PI*Math.min(1,u/.58))**2;
    }else if(state==='breathe'){
      pose.gulp=ease(Math.min(1,u/.46,(1-u)/.44));
      effort=.077*sin(PI*u);
    }else if(state==='spin'){
      pose.yaw=leg.spinStart+2*PI*s;
      bend=.61*sin(PI*u);
      effort=.19*bend;
    }else if(state==='lock'){
      effort=.022*(1-s);
    }else if(state==='turn'){
      // Ramp angular acceleration in and out. The spine trails the head.
      // Initiate with the head, peak just before mid-turn and ease out as
      // the peduncle catches up. Match thrust to the angular velocity.
      const lead=u+.32*u*u*(1-u)*(1-u);
      const smooth=ease(lead);
      pose.yaw=leg.yaw+smooth*leg.angle;
      if(leg.pivot){
        const {cx,cz,r}=leg.pivot;
        floorY=leg.pivot.turnFloor;
        pose.x=cx-r*sin(pose.yaw);
        pose.z=cz-r*cos(pose.yaw);
      }
      const load=sin(PI*Math.min(1,u*1.14))**2;
      bend=Math.tanh(leg.angle*1.13)*load;
      effort=(gar?.19:pike?.21:bow?.12:bottom?.35:.37)*Math.abs(bend);
      lift=.024*Math.abs(bend);
    }else if(state==='surface'){
      // Turn the head up before rising, skim the meniscus at the mouth,
      // pivot there and retrace the clear corridor down to the substrate.
      const q=Math.min(1,u/.343,(1-u)/.343),pivot=ease(clamp((u-.362)/.31,0,1));
      const f=ease(q),pitch=(bow?1.16:1.29)*ease(Math.min(1,q*1.78));
      pose.gulp=ease(clamp((u-.29)/.056,0,1))*(1-ease(clamp((u-.37)/.056,0,1)));
      pose.pitch=pitch*(1-2*pivot);
      pose.yaw=leg.yaw+leg.angle+PI*ease(clamp((u-.246)/.51,0,1));
      pose.x=mix(leg.a.x,leg.x,f);pose.z=mix(leg.a.z,leg.z,f);
      const cap=water-L*mix(bow?.474:walking?.49:.48,.54,pivot);
      const needed=leg.a.y+L*.5*sin(pitch);
      pose.y=Math.min(cap,Math.max(needed,mix(leg.a.y,cap,f)));
      bedWeight=leg.origin.obstacle?0:1-ease(Math.min(1,q*4));
      bend=.74*sin(pivot*PI);
      effort=(bow?.17:.95)*sin(q*PI)+.19*bend;
      if(walking)bend+=.43*sin(PI*q)*cos(PI*pivot);
    }else if(state==='stalk'){
      travel(.19*leg.swimTime*s);
      effort=.098*sin(PI*u);
    }else if(state==='feed'){
      feed=ease(Math.min(1,u/.29,(1-u)/.28));
      effort=.075*feed;
    }else if(state==='rest'){
      if(leg?.coast)travel(leg.swimTime+age);
    }else{
      if(bass&&leg.sprint){
        travel(leg.swimTime*(.19+.81*glideDistance(u,.18,.55)));
        pose.gulp=sin(Math.min(1,u*1.56)*PI)**2;
      }else travel(age);
      const push=sin(PI*u);
      if(style){
        effort=leg.sprint?1.19*push*(1+.32*sin(2*PI*u)):stroke.effort*ease(Math.min(1,u/.16,(1-u)/.15));
        if(shiner&&!leg.sprint)effort*=.15+.85*ease(clamp((.5-clock%.63)/.13,0,1));
        if((bass||motion==='oscar')&&leg.sprint)effort=1.54*sin(PI*Math.min(1,u*1.41));
        if(pike&&leg.sprint){
          view.coil=(leg.angle<0?-1:1)*(1-ease(Math.min(1,age/.094)));
          effort=1.66*sin(PI*Math.min(1,u*1.4));
        }
        if(jack&&leg.sprint)effort=1.46*sin(PI*u);
        if(peacock&&leg.sprint)pose.gulp=ease(clamp((u-.49)/.51,0,1));
      }else if(carp)effort=.32*ease(Math.min(1,u/.155,(1-u)/.16));
      else if(leg.sprint&&(nile||crappie))effort=1.2*push*(1+.38*sin(2*PI*u));
      else effort=push*(bottom?.77:leg.sprint?1:crappie?.095:nile?.146:.22)*(1+.18*sin(2*PI*u));
      if(leg.arc)bend=-1.7*leg.arc/leg.d*push;
      lift=.029*push;
    }
    if(state!=='surface'){
      if(state!=='glide'&&state!=='sprint'&&state!=='stalk'&&state!=='reverse'&&!(state==='rest'&&leg?.coast))pose.pitch=0;
      const alpha=1-Math.exp(-dt/.088);
      const safe=Math.max(0,Math.min(ceiling-pose.y,pose.y-floorY-belly)*1.8/L);
      pose.pitch=clamp(mix(priorPitch,pose.pitch,alpha),-safe,safe);
    }
    const pace=dt?hypot(pose.x-lastX,pose.z-lastZ)/(dt*L):0;
    if(state==='glide'||state==='reverse'){
      // A thrust leads its glide. Strong swimmers keep a longer power phase,
      // while disc fish use short fin strokes and coast between beats.
      const energy=clamp(pace/(style?style.speed/L:.55),0,1.45);
      const sustained=channel||grass||carp||eel||walking;
      const cycle=.5+.5*cos(view.stroke*(sustained?.52:1)+.32*sin(clock*1.93));
      effort*=(.63+.37*energy)*(sustained?.88+.18*cycle:.64+.59*cycle);
    }
    // The peduncle and fins trail the turn, then damp out over several
    // frames. Keep breathing and fin phases continuous across every state.
    clock+=dt;
    drive=mix(drive,effort,1-Math.exp(-dt/(effort>drive?.068:.19)));
    curve=mix(curve,bend,1-Math.exp(-dt/(gar?.112:.068)));
    settle=mix(settle,state==='rest'?1:0,1-Math.exp(-dt/.24));
    const t=clock+phase,breathing=sin(t*(bottom?3.25:4.2)+.31*sin(.89*t));
    const pulse=.5+.5*sin(2.42*t+.63*sin(1.61*t));
    const beat=stroke?stroke.idle+stroke.gain*drive:carp?.61+1.68*drive:crappie?.24+4.9*drive:nile?.51+3.44*drive:bottom?.23+1.39*drive:.59+.25*pulse+4.7*drive;
    const rate=beat*(1+.048*sin(t*2.1)+.027*sin(t*3.77));
    view.tail+=dt*2*PI*Math.min(shiner?6.9:5.25,rate);
    if(eel||bow||walking){
      // Change direction by slowing the travelling wave, without resetting phase.
      reverseBlend=mix(reverseBlend,state==='reverse'?-1:1,1-Math.exp(-dt/.084));
      wave+=dt*2*PI*(bow?1.23+drive*1.9:beat)*reverseBlend;
      view.wave=wave;
    }
    view.stroke+=dt*2*PI*(stroke?stroke.fin+.26*pulse+.65*drive:bottom?.31+.28*drive:.72+.31*pulse+.95*drive);
    view.amplitude=bottom?.018+.027*pulse+.51*drive:.029+.025*pulse+.21*drive;
    view.fold=bottom?.16+.13*settle+.037*breathing+.41*drive:Math.max(0,drive-.23)+.029*(1+breathing);
    if(carp)view.amplitude=.074+.37*drive;
    if(crappie)view.amplitude=.009+.26*drive;
    if(nile)view.amplitude=.028+.19*drive;
    if(style){
      view.amplitude=cat?.064+.43*drive:grass?.083+.355*drive:blue?.009+.24*drive:
        pool.motion==='redear'?.011+.26*drive+.052*pulse**8:.028+.228*drive;
      view.fold=Math.min(.95,view.fold);
      if(bow)view.amplitude=.006+.021*drive+.31*Math.max(0,drive-.27);
      if(shiner)view.amplitude=.011+.118*drive;
      if(channel)view.amplitude=.061+.37*drive;
      if(motion==='oscar')view.amplitude=.044+.29*drive;
      if(bass)view.amplitude=.013+.31*drive;
      if(pike)view.amplitude=.002+.25*drive;
      if(gar)view.amplitude=.007+.027*pulse**6+.32*drive;
      if(jack)view.amplitude=.034+.36*drive;
      if(peacock)view.amplitude=.028+.255*drive;
      if(perch){
        // The rigid first sail stands up while sighting, then folds into the dash.
        const alert=state==='lock'||(state==='turn'&&leg.sprint);
        view.fold=mix(view.crestFold??.55,alert?.012:.48+.38*drive,1-Math.exp(-dt/.097));
        view.crestFold=view.fold;
      }
    }
    const jaw=carp?.066*(.5+.5*breathing)+feed*.082*(.5+.5*sin(view.stroke*1.68)):0;
    const brake=state==='glide'?ease(clamp((u-.68)/.32,0,1)):
      state==='sprint'?ease(clamp((u-.55)/.45,0,1)):0;
    view.brake=mix(view.brake??0,brake,1-Math.exp(-dt/(brake?.07:.23)));
    // Steering passes along the trunk before reaching the tail. Two time
    // constants preserve the bend through the exit without snapping straight.
    const delay=gar?.137:eel||walking?.116:blue||perch?.068:.09;
    view.midBend=mix(view.midBend??0,curve,1-Math.exp(-dt/delay));
    view.trailing=mix(view.trailing??0,view.midBend,1-Math.exp(-dt/delay));
    Object.assign(view,pose,{drive,curve,settle,breathing,bank:0,feed,jaw});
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
      const balance=(.36+.64*settle)*(style?(pike?.057:gar?.125:grass?.19:cat?.31:.57):carp?.16:crappie?.27:nile?.49:1);
      view.y+=L*slack*balance*(.012*sin(2.34*t)+.004*breathing);
      view.pitch+=slack*balance*(.034*sin(2.34*t+.89)+.011*breathing);
      view.yaw+=balance*(.055*sin(1.94*t)+.014*sin(view.stroke))+.053*curve;
      view.bank=slack*(.021*sin(view.stroke-.57)-(gar?.086:peacock?.21:.145)*curve);
      if(shiner)view.bank+=slack*(.056*sin(t*4.2)-.21*curve);
      if(pike)view.yaw-=.18*view.coil;
      if(needle)view.yaw+=.78*view.snap;
      if(peacock&&state==='rest'&&leg?.sprint)view.gulp=1-ease(Math.min(1,age/.33));
      // Only the snout crosses the meniscus. The centre remains within
      // normal water limits and the pose blends out without moving the route.
      if(state==='breathe'||(leg?.breach&&(state==='sprint'||state==='rest'))){
        const reach=florida?pose.gulp:view.gulp;
        if(florida)view.y=mix(view.y,ceiling,reach);
        const pitch=Math.asin(2*((water-ceiling)/L+(florida?.012:.025)));
        view.pitch=mix(view.pitch,pitch,reach);
        view.contact=view.y+.5*L*sin(view.pitch)>=water;
      }
      if(channel)view.pitch-=slack*.178*settle;
      if(motion==='oscar')view.bank+=slack*.062*sin(1.69*t);
      if(cat)view.yaw+=.19*view.amplitude*sin(view.tail+1.62);
      if(state==='rest'&&style){
        // A brief check between swims shouldn't compress a full head sweep.
        const look=sin(PI*u)**2*Math.min(1,duration/(jack?1.05:motion==='maya'?.72:.5));
        if(pool.motion==='redear')view.pitch-=slack*.33*look;
        if(pool.motion==='maya')view.yaw+=.32*sin(2*PI*u)*look;
        if(jack){
          view.yaw+=.43*look*sin(2*PI*u);
          view.bank+=.137*look*slack;
        }
        if(blue){
          view.gulp=look**5;
          view.pitch-=slack*.23*view.gulp;
        }
      }
      if(crappie)view.pitch+=slack*settle*(.078+.074*sin(1.53*t));
      if(feed&&sucker){
        const suction=(.5-.5*cos(PI*6*u))**2,angle=.305+.058*suction;
        const depth=.465*sin(angle)+.065*cos(angle)+.012*(1-suction);
        view.y=mix(view.y,feedingHeight+depth*L,feed);
        view.pitch=mix(view.pitch,-angle,feed);
        view.gulp=suction*feed;
        view.bank*=1-feed;
      }else if(feed){
        const angle=(37+3.5*sin(clock*5.7))*PI/180;
        // Project the lower lip ellipse and jaw hinge onto the substrate.
        const lip=.512*sin(angle)+(.0248+.073*jaw)*cos(angle)+hypot(.008*sin(angle),.0067*cos(angle));
        const contact=feedingHeight+L*(lip-.001);
        view.y=mix(view.y,contact,feed);
        view.pitch=mix(view.pitch,-angle,feed);
        view.bank*=1-feed;
      }
    }
    // Preserve a brief strike across substeps even at a low render rate.
    if(view.contact&&!contact){
      const tip=.5*L*cos(view.pitch);
      view.ripple={x:view.x-tip*cos(view.yaw),z:view.z+tip*sin(view.yaw),time:clock};
    }
    contact=view.contact;
    if(view.ripple)view.ripple.age=clock-view.ripple.time;
    if(u>=1-1e-9){next();view.state=pose.state;}
  }
  tick(0);
  return {pose:view,step(dt){
    while(dt>1e-8){const delta=Math.min(dt,.02,duration-age);tick(delta);dt-=delta;}
    return view;
  }};
}
