import {ROOM_ID} from './maps/snack-room.js';
import * as THREE from './vendor/three.module.js';
import {FISHING} from './fishing-rules.js';
import {ThreeRodSession,hookScale,trailScale} from './multi-rod-rules.js';
import {createFishingProps} from './fishing-props.js';
import {createWaterEffects} from './water-effects.js';
import {createFishingAudio} from './fishing-audio.js';
import {createResourceScope} from './scene-resources.js';

export function createFishing({scene,camera,player,mapContext,isDiscovered,ownerState={fishName:null,remaining:0},canvas,idleRod,toast,onReady,onCast,onHook,onCaught=()=>{},getTime=()=>performance.now()/1000,prepareCast=()=>({ok:true}),beginFight=()=>({ok:true}),onRoundEnd=()=>({ok:true})}){
 if(!mapContext||typeof mapContext.isWater!=='function')throw TypeError('Fishing requires a map context');
 const now=getTime,{waterLevel,isWater,fishPool,encounters}=mapContext,round=new ThreeRodSession({player,isWater,fishPool,encounters,isDiscovered,ownerState,prepareCast,beginFight,finishFight:onRoundEnd});let reflectionVisibility=[];let session=round.session,disposed=false,pointerX=null,leftHeld=false,reflectionHidden=false,lastTrailAt=-Infinity,lastNetWave=-Infinity,shorelineDistance=4.5,lastShoreYaw=null;
 const dry=mapContext.id===ROOM_ID;
 const root=new THREE.Group();root.name='player-fishing';scene.add(root);const props=createFishingProps(root,{player,waterLevel,groundYaw:mapContext.spawn.yaw}),waves=dry?null:createWaterEffects(root,{waterLevel}),resources=createResourceScope(root),sounds=createFishingAudio();
 const doc=document,status=doc.querySelector('#fishing-status'),notice=doc.querySelector('#catch-notice'),distanceLabel=doc.querySelector('#fish-distance'),meters=doc.querySelector('#fishing-meters'),phaseLabel=doc.querySelector('#fish-phase');
 const stamina=doc.querySelector('#stamina-meter');
 function snackHud(enabled){
   distanceLabel.classList.toggle('snack-target',enabled);
   const label=enabled?'耐力':'鱼耐力';
   stamina.previousElementSibling.textContent=label;
   stamina.setAttribute('aria-label',label);
 }
 if(dry)snackHud(true);
 notice.classList.toggle('rainbow-catch',!!encounters?.exclusive);
 const target=new THREE.Vector3(),projected=new THREE.Vector3(),lastWet=new THREE.Vector3(player.x-Math.sin(mapContext.spawn.yaw)*23,waterLevel+.06,player.z-Math.cos(mapContext.spawn.yaw)*23),up=new THREE.Vector3(0,1,0),hand=new THREE.Vector3();
 const hud=doc.createElement('div');hud.id='rod-slots';hud.className='rod-slots';doc.querySelector('#game').append(hud);const buttons=[0,1,2].map(slot=>{const b=doc.createElement('button');b.type='button';b.dataset.rodSlot=slot;b.hidden=true;b.className='rod-slot';b.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();if(blocked())return;choose(slot,true);canvas.focus({preventScroll:true});});hud.append(b);return b;});
 const netSpot=doc.createElement('button');netSpot.type='button';netSpot.id='net-spot';netSpot.className=dry?'net-spot snack-target':'net-spot';netSpot.hidden=true;netSpot.textContent='点击抄起';netSpot.addEventListener('pointerdown',e=>{if(e.button!==0||blocked())return;e.preventDefault();round.clickNet(now(),true);update(now());canvas.focus({preventScroll:true});});hud.append(netSpot);
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
 const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;},hide=(node,value)=>{if(node.hidden!==value)node.hidden=value;};
 const setStyle=(node,key,value)=>{if(node.style.getPropertyValue(key)!==value)node.style.setProperty(key,value);};
 function blocked(){return disposed||!!doc.querySelector('dialog[open]')||!doc.querySelector('#settings-panel').hidden;}
 function shore(yaw){let wet=null;for(let d=.5;d<=55;d+=.5)if(isWater(player.x-Math.sin(yaw)*d,player.z-Math.cos(yaw)*d)){wet=d;break;}if(wet===null)return Infinity;let dry=wet-.5;for(let i=0;i<20;i++){const d=(dry+wet)/2;if(isWater(player.x-Math.sin(yaw)*d,player.z-Math.cos(yaw)*d))wet=d;else dry=d;}return wet;}
 function surface(s=session,d=s.distance){
   if(s.fishYaw!==lastShoreYaw){shorelineDistance=shore(s.fishYaw);lastShoreYaw=s.fishYaw;}
   const dx=Math.sin(s.fishYaw),dz=Math.cos(s.fishYaw);
   target.set(player.x-dx*d,waterLevel+.06,player.z-dz*d);
   if(!isWater(target.x,target.z)){
     // Lift the scoop over the foil lip. The fight still ends at 1.25 m.
     if(Number.isFinite(shorelineDistance)){
       const reach=Math.max(d,shorelineDistance+(dry?.64:.24));
       target.set(player.x-dx*reach,waterLevel+(dry?.36:.06),player.z-dz*reach);
     }
     if(!isWater(target.x,target.z))target.copy(lastWet);
   }
   lastWet.copy(target);return target;
 }
 function waterPoint(yaw){return isWater(player.x-Math.sin(yaw)*23,player.z-Math.cos(yaw)*23,.98);}
 function choose(slot,held=false){const result=round.choose(slot,now());if(!result.ok&&result.error)toast(result.error);update(now());if(result.ok&&held){leftHeld=true;session.setReeling(true,now());}return result.ok;}
 function key(e){if(disposed)return false;if(e.code!=='Space')return false;if(e.repeat)return true;const t=now();update(t);if(round.selected)return true;if(round.rods.length===3){toast(dry?'最多同时抛出3根竿 · 点击上钩的竿开始收线':'最多同时抛出3根竿 · 点击咬钩的竿开始拉鱼');return true;}const yaw=camera.rotation.y;if(!waterPoint(yaw)){toast(mapContext.labels.castHint);return true;}const result=round.cast(t,yaw);if(result.ok){pointerX=null;onCast();update(t);}else if(result.error)toast(result.error);return true;}
 function mouseButtons(e){if(disposed||(e.pointerType&&e.pointerType!=='mouse')||!Number.isInteger(e.buttons))return;leftHeld=(e.buttons&1)!==0;if(round.state==='fighting'&&session.reeling!==leftHeld)session.setReeling(leftHeld,now());}
 function pointerMove(e){if(disposed)return;mouseButtons(e);if(round.state!=='fighting'){pointerX=e.clientX;return;}const dx=Number.isFinite(e.movementX)&&e.movementX!==0?e.movementX:pointerX===null?0:e.clientX-pointerX;pointerX=e.clientX;if(dx)session.setRodYaw(session.rodYaw-dx*.006,now());}
 function pointerDown(e){if(disposed||e.button!==0)return false;const t=now();update(t);if(round.net){const rect=canvas.getBoundingClientRect();projected.copy(surface()).project(camera);const x=rect.left+(projected.x+1)*rect.width/2,y=rect.top+(1-projected.y)*rect.height/2;const hit=Math.hypot(e.clientX-x,e.clientY-y)<=55;if(round.clickNet(t,hit)){update(t);return true;}return round.state!=='fighting';}mouseButtons(e);if(round.state==='fighting'){session.setReeling(true,t);canvas.setPointerCapture(e.pointerId);canvas.focus();return true;}const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(props.ground.filter(p=>p.rod.visible).map(p=>p.hit),false);if(hits.length){choose(hits[0].object.userData.rodSlot,true);return true;}return false;}
 function release(){if(disposed)return;leftHeld=false;session.setReeling(false,now());pointerX=null;}
 function view(){if(disposed||!round.selected)return null;const stage=round.state;if(!['fighting','net-ready','net-scooping','net-struggling','caught'].includes(stage))return null;surface();hand.copy(target).sub(player);return {yaw:Math.atan2(-hand.x,-hand.z),pitch:Math.atan2(hand.y,Math.hypot(hand.x,hand.z))};}
 function project(node,point){projected.copy(point).project(camera);const visible=projected.z>=-1&&projected.z<=1&&Math.abs(projected.x)<.98&&Math.abs(projected.y)<.98;if(visible){setStyle(node,'left',(projected.x+1)*50+'%');setStyle(node,'top',(1-projected.y)*50+'%');}hide(node,!visible);}
 function updateDistanceLabel(){if(disposed)return;for(let i=0;i<3;i++){const r=round.rods.find(r=>r.slot===i),b=buttons[i];if(!r||r.session.state==='casting'){hide(b,true);continue;}props.projectedPoint(i,target);project(b,target);const bite=r.session.state==='bite';b.classList.toggle('biting',bite);b.setAttribute('aria-label','鱼竿'+(i+1)+(bite?(dry?'上钩，点击开始收线':'咬钩，点击开始拉鱼'):'等待咬钩'));text(b,'竿'+(i+1)+(bite?' · '+Math.max(0,r.session.hookDeadline-now()).toFixed(1)+'秒':' · 静候'));}if(round.net?.state==='net-ready')project(netSpot,surface());else hide(netSpot,true);const distanceSession=round.state==='fighting'?session:!round.selected?round.rods.filter(r=>['waiting','bite'].includes(r.session.state)).at(-1)?.session:null;if(distanceSession){project(distanceLabel,surface(distanceSession));text(distanceLabel,distanceSession.distance.toFixed(1)+' 米');}else hide(distanceLabel,true);}
 function updateMeters(resource){hide(meters,round.state!=='fighting');setStyle(meters,'--line-color',resource.lineColor);const values=[['line',resource.durability,resource.durabilityMaximum],['stamina',resource.fishStamina,resource.fishStaminaMaximum]];for(const [id,value,max]of values){setStyle(doc.querySelector('#'+id+'-fill'),'width',value/max*100+'%');text(doc.querySelector('#'+id+'-value'),value.toFixed(1)+' / '+max);const meter=doc.querySelector('#'+id+'-meter');for(const [key,v]of [['aria-valuemax',max],['aria-valuenow',value.toFixed(1)]])if(meter.getAttribute(key)!==String(v))meter.setAttribute(key,String(v));}
  if(session.fishPhase==='initial-hold'){
   const hold=session.profile.behavior.initialHold;
   text(phaseLabel,resource.reeling?'连续收线中 · 还需 '+resource.phaseRemaining.toFixed(2)+' 秒':'按住收线 '+hold.duration+' 秒 · 松开重新计时');
  }else if(session.struggling){
   const label=session.fishPhase==='near-dash'?'近岸冲刺 · ':resource.lastBurstActive?'最后挣扎 · ':resource.turnSpecialActive?'特殊挣扎 · ':'';
   text(phaseLabel,label+(session.phaseSide>0?'← 向左挣扎':'向右挣扎 →')+' · 削耐方向差 '+resource.struggleAngle.toFixed(0)+'° · '+resource.phaseRemaining.toFixed(1)+' 秒');
  }else if(session.fishPhase==='exhausted'){
   const dash=session.pendingNearDash,burst=session.profile.behavior?.lastBurst,pull=session.exhaustedReel;
   const hint=pull?'收线减速'+Math.round((1-pull.reelSpeedScale)*100)+'% · 每收线'+pull.interval+'秒扣'+pull.amount+'点线韧性':
     dash?'收至'+dash.distance+'米触发近岸冲刺':burst&&!resource.lastBurstUsed?'收至'+burst.distance+'米触发最后挣扎':'永久休息';
   text(phaseLabel,'耐力耗尽 · '+hint);
  }else text(phaseLabel,session.fishPhase==='switch-pause'?'换边停顿 · '+resource.phaseRemaining.toFixed(1)+' 秒':session.fishPhase==='rest'?'休息中 · '+resource.phaseRemaining.toFixed(1)+' 秒':'收竿中');
 }
 let activeWater=mapContext.water;
 function fitToWater(s){
  s.retrieval=null;
  if(isWater(s.fishX,s.fishZ)||s.distance<=FISHING.landGraceDistance)return;
  // Search the same line-length arc in both directions, nearest angles first.
  const yaw=s.fishYaw,d=s.distance;
  for(let i=1;i<=180;i++)for(const side of [-1,1]){
   const a=yaw+side*i*Math.PI/180,x=player.x-Math.sin(a)*d,z=player.z-Math.cos(a)*d;
   if(isWater(x,z,.96)){s.fishX=x;s.fishZ=z;return;}
  }
 }
 function update(t){
  if(disposed)return;
  // A narrower view can put a live cast behind the bank. Re-seat only those
  // endpoints before the next simulation step, without a synthetic shore hit.
  if(activeWater!==mapContext.water){
   activeWater=mapContext.water;lastShoreYaw=null;
   for(const rod of round.rods)fitToWater(rod.session);
   if(round.state==='fighting')fitToWater(round.session);
  }
  round.advance(t);session=round.session;
  const events=round.drainEvents(),lossMessages=events.length?[]:null;
  let lingering=false,missed=false;
  for(const e of events){
   if(e.type==='hooked'){sounds.play('hooked');pointerX=null;lastTrailAt=-Infinity;waves?.pulse('hook',surface(),e.at,hookScale(session.profile.name));onHook();toast('已提竿 · 移动鼠标转竿，按住左键收线');}
   if(e.type==='missed'){missed=true;lingering||=e.lingering;lossMessages.push('竿'+(e.slot+1)+'错过咬钩');}
   if(e.type==='rest-dash')toast(e.session.profile.name+' 突然游动 · 线韧性 -'+e.amount);
   if(e.type==='shore-hit')toast((dry?'撞到袋壁':'鱼撞岸')+' · 线韧性 -'+e.amount);
   if(e.type==='failed'){if(e.reason==='line-broken')sounds.play('broken');const messages=dry?{'line-broken':'鱼线断了',escaped:'薯片超出50米',landed:'薯片落在袋口外','net-timeout':'未及时抄起薯片','net-escaped':'薯片掉出抄网'}:{'line-broken':'鱼线断了',escaped:`鱼跑出${session.maxDistance}米`,landed:'鱼跑到了10米外陆地','net-timeout':'未及时抄鱼，鱼逃走了','net-escaped':'未及时确认，鱼从网中逃走了'};if(e.reason!=='interrupted'){lingering||=e.lingering;lossMessages.push(messages[e.reason]||'钓鱼失败');}onReady(session.castYaw);}
   if(e.type==='net-ready'){leftHeld=false;lastNetWave=-Infinity;waves?.pulse('catch',surface(),e.at);toast(dry?'换上抄网 · 10秒内点击标记抄起薯片':'换上抄网 · 10秒内点击水波气泡处');}
   if(e.type==='scoop')props.updateNet.startedAt=e.at;
   if(e.type==='net-struggling')toast(dry?'薯片快掉了 · 2.6秒内再点击一下':'鱼在网里挣扎 · 2.6秒内再点击一下');
   if(e.type==='caught'){onCaught(session.lastCatchName);sounds.play('caught');}
   if(e.type==='ready')onReady(session.castYaw);
   if(e.type==='exhausted')toast(dry?'耐力已耗尽 · 继续收线':'鱼已耗尽耐力 · 继续收线');
   if(e.type==='settled'&&e.result?.destroyed)lossMessages.push(e.result.name+'耐久耗尽 · 已卸下');
  }
  if(lossMessages?.length){
   if(lingering)lossMessages.push(dry?'薯片还在附近':'鱼还在四周徘徊','下一竿有60%机会再遇到它');
   else if(missed)lossMessages.push('可补抛，补抛消耗1个亮片');
   else if(events.some(e=>e.type==='failed'&&e.reason!=='interrupted'))lossMessages.push('空格重新抛竿');
   toast(lossMessages.join(' · '));
  }
  for(const r of round.rods)if(!r.landed&&t>=r.session.castAt+FISHING.flight){r.landed=true;if(t-r.session.castAt-FISHING.flight<1.15)waves?.pulse('landing',surface(r.session),r.session.castAt+FISHING.flight);}
  if(round.state==='fighting'&&(session.reeling||session.struggling)&&t-lastTrailAt>=.18){lastTrailAt=t;waves?.pulse('trail',surface(),t,(.8+session.efficiency*.24)*(session.struggling?trailScale(session.fishMoveSpeed):1),session.struggling?session.struggleYaw:session.fishYaw+Math.PI);}
  if(round.net&&t-lastNetWave>=.28){lastNetWave=t;waves?.pulse('net',surface(),t,round.state==='net-struggling'||(props.detailedNet&&round.state==='net-scooping')?1:.65);}
  waves?.update(t);const resource=round.snapshot(t);updateMeters(resource);text(notice,(resource.lastCatchName||'')+'已被钓');setStyle(notice,'color',resource.lastCatchColor);setStyle(notice,'opacity',String(resource.noticeOpacity));hide(notice,resource.noticeOpacity===0);
  const stage=round.state;let message='空格抛竿 · 23米 · 最多3根竿';if(stage==='casting')message='抛竿中…';if(stage==='waiting')message=round.rods.length===3?'三竿静候咬钩 · 点击咬钩的竿':`静候咬钩 · ${round.rods.length}/3根竿 · 空格再抛`;if(stage==='bite')message=(dry?'薯片上钩':'有鱼咬钩')+' · 3.7秒内点击对应的地面鱼竿';if(stage==='fighting')message=`${session.reeling?'正在收线':'按住左键收线'} · ${session.distance.toFixed(2)}米 · 效率${Math.round(session.efficiency*100)}%`;if(stage==='net-ready')message=(dry?'点击标记抄起薯片 · ':'点击水波气泡处抄鱼 · ')+Math.max(0,round.net.deadline-t).toFixed(1)+'秒';if(stage==='net-scooping')message='抄网从右侧兜住…';if(stage==='net-struggling')message=(dry?'薯片快掉了 · 再点击一下 ':'鱼在网里挣扎 · 再点击一下 ')+Math.max(0,round.net.deadline-t).toFixed(1)+'秒';if(stage==='caught')message='钓获成功 · 收回抄网';text(status,message);if(status.dataset.state!==stage)status.dataset.state=stage;
  props.hide();props.updateGround(round.rods,t);idleRod.visible=!round.selected&&round.rods.length<3&&!round.rods.some(r=>r.session.state==='casting');canvas.style.cursor=stage==='fighting'?'crosshair':'grab';
  if(round.net||stage==='caught'){props.updateNet(stage,surface(),session.fishYaw,t);if(dry)props.bubbles.visible=false;idleRod.visible=false;}
  else if(round.selected||session.state==='casting'&&round.rods.some(r=>r.session===session)){const tip=props.updateHeld(session,t);surface();if(session.state==='casting'){const p=Math.min(1,(t-session.castAt)/FISHING.flight);hand.copy(player).lerp(target,p);hand.y=THREE.MathUtils.lerp(player.y+.06,waterLevel+.095,p)+Math.sin(p*Math.PI)*2.9;target.copy(hand);}props.mainLine.line.material.color.set(resource.lineColor);props.drawLine(props.mainLine,tip,target,stage==='fighting'?.055:.3);}
  if(reflectionHidden){props.hide();idleRod.visible=false;}
 }
 return {key,pointerMove,pointerDown,mouseButtons,release,view,update,updateDistanceLabel,
  interrupt(){if(disposed)return;round.interrupt(now());update(now());},pauseAudio:()=>sounds.pause(),resumeAudio:()=>sounds.resume(),
  dispose(){if(disposed)return;disposed=true;if(dry)snackHud(false);hud.remove();waves?.dispose();props.setWaitingModel();props.setNetModel();resources.dispose();sounds.dispose();hide(distanceLabel,true);hide(meters,true);hide(notice,true);idleRod.visible=true;},
  setForcedFish:name=>round.setForcedFish(name),getOwnerState:()=>round.ownerState,isFighting:()=>!disposed&&round.state==='fighting',isActive:()=>!disposed&&round.active,
  hideReflection(){if(disposed)return;reflectionHidden=true;const objects=[props.held,props.mainLine.line,props.net,props.bubbles,...props.ground.flatMap(p=>[p.rod,p.line,p.marker])];reflectionVisibility=objects.map(o=>[o,o.visible]);const wetNet=props.detailedNet&&props.net.visible;props.hide();props.net.visible=wetNet;waves?.hide();},restoreReflection(){if(disposed)return;reflectionHidden=false;for(const [o,visible]of reflectionVisibility)o.visible=visible;idleRod.visible=!round.selected&&round.rods.length<3&&!round.rods.some(r=>r.session.state==='casting');waves?.show();},
  presentation:()=>({props,s:session,waves}),
  getState:()=>({...round.snapshot(now()),lure:round.selected?.lure??round.rods.at(-1)?.lure??null,visuals:{audio:sounds.snapshot(),fishModelCount:scene.getObjectsByProperty('name','tilapia').length,shorelineDistance,rodLift:props.held.rotation.x,retrievalProgress:0,lineVisible:props.mainLine.line.visible,lineColor:props.mainLine.line.material.color.getHexString(),lineEnd:Array.from(props.mainLine.data.slice(-3)),lineTip:Array.from(props.mainLine.data.slice(0,3)),waves:waves?.snapshot()??{poolSize:0,active:0,activeParticles:0},groundRodCount:props.ground.filter(p=>p.rod.visible).length,detailedNet:props.detailedNet,netVisible:props.net.visible,bubblesVisible:props.bubbles.visible,netRoll:props.net.rotation.z}})
 };
}
