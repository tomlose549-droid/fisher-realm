import {shoreRoute} from './shore-retrieval.js';
import {FISH_CATALOG,DEFAULT_CATCH_COLOR,STRUGGLE_PHASES as PHASES} from './fish-data.js';
import {getMapEncounterTable} from './map-registry.js';
// Meters, radians, monotonic seconds; resource ticks are independent of rendering.
export const FISHING=Object.freeze({distance:23,flight:.8,minWait:15,maxWait:60,hookWindow:3.7,baseSpeed:3.75,catchDistance:1.25,recastDelay:.8,noticeDelay:.3,noticeFadeAt:4.5,noticeFadeDuration:.6,maxDistance:50,seaMaxDistance:75,landGraceDistance:10,shoreHitDamage:15,shoreHitInterval:.1,shoreStaminaGrace:.5,lineMaximum:100,regenDelay:.95,regenInterval:.1,regenAmount:2.5});
export const FISH_SPECIES=FISH_CATALOG.profiles;
// Preserve named exports consumed by existing callers and species-specific tests.
export const {TILAPIA,BLUEGILL,REDEAR,BLACKBERRY_BASS,GOLDEN_SHINER,NILE_TILAPIA,COMMON_CARP,EUROPEAN_PERCH,WHITE_CATFISH,CHANNEL_CATFISH,LARGEMOUTH_BASS,CHAIN_PICKEREL,LEOPARD_PLECO,LONGNOSE_GAR,MAYAN_CICHLID,OSCAR,FLORIDA_GAR,YELLOW_BULLHEAD,BOWFIN}=FISH_CATALOG.byId;
export function pickFish(unit,pool=getMapEncounterTable().fishPool,encounters=pool===getMapEncounterTable().fishPool?getMapEncounterTable():null){
  if(!Array.isArray(pool)||!pool.length)throw new TypeError('Expected a nonempty fish pool');
  if(!encounters||pool.length!==encounters.fishPool.length||pool.some((f,i)=>f.name!==encounters.fishPool[i].name))throw new TypeError('Fish pool requires its matching probability table');
  const selected=encounters.pick(unit);
  return pool.find(f=>f.name===selected.name);
}
const EPS=1e-9,STEP=.01;
export function signedAngle(a){return Math.atan2(Math.sin(a),Math.cos(a));}
export function reelEfficiency(a){a=Math.abs(a);return a<=3+EPS?1.2:a<=30+EPS?1:a<=90+EPS?.75:.2;}
const DRAIN=[Object.freeze({interval:.25,amount:3}),Object.freeze({interval:.25,amount:1}),Object.freeze({interval:.2,amount:.5})];
export function staminaDrain(a){a=Math.abs(a);return a<=25+EPS?DRAIN[0]:a<=75+EPS?DRAIN[1]:DRAIN[2];}
export function durabilityTier(v,maximum=100){v=v/maximum*100;return v<=5?'red':v<=20?'orange':v<=60?'yellow':'normal';}
export const LINE_COLORS=Object.freeze({normal:'#e4e9d5',yellow:'#e7cc4e',orange:'#ef943d',red:'#f05b50'});
function circleCrossing(x,z,dx,dz,r,entering){
  const a=dx*dx+dz*dz;if(a<EPS*EPS)return null;
  const b=2*(x*dx+z*dz),c=x*x+z*z-r*r,d=b*b-4*a*c;if(d<0)return null;
  for(const u of[(-b-Math.sqrt(d))/(2*a),(-b+Math.sqrt(d))/(2*a)])
    if(u>=-EPS&&u<=1+EPS&&((x+dx*u)*dx+(z+dz*u)*dz)*(entering?1:-1)<0)return Math.max(0,Math.min(1,u));
  return null;
}
export class FishingSession{
  constructor(random=Math.random,{timing=FISHING,requireNet=false,fish=TILAPIA,randomSpecies=false,player={x:0,z:0},isWater=()=>true,fishPool=getMapEncounterTable().fishPool,encounters=fishPool===getMapEncounterTable().fishPool?getMapEncounterTable():null}={}){
    if(!Array.isArray(fishPool)||!fishPool.length)throw new TypeError('Expected a nonempty fish pool');
    this.fishPool=Object.freeze([...fishPool]);
    this.encounters=encounters;
    if(randomSpecies)pickFish(0,this.fishPool,encounters);
    this.timing=timing;this.requireNet=requireNet;this.random=random;this.randomSpecies=randomSpecies;this.profile=fish;this.player={x:player.x,z:player.z};this.isWater=isWater;
    this.lastBurstUsed=false;this.resetSpecials();this.resetShore();
    this.phaseIndex=0;this.lastCatchName=null;this.lastCatchColor=DEFAULT_CATCH_COLOR;
    this.forcedFish=null;this.forcedRemaining=0;this.forcedCastFish=null;
    this.state='idle';this.fishX=player.x;this.fishZ=player.z;this.castYaw=0;this.rodYaw=0;
    this.reeling=false;this.lastTime=null;this.castAt=null;this.biteAt=null;this.hookDeadline=null;this.catchAt=null;this.lastCatchAt=null;
    this.catches=0;this.outcome=null;this.failure=null;this.events=[];
    this.regenAmount=FISHING.regenAmount;this.lineMaximum=100;this.reelBaseSpeed=3.75;this.fishSpeedScale=1;this.durability=100;this.fishStamina=fish.stamina;this.fishPhase=null;this.phaseEndsAt=Infinity;this.round=0;this.roundYaw=0;this.phaseSide=0;this.struggleYaw=0;
    this.damageClock=0;this.staminaClock=0;this.lastDamageAt=null;this.nextRegenAt=Infinity;
  }
  get maxDistance(){return this.profile.seaFish?FISHING.seaMaxDistance:FISHING.maxDistance;}
  get distance(){return Math.hypot(this.fishX-this.player.x,this.fishZ-this.player.z);}
  get fishYaw(){return this.distance>EPS?Math.atan2(this.player.x-this.fishX,this.player.z-this.fishZ):this.castYaw;}
  get angle(){return Math.abs(signedAngle(this.rodYaw-this.fishYaw))*180/Math.PI;}
  get struggleAngle(){return this.struggling?Math.abs(signedAngle(this.rodYaw-this.struggleYaw))*180/Math.PI:null;}
  get efficiency(){return reelEfficiency(this.angle);}
  resetSpecials(){this.turnDebuffActive=false;this.activeTurn=null;this.nextDashAt=Infinity;this.resistanceTime=0;}
  get reelResistance(){
    return this.state==='fighting'&&!this.resistanceBroken?this.profile.behavior?.reelResistance:null;
  }
  get turnEffect(){
    if(!this.struggling)return null;
    if(this.activeTurn)return this.activeTurn;
    return this.turnDebuffActive?this.profile.behavior.turnDebuff:null;
  }
  get turnSpecialActive(){return !!this.turnEffect;}
  get exhaustedReel(){return this.fishPhase==='exhausted'?this.profile.behavior?.exhaustedReel:null;}
  get speed(){
    // Initial hold replaces the normal species multiplier until the first struggle.
    const scale=this.fishPhase==='initial-hold'?this.profile.behavior.initialHold.reelSpeedScale:
      this.exhaustedReel?.reelSpeedScale??this.turnEffect?.reelSpeedScale??this.profile.behavior?.reelSpeedScale??1;
    return this.reelBaseSpeed*this.efficiency*scale*(this.reelResistance?.reelSpeedScale??1);
  }
  get damageRateScale(){return this.turnEffect?.damageRateScale??1;}
  get fishMoveSpeed(){
    if(this.fishPhase==='near-dash')return this.profile.behavior.nearDash.speed*this.fishSpeedScale;
    const resistance=this.reelResistance;
    const scale=resistance?Math.min(1,this.fishSpeedScale+resistance.slowdownOffset):this.fishSpeedScale;
    const turn=this.turnEffect;
    return (turn?.speed??this.profile.speed)*scale*(turn?.fishSpeedScale??1);
  }
  get active(){return this.state!=='idle';}
  get struggling(){return PHASES.includes(this.fishPhase)||this.fishPhase==='last-burst'||this.fishPhase==='near-dash';}
  get pendingNearDash(){return this.nearDashUsed?null:this.profile.behavior?.nearDash;}
  get struggleDurations(){const s=this.profile.struggle;return s.durations??[s.firstDuration,s.secondDuration];}
  randomUnit(){return Math.max(0,Math.min(1,this.random()));}
  get ownerState(){return {fishName:this.forcedFish?.name??null,remaining:this.forcedRemaining};}
  setForcedFish(name){
    const fish=FISH_SPECIES.find(f=>f.name===name);
    if(this.state!=='idle'||!fish)return false;
    this.forcedFish=fish;this.forcedRemaining=10;return true;
  }
  restoreOwnerState({fishName,remaining}){
    if(this.state!=='idle'||!Number.isInteger(remaining)||remaining<0||remaining>10)throw TypeError('Invalid owner state');
    const fish=FISH_SPECIES.find(f=>f.name===fishName);
    if(remaining>0&&!fish)throw TypeError('Unknown owner fish');
    this.forcedFish=remaining>0?fish:null;this.forcedRemaining=remaining;
  }
  cast(now,yaw,{encounters=this.encounters,selectFish=pickFish,equipment={lineMaximum:100,reelBaseSpeed:3.75,fishSpeedScale:1}}={}){
    this.advance(now);if(this.state!=='idle')return false;
    if(!Number.isFinite(equipment.lineMaximum)||equipment.lineMaximum<100||!Number.isFinite(equipment.reelBaseSpeed)||equipment.reelBaseSpeed<3.75||!Number.isFinite(equipment.fishSpeedScale)||equipment.fishSpeedScale<=0||equipment.fishSpeedScale>1)throw TypeError('Invalid equipment stats');
    const regenBonus=equipment.regenBonus??0;
    if(!Number.isFinite(regenBonus)||regenBonus<0)throw TypeError('Invalid regeneration bonus');
    this.regenAmount=FISHING.regenAmount+regenBonus;
    this.lineMaximum=equipment.lineMaximum;this.reelBaseSpeed=equipment.reelBaseSpeed;this.fishSpeedScale=equipment.fishSpeedScale;
    this.forcedCastFish=this.forcedRemaining>0?this.forcedFish:null;
    if(this.forcedCastFish)this.profile=this.forcedCastFish;
    else if(this.randomSpecies)this.profile=selectFish(this.randomUnit(),this.fishPool,encounters);
    this.state='casting';this.castYaw=yaw;this.rodYaw=yaw;
    this.fishX=this.player.x-Math.sin(yaw)*FISHING.distance;this.fishZ=this.player.z-Math.cos(yaw)*FISHING.distance;
    this.castAt=now;this.biteAt=now+this.timing.minWait+this.randomUnit()*(this.timing.maxWait-this.timing.minWait);this.hookDeadline=this.biteAt+this.timing.hookWindow;
    this.catchAt=null;this.reeling=false;this.outcome=null;this.failure=null;
    this.durability=this.lineMaximum;this.fishStamina=this.profile.stamina;this.fishPhase=null;this.phaseEndsAt=Infinity;this.round=0;
    this.damageClock=0;this.staminaClock=0;this.lastDamageAt=null;this.nextRegenAt=Infinity;
    this.lastBurstUsed=false;this.nearDashUsed=false;this.interruptedLeg=null;
    this.resetSpecials();this.resetShore();
    this.events.push({type:'cast',at:now});return true;
  }
  hook(now){
    this.advance(now);if(this.state!=='bite')return false;
    this.state='fighting';this.reeling=false;this.resistanceBroken=false;this.outwardMeters=0;
    this.exhaustedReelTime=0;
    if(this.profile.behavior?.initialHold&&this.fishStamina>EPS)this.fishPhase='initial-hold';
    else this.beginRound(now);
    this.events.push({type:'hooked',at:now});return true;
  }
  tryLastBurst(t){
    const b=this.profile.behavior?.lastBurst;
    if(!b||this.lastBurstUsed||this.state!=='fighting'||this.fishPhase!=='exhausted'||this.fishStamina>EPS||this.distance>b.distance+EPS)return false;
    this.lastBurstUsed=true;this.resetSpecials();this.fishPhase='last-burst';this.roundYaw=this.fishYaw;this.phaseSide=this.randomUnit()<.5?1:-1;this.chooseDirection();this.phaseEndsAt=t+b.duration;
    this.events.push({type:'last-burst',at:t});return true;
  }
  tryNearDash(t){
    const dash=this.pendingNearDash;
    if(!dash||this.state!=='fighting'||this.distance>dash.distance+EPS)return;
    this.nearDashUsed=true;
    // Pause the current leg. Rest and exhaustion have no leg to resume.
    this.interruptedLeg=this.struggling?{
      remaining:Math.max(0,this.phaseEndsAt-t),side:this.phaseSide,yaw:this.struggleYaw,roundYaw:this.roundYaw
    }:null;
    this.fishStamina=Math.min(this.profile.stamina,this.fishStamina+dash.recovery);
    this.retrieval=null;this.exhaustedHit=false;
    this.fishPhase='near-dash';this.phaseEndsAt=t+dash.duration;
    this.roundYaw=this.fishYaw;this.phaseSide=this.randomUnit()<.5?1:-1;this.chooseDirection(dash);
    this.events.push({type:'near-dash',at:t});
  }
  finishNearDash(t){
    const leg=this.interruptedLeg;this.interruptedLeg=null;
    if(!leg){this.beginRound(t);return;}
    this.fishPhase=PHASES[this.phaseIndex];this.phaseEndsAt=t+leg.remaining;
    this.phaseSide=leg.side;this.struggleYaw=leg.yaw;this.roundYaw=leg.roundYaw;
  }
  beginRound(t){
    this.resetSpecials();
    if(this.fishStamina<=EPS){this.fishStamina=0;this.fishPhase='exhausted';this.phaseEndsAt=Infinity;return;}
    this.round++;this.roundYaw=this.fishYaw;this.phaseSide=this.randomUnit()<.5?1:-1;
    this.phaseIndex=0;this.fishPhase=PHASES[0];this.chooseDirection();this.phaseEndsAt=t+this.struggleDurations[0];
  }
  // Species angles start at the left/right lateral axis and turn toward forward.
  chooseDirection(s=this.profile.struggle){const sideAngle=s.minAngle+this.randomUnit()*(s.maxAngle-s.minAngle);this.struggleYaw=this.roundYaw+this.phaseSide*(90-sideAngle)*Math.PI/180;}
  turnDirection(){
    this.phaseSide*=-1;
    if(this.fishPhase==='near-dash'){this.chooseDirection(this.profile.behavior.nearDash);return;}
    const {turnBoost,turnPace,turnDebuff}=this.profile.behavior??{};
    const effect=turnBoost??turnPace;
    this.activeTurn=effect&&this.randomUnit()<effect.chance?effect:null;
    this.chooseDirection(this.activeTurn&&turnBoost?turnBoost:this.profile.struggle);
    this.turnDebuffActive=!!turnDebuff&&this.randomUnit()<turnDebuff.chance;
  }
  nextLeg(t){
    this.fishPhase=PHASES[this.phaseIndex];this.turnDirection();
    this.phaseEndsAt=t+(this.turnEffect?.duration??this.struggleDurations[this.phaseIndex]);
  }
  resetShore(){
    this.shoreContact=false;this.exhaustedHit=false;this.retrieval=null;
    this.nextShoreHitAt=-Infinity;this.staminaBlockedUntil=-Infinity;
  }
  hitShore(t){
    this.nextShoreHitAt=t+FISHING.shoreHitInterval;
    if(this.fishStamina<=EPS){
      // A special last burst may still need to turn, but cannot charge a second hit.
      if(this.exhaustedHit){if(this.struggling)this.turnDirection();return;}
      this.exhaustedHit=true;
    }
    this.staminaBlockedUntil=t+FISHING.shoreStaminaGrace;
    this.durability=Math.max(0,this.durability-FISHING.shoreHitDamage);this.lastDamageAt=t;this.nextRegenAt=t+FISHING.regenDelay;
    this.events.push({type:'shore-hit',at:t,amount:FISHING.shoreHitDamage});
    if(this.durability<=EPS){this.durability=0;this.fail('line-broken',t);return;}
    // A collision changes direction only: no phase advance, pause or clock reset.
    if(this.struggling)this.turnDirection();
  }
  transition(t){
    while(this.state==='fighting'&&t>=Math.min(this.nextDashAt,this.phaseEndsAt)-EPS){
      if(this.nextDashAt<=this.phaseEndsAt&&this.fishPhase==='rest'){
        const at=this.nextDashAt;this.nextDashAt+=1;this.restDash(at);continue;
      }
      const end=this.phaseEndsAt;
      if(this.fishPhase==='initial-hold')this.beginRound(end);
      else if(this.fishPhase==='near-dash')this.finishNearDash(end);
      else if(this.fishPhase==='last-burst'){this.fishPhase='exhausted';this.phaseEndsAt=Infinity;this.resetSpecials();}
      else if(this.struggling){
        this.phaseIndex++;
        if(this.phaseIndex<this.struggleDurations.length){
          const pause=this.profile.struggle.switchPause||0;
          if(pause>0){this.resetSpecials();this.fishPhase='switch-pause';this.phaseEndsAt=end+pause;}
          else this.nextLeg(end);
        }
        else{
          this.resetSpecials();this.fishPhase='rest';this.phaseEndsAt=end+this.profile.restDuration;
          if(this.profile.behavior?.restDash)this.nextDashAt=end+1;
        }
      }
      else if(this.fishPhase==='switch-pause')this.nextLeg(end);
      else if(this.fishPhase==='rest')this.beginRound(end);else break;
    }
  }
  setRodYaw(yaw,now){this.advance(now);if(this.state==='fighting')this.rodYaw=yaw;}
  setReeling(v,now){
    this.advance(now);
    const next=!!v&&this.state==='fighting';
    if(this.fishPhase==='initial-hold'&&next!==this.reeling)
      this.phaseEndsAt=next?now+this.profile.behavior.initialHold.duration:Infinity;
    if(!next)this.resistanceTime=0;
    this.reeling=next;
  }
  restore(t){
    if(this.durability>=this.lineMaximum-EPS){this.durability=this.lineMaximum;this.nextRegenAt=Infinity;return;}
    if(t+EPS<this.nextRegenAt)return;
    const n=Math.floor((t-this.nextRegenAt+EPS)/FISHING.regenInterval)+1;
    this.durability=Math.min(this.lineMaximum,this.durability+n*this.regenAmount);this.nextRegenAt+=n*FISHING.regenInterval;
    if(this.durability===this.lineMaximum)this.nextRegenAt=Infinity;
  }
  fail(reason,t){
    this.resetSpecials();this.resetShore();
    this.failure={reason,at:t,distance:this.distance,position:{x:this.fishX,z:this.fishZ}};
    this.state='idle';this.reeling=false;this.outcome=reason;this.fishPhase=null;this.phaseEndsAt=Infinity;
    this.fishX=this.player.x;this.fishZ=this.player.z;this.events.push({type:reason==='missed'?'missed':'failed',reason,at:t});
  }
  caught(t){
    if(this.requireNet){this.resetSpecials();this.state='net-ready';this.reeling=false;this.fishPhase=null;this.phaseEndsAt=Infinity;this.catchAt=t;this.events.push({type:'net-ready',at:t});return;}
    this.confirmCatch(t);
  }
  confirmCatch(t){
    if(this.forcedCastFish&&this.forcedCastFish===this.forcedFish){
      this.forcedRemaining--;if(this.forcedRemaining===0)this.forcedFish=null;
      this.forcedCastFish=null;
    }
    this.resetSpecials();
    this.lastCatchName=this.profile.name;this.lastCatchColor=this.profile.catchColor||DEFAULT_CATCH_COLOR;
    const d=this.distance;
    if(d<=EPS){
      // A rest dash can end exactly on the player before reeling resumes.
      this.fishX=this.player.x-Math.sin(this.castYaw)*FISHING.catchDistance;
      this.fishZ=this.player.z-Math.cos(this.castYaw)*FISHING.catchDistance;
    }else{
      this.fishX=this.player.x+(this.fishX-this.player.x)*FISHING.catchDistance/d;
      this.fishZ=this.player.z+(this.fishZ-this.player.z)*FISHING.catchDistance/d;
    }
    this.catchAt=t;this.lastCatchAt=t;this.state='caught';this.reeling=false;this.catches++;this.outcome='caught';this.fishPhase=null;this.phaseEndsAt=Infinity;this.events.push({type:'caught',at:t});
  }
  followShore(step){
    const grace=FISHING.landGraceDistance;
    this.retrieval??=shoreRoute({x:this.fishX,z:this.fishZ},this.player,this.isWater,this.maxDistance,grace);
    const target=this.retrieval.at(-1);
    if(!target)return {event:null,fraction:1};
    const dx=target.x-this.fishX,dz=target.z-this.fishZ,length=Math.hypot(dx,dz);
    const scale=Math.min(1,step/length),x=this.fishX+dx*scale,z=this.fishZ+dz*scale;
    if(Math.hypot(x-this.player.x,z-this.player.z)>grace&&!this.isWater(x,z)){
      this.retrieval=null;
      return {event:null,fraction:1};
    }
    this.fishX=x;this.fishZ=z;this.shoreContact=false;
    if(scale===1)this.retrieval.pop();
    if(this.distance<=grace)this.retrieval=null;
    return {event:null,fraction:Math.min(1,length/step)};
  }
  specialDamage(t,amount,type){
    this.durability=Math.max(0,this.durability-amount);this.lastDamageAt=t;this.nextRegenAt=t+FISHING.regenDelay;
    this.events.push({type,at:t,amount});
    if(this.durability<=EPS){this.durability=0;this.fail('line-broken',t);}
  }
  restDash(t){
    const dash=this.profile.behavior.restDash;
    if(this.randomUnit()>=dash.chance)return;
    const yaw=this.randomUnit()*2*Math.PI;
    this.specialDamage(t,dash.damage,'rest-dash');
    if(this.state!=='fighting')return;
    // Keep the instantaneous displacement inside the same shoreline and distance limits.
    const steps=Math.ceil(dash.distance/.05),step=dash.distance/steps;
    const dx=Math.sin(yaw)*step,dz=Math.cos(yaw)*step;
    for(let i=0;i<steps;i++){
      const {event}=this.displace(dx,dz,t);
      if(event==='shore-hit'){this.hitShore(t);break;}
      if(event==='caught'){this.caught(t);break;}
      if(event==='escaped'){this.fail(event,t);break;}
      if(this.shoreContact)break;
    }
  }
  move(dt,t){
    if(this.retrieval&&this.fishPhase==='exhausted'&&this.reeling)return this.followShore(dt*this.speed);
    const x=this.fishX-this.player.x,z=this.fishZ-this.player.z,d=Math.hypot(x,z);
    let vx=0,vz=0;if(this.struggling){vx=-Math.sin(this.struggleYaw)*this.fishMoveSpeed;vz=-Math.cos(this.struggleYaw)*this.fishMoveSpeed;}
    if(this.reeling&&d>EPS){const speed=this.speed;vx-=x/d*speed;vz-=z/d*speed;}
    const run=this.struggling&&this.profile.behavior?.outwardDamage;
    const dx=vx*dt,dz=vz*dt;
    if(!run)return this.displace(dx,dz,t);
    // Split at the next roll so a break stops motion immediately. Credit only
    // actual radial gains after reeling, shoreline and escape clamps.
    const next=d+(run.distance-this.outwardMeters);
    const part=Math.hypot(x+dx,z+dz)>=next?circleCrossing(x,z,dx,dz,next,false)??1:1;
    const result=this.displace(dx*part,dz*part,t);
    // While pinned between shore hits, consume the full simulation step.
    if(result.event||!this.shoreContact)result.fraction*=part;
    this.outwardMeters+=Math.max(0,this.distance-d);
    if(this.outwardMeters>=run.distance-EPS){
      this.outwardMeters=Math.max(0,this.outwardMeters-run.distance);
      if(this.randomUnit()<run.chance)result.runDamage=run.damage;
    }
    return result;
  }
  displace(dx,dz,t){
    const x=this.fishX-this.player.x,z=this.fishZ-this.player.z,d=Math.hypot(x,z);
    const nd=Math.hypot(x+dx,z+dz);let event=null,fraction=1,travelFraction=null;
    if(nd<=FISHING.catchDistance+EPS&&this.reeling){event='caught';fraction=circleCrossing(x,z,dx,dz,FISHING.catchDistance,true)??1;}
    const burst=this.profile.behavior?.lastBurst;
    if(this.fishPhase==='exhausted'&&!this.lastBurstUsed&&burst&&this.reeling&&d>burst.distance&&nd<=burst.distance+EPS){const u=circleCrossing(x,z,dx,dz,burst.distance,true)??1;if(u<=fraction){event='last-burst';fraction=u;}}
    // Stop exactly at the radius even when the fish swims inward without reeling.
    const dash=this.pendingNearDash;
    if(dash&&d>dash.distance&&d-dash.distance<=Math.hypot(dx,dz)+EPS){
      const u=circleCrossing(x,z,dx,dz,dash.distance,true)??(nd<=dash.distance+EPS?1:null);
      if(u!==null&&u<=fraction){event='near-dash';fraction=u;}
    }
    if(nd>this.maxDistance+EPS){const u=circleCrossing(x,z,dx,dz,this.maxDistance,false)??1;if(u<=fraction){event='escaped';fraction=u;}}
    const isLand=u=>Math.hypot(x+dx*u,z+dz*u)>FISHING.landGraceDistance+EPS&&!this.isWater(this.player.x+x+dx*u,this.player.z+z+dz*u);
    if(isLand(1)){
      if(this.fishPhase==='exhausted'&&this.exhaustedHit)return this.followShore(Math.hypot(dx,dz));
      let low=0,high=1;for(let i=0;i<26;i++){const mid=(low+high)/2;if(isLand(mid))high=mid;else low=mid;}
      if(high<=fraction){
        travelFraction=low;
        this.shoreContact=true;
        if(t+EPS>=this.nextShoreHitAt){event='shore-hit';fraction=high;}
        // Between impacts the fish stays at the last wet point and consumes
        // simulation time; the next .1-second retry can turn and charge again.
        else{event=null;fraction=1;}
      }
    }else if(Math.hypot(dx*fraction,dz*fraction)>EPS)this.shoreContact=false;
    const travel=travelFraction??fraction;this.fishX+=dx*travel;this.fishZ+=dz*travel;return {event,fraction};
  }
  drainStamina(t,amount){
    this.staminaClock=Math.max(0,this.staminaClock-1);this.fishStamina=Math.max(0,this.fishStamina-amount);
    if(this.fishStamina<=EPS){this.fishStamina=0;this.fishPhase='exhausted';this.phaseEndsAt=Infinity;this.resetSpecials();this.events.push({type:'exhausted',at:t});this.tryLastBurst(t);}
  }
  simulate(from,to){
    let cursor=from;
    while(this.state==='fighting'&&cursor<to-EPS){
      this.transition(cursor);this.tryLastBurst(cursor);
      if(this.state!=='fighting')break;
      this.tryNearDash(cursor);
      if(this.fishPhase==='exhausted'&&!this.reeling){this.restore(to);break;}
      const active=(this.struggling||this.fishPhase==='initial-hold')&&this.reeling;
      const exhaustedPull=this.reeling&&this.exhaustedReel;
      const band=active&&this.struggling&&cursor+EPS>=this.staminaBlockedUntil&&this.fishPhase!=='last-burst'?staminaDrain(this.struggleAngle):null,damageRate=this.damageRateScale;
      // Freeze partial drain progress during the grace window, including
      // a tick coincident with impact; resume only after the window ends.
      if(band&&this.staminaClock>=1-EPS){this.drainStamina(cursor,band.amount);continue;}
      let dt=Math.min(STEP,to-cursor,this.phaseEndsAt-cursor,this.nextDashAt-cursor);
      // Split the movement step exactly at release. Turns keep progress,
      // while releasing the reel or resting resets only unfinished progress.
      const resistance=this.reeling&&this.struggling&&this.reelResistance;
      if(resistance)dt=Math.min(dt,resistance.duration-this.resistanceTime);
      if(this.nextShoreHitAt>cursor+EPS)dt=Math.min(dt,this.nextShoreHitAt-cursor);
      if(this.staminaBlockedUntil>cursor+EPS)dt=Math.min(dt,this.staminaBlockedUntil-cursor);
      if(active)dt=Math.min(dt,(this.profile.strength.interval-this.damageClock)/damageRate);
      if(exhaustedPull)dt=Math.min(dt,exhaustedPull.interval-this.exhaustedReelTime);
      if(band)dt=Math.min(dt,(1-this.staminaClock)*band.interval);
      if(this.nextRegenAt>cursor+EPS)dt=Math.min(dt,this.nextRegenAt-cursor);else this.restore(cursor);
      if(dt<EPS)dt=Math.min(STEP,to-cursor);
      const result=this.move(dt,cursor);dt*=result.fraction;cursor+=dt;
      if(resistance){
        this.resistanceTime+=dt;
        if(this.resistanceTime>=resistance.duration-EPS)this.resistanceBroken=true;
      }
      if(active)this.damageClock+=dt*damageRate;if(band)this.staminaClock+=dt/band.interval;
      // The exhausted fish has a separate pull timer. A final tick can break
      // the line at the net boundary before the catch is registered.
      if(exhaustedPull){
        this.exhaustedReelTime+=dt;
        if(this.exhaustedReelTime>=exhaustedPull.interval-EPS){
          this.exhaustedReelTime=Math.max(0,this.exhaustedReelTime-exhaustedPull.interval);
          this.specialDamage(cursor,exhaustedPull.amount,'exhausted-reel');
          if(this.state!=='fighting')break;
        }
      }
      if(result.runDamage){
        this.specialDamage(cursor,result.runDamage,'outward-damage');
        if(this.state!=='fighting')break;
      }
      if(result.event==='last-burst'){this.tryLastBurst(cursor);continue;}
      if(result.event==='near-dash')this.tryNearDash(cursor);
      else if(result.event==='shore-hit'){this.hitShore(cursor);if(this.state!=='fighting')break;}
      else if(result.event){if(result.event==='caught')this.caught(cursor);else this.fail(result.event,cursor);break;}
      if(active&&this.damageClock>=this.profile.strength.interval-EPS){
        this.damageClock=Math.max(0,this.damageClock-this.profile.strength.interval);
        this.durability=Math.max(0,this.durability-this.profile.strength.amount);this.lastDamageAt=cursor;this.nextRegenAt=cursor+FISHING.regenDelay;
        if(this.durability<=EPS){this.durability=0;this.fail('line-broken',cursor);break;}
      }
      if(band&&cursor+EPS>=this.staminaBlockedUntil&&this.staminaClock>=1-EPS)this.drainStamina(cursor,band.amount);
      this.restore(cursor);
    }
    if(this.state==='fighting')this.transition(to);
  }
  advance(now){
    if(this.lastTime!==null&&now<this.lastTime)return;
    const previous=this.lastTime??now;this.lastTime=now;
    if(this.state==='casting'&&now>=this.castAt+FISHING.flight)this.state='waiting';
    if(this.state==='waiting'&&now>=this.biteAt){this.state='bite';this.events.push({type:'bite',at:this.biteAt});}
    if(this.state==='bite'&&now>this.hookDeadline)this.fail('missed',this.hookDeadline);
    if(this.state==='fighting')this.simulate(previous,now);else this.restore(now);
    if(this.state==='caught'&&now>=this.catchAt+FISHING.recastDelay){this.state='idle';this.fishX=this.player.x;this.fishZ=this.player.z;this.events.push({type:'ready',at:this.catchAt+FISHING.recastDelay});}
  }
  noticeOpacity(now){if(this.lastCatchAt===null)return 0;const age=now-this.lastCatchAt;if(age<FISHING.noticeDelay)return 0;if(age<FISHING.noticeFadeAt)return 1;return Math.max(0,1-(age-FISHING.noticeFadeAt)/FISHING.noticeFadeDuration);}
  drainEvents(){const e=this.events;this.events=[];return e;}
  snapshot(now){return {nextShoreHitAt:Number.isFinite(this.nextShoreHitAt)?this.nextShoreHitAt:null,staminaBlockedUntil:Number.isFinite(this.staminaBlockedUntil)?this.staminaBlockedUntil:null,lastBurstUsed:this.lastBurstUsed,lastBurstActive:this.fishPhase==='last-burst',turnSpecialActive:this.turnSpecialActive,fishMoveSpeed:this.fishMoveSpeed,damageRateScale:this.damageRateScale,ownerMode:this.ownerState,fishName:this.profile.name,lastCatchName:this.lastCatchName,lastCatchColor:this.lastCatchColor,phaseIndex:this.phaseIndex,state:this.state,distance:this.distance,rodYaw:this.rodYaw,fishYaw:this.fishYaw,castYaw:this.castYaw,fishPosition:{x:this.fishX,z:this.fishZ},angle:this.angle,efficiency:this.efficiency,speed:this.speed,reeling:this.reeling,castAt:this.castAt,biteAt:this.biteAt,hookDeadline:this.hookDeadline,catchAt:this.catchAt,lastCatchAt:this.lastCatchAt,catches:this.catches,outcome:this.outcome,failure:this.failure,noticeOpacity:this.noticeOpacity(now),durability:this.durability,durabilityMaximum:this.lineMaximum,reelBaseSpeed:this.reelBaseSpeed,fishSpeedScale:this.fishSpeedScale,durabilityTier:durabilityTier(this.durability,this.lineMaximum),lineColor:LINE_COLORS[durabilityTier(this.durability,this.lineMaximum)],fishStamina:this.fishStamina,fishStaminaMaximum:this.profile.stamina,fishPhase:this.fishPhase,phaseSide:this.phaseSide,phaseRemaining:Number.isFinite(this.phaseEndsAt)?Math.max(0,this.phaseEndsAt-now):null,round:this.round,roundYaw:this.roundYaw,struggleYaw:this.struggling?this.struggleYaw:null,struggleAngle:this.struggleAngle,lastDamageAt:this.lastDamageAt,nextRegenAt:Number.isFinite(this.nextRegenAt)?this.nextRegenAt:null};}
}
