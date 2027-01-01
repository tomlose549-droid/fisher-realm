import {openPond,finishPond,removePond} from './rendering/waiting-pond.js';
import {restoreQuests} from './quest-rules.js';
import {mapUnlocked} from './shop-progression.js';
import {createSaveSlots} from './save-slots.js';
import {PLAYER_STORAGE_KEY} from './player-storage.js';
import {assetUrl,releaseVersion} from './release-assets.js';
import {WORLD_LOCATIONS,WORLD_IMAGE} from './world-map-data.js';
import {cloudAccount} from './account-session.js';
import {createAccountPanel} from './account-panel.js';

// One track for the lifetime of the page, independent of scene and fishing audio.
function startBackgroundMusic(){
  const track=new Audio();
  track.loop=true;
  track.volume=0.3;
  track.preload='none';
  track.src=assetUrl('./audio/lowkey-lofi.mp3');
  const unlock=new AbortController();
  function play(){
    if(!track.paused)return;
    track.play().then(()=>unlock.abort()).catch(error=>{
      // Browsers may require a user gesture before allowing audible playback.
      if(error.name!=='NotAllowedError')unlock.abort();
    });
  }
  for(const type of ['pointerdown','click','keydown']){
    window.addEventListener(type,play,{capture:true,passive:true,signal:unlock.signal});
  }
  play();
}

const root=document.querySelector('#world-map'),viewport=document.querySelector('#world-viewport'),surface=document.querySelector('#world-surface'),image=document.querySelector('#world-image'),card=document.querySelector('#world-preview'),preview=document.querySelector('#world-preview-image'),status=document.querySelector('#world-status');
let game=null,gamePromise=null,selected=null,busy=false,ready=false,zoom=1,panX=0,panY=0,pinch=null,moved=false;
let hoverTimer,request=0;
const pipeline=()=>import('./rendering/map-loading.js');
function preload(location,mode){
  clearTimeout(hoverTimer);
  const ticket=++request;
  pipeline().then(m=>{if(ticket===request)m.preloadMap(location?.id,mode);}).catch(()=>{});
}
const accountPanel=createAccountPanel({account:cloudAccount,getRuntime:()=>game});
const pointers=new Map(),markers=new Map();let unlockedMaps=new Set(['summer-pond']);
for(const location of WORLD_LOCATIONS){
  const marker=document.createElement('button');marker.type='button';marker.id=location.markerId;marker.className='world-map-point';marker.dataset.mapId=location.id;marker.disabled=true;
  marker.setAttribute('aria-label',location.name+'，第一次点击预览，再次点击进入');marker.setAttribute('aria-controls','world-preview');marker.setAttribute('aria-expanded','false');
  marker.style.left=location.x*100+'%';marker.style.top=location.y*100+'%';marker.append(document.createElement('span'));surface.append(marker);markers.set(location.id,marker);
  marker.addEventListener('pointerenter',()=>{
    if(busy||marker.disabled||selected)return;
    hoverTimer=setTimeout(()=>{if(!busy&&!selected&&!marker.disabled)preload(location,'hover');},500);
  });
  marker.addEventListener('pointerleave',()=>{
    clearTimeout(hoverTimer);
    if(!selected&&!busy)preload(null);
  });
  marker.addEventListener('click',()=>{if(marker.hidden||marker.disabled)return;if(selected?.id!==location.id){select(location);say('再次点击同一个白色光点进入钓点');}else void run('enter');});
}
document.querySelector('#world-version').textContent='V'+releaseVersion();
const fishTypes=document.createElement('p');
fishTypes.id='world-fish-types';
document.querySelector('#world-preview-fallback').after(fishTypes);
const aquariumButton=document.createElement('button');
aquariumButton.type='button';aquariumButton.id='world-aquarium';
aquariumButton.textContent='水族馆';
const warehouseButton=document.querySelector('#world-warehouse');
warehouseButton.before(aquariumButton);
let aquarium=null;
const storeGear=document.createElement('button');
storeGear.type='button';storeGear.id='world-store-tackle';storeGear.hidden=true;
storeGear.textContent='将受限装备存入仓库';
status.after(storeGear);
function say(message){status.textContent=message;storeGear.hidden=true;}
storeGear.addEventListener('click',()=>{
  if(busy||!selected||storeGear.hidden)return;
  const result=game.storeRestrictedTackle(selected.id);
  say(result.ok?'已存入 '+result.count+' 件装备，请再次点击钓点进入。':result.error);
  storeGear.hidden=result.ok;
});
function enableMarkers(){for(const marker of markers.values())marker.disabled=busy||!ready||marker.hidden;}
function syncAccess(quests){unlockedMaps=new Set(WORLD_LOCATIONS.filter(loc=>mapUnlocked(quests,loc.id)).map(loc=>loc.id));for(const [id,marker]of markers){marker.hidden=!unlockedMaps.has(id);marker.setAttribute('aria-hidden',String(marker.hidden));}if(selected&&!unlockedMaps.has(selected.id))select(null);enableMarkers();}
function select(location){
  storeGear.hidden=true;
  if(location&&!unlockedMaps.has(location.id))return;
  if(selected||location)preload(location,'preview');
  selected=location;card.hidden=!location;
  positionPreview();
  for(const [id,marker]of markers){const active=id===location?.id;marker.setAttribute('aria-expanded',String(active));marker.classList.toggle('selected',active);}
  if(!location)return;
  document.querySelector('#world-location-name').textContent=location.name;document.querySelector('#world-region').textContent=location.region;document.querySelector('#world-entry-fee').textContent=location.entryFee?`入场费：${location.entryFee} 金币`:'免费入场';
  fishTypes.replaceChildren('可钓鱼类',...location.fishTypes.map(type=>{
    const tag=document.createElement('span');
    tag.dataset.type=type;
    tag.textContent=type;
    return tag;
  }));
  preview.alt=location.name+' 3D场景预览';preview.hidden=false;document.querySelector('#world-preview-fallback').hidden=true;
  const source=assetUrl(location.preview);if(preview.src!==source)preview.src=source;
}
function positionPreview(){
  if(!selected)return;
  // Place the card on the opposite side even after zooming or panning.
  const rect=markers.get(selected.id).getBoundingClientRect();
  card.classList.toggle('preview-left',rect.left+rect.width/2>innerWidth/2);
}
function layout(){
  const box=viewport.getBoundingClientRect(),ratio=(image.naturalWidth||1672)/(image.naturalHeight||941),w=Math.min(box.width-24,(box.height-24)*ratio),h=w/ratio;
  surface.style.width=w+'px';surface.style.height=h+'px';
  panX=Math.max(-(w*zoom+box.width)/2+45,Math.min((w*zoom+box.width)/2-45,panX));panY=Math.max(-(h*zoom+box.height)/2+45,Math.min((h*zoom+box.height)/2-45,panY));
  surface.style.transform=`translate(-50%,-50%) translate(${panX}px,${panY}px) scale(${zoom})`;
  // The two Bynoe coastal sites project less than two pixels apart.
  // Keep their geographic anchors and separate the buttons in screen space.
  const positions=WORLD_LOCATIONS.map(loc=>({loc,x:loc.x*w*zoom,y:loc.y*h*zoom}));
  const port=positions.find(p=>p.loc.id==='bynoe-harbour');
  const island=positions.find(p=>p.loc.id==='indian-island');
  if(port&&island&&unlockedMaps.has(port.loc.id)&&unlockedMaps.has(island.loc.id)){
    const dx=island.x-port.x,dy=island.y-port.y,d=Math.hypot(dx,dy);
    const gap=Math.max(0,21-d);
    island.x-=gap*.85;island.y-=gap*.527;
  }
  for(const {loc,x,y} of positions){
    const gap=Math.min(...positions.filter(p=>p.loc!==loc&&unlockedMaps.has(p.loc.id)).map(p=>Math.hypot(p.x-x,p.y-y)));
    const size=Math.max(12,Math.min(44,gap*.65))/zoom,marker=markers.get(loc.id);
    if(loc.id==='indian-island'){marker.style.left=x/zoom+'px';marker.style.top=y/zoom+'px';}
    marker.style.width=size+'px';marker.style.height=size+'px';
  }
  positionPreview();

}
function balance(value,quests){document.querySelector('#world-coins').textContent=value+' 金币';if(quests)syncAccess(quests);}
function readBalance(){try{const slots=createSaveSlots({storage:cloudAccount.storage}),saved=JSON.parse(slots.storage.getItem(PLAYER_STORAGE_KEY)),coins=saved?.storage?.coins;balance(Number.isSafeInteger(coins)&&coins>=0?coins:0,restoreQuests(saved?.storage?.quests));}catch{balance('—');syncAccess(null);}}
function showWorld(){readBalance();root.hidden=false;document.querySelector('#game').classList.add('world-mode');select(null);pointers.clear();pinch=null;layout();say('点击白色光点选择钓点');}
async function loadGame(){
  if(game)return game;
  if(!gamePromise)gamePromise=import('./main.js').then(module=>{game=module.gameUI;game.setWorldReturn(showWorld);game.subscribeBalance(balance);return game;});
  return gamePromise;
}
async function loadForEntry(id){
  if(game)return game;
  // Show the same arrival panel while main.js and its imports are in flight.
  // Only runtime.enter may open the workbench or attempt a transaction.
  const arrival=document.getElementById('render-loading');
  arrival.hidden=false;
  document.getElementById('render-fallback').hidden=true;
  openPond(arrival);
  let finished=false,view,cancel;
  const cancelled=new Promise((_,reject)=>{
    cancel=()=>reject(Object.assign(new Error('已返回世界地图，未收取入场费。'),{entryDenied:true}));
  });
  const escape=event=>{if(event.key==='Escape')cancel();};
  window.addEventListener('keydown',escape,true);
  void Promise.all([import('./rendering/loading-view.js'),import('./render-settings.js')]).then(([ui,settings])=>{
    if(finished)return;
    view=ui;
    ui.showLoading(id,settings.createRenderSettings().value.quality,cancel,true);
  }).catch(()=>{});
  try{
    return await Promise.race([loadGame(),cancelled]);
  }finally{
    finished=true;
    window.removeEventListener('keydown',escape,true);
    if(view){
      await view.finishLoading();
      view.closeLoading(true);
    }else{
      await finishPond(arrival);
      removePond(arrival);
      arrival.hidden=true;
    }
  }
}
async function run(action){
  if(!cloudAccount.status().canPlay){say('云存档已暂停，请点击“好友 / 账号”处理同步。');return;}
  if(busy||root.hidden||document.querySelector('dialog[open]'))return;
  document.querySelector('#world-reload').hidden=true;
  const destination=selected?.id;
  if(action==='enter'&&!unlockedMaps.has(destination)){say('钓点尚未解锁');return;}
  busy=true;enableMarkers();warehouseButton.disabled=aquariumButton.disabled=true;
  say({enter:'正在走向钓点…',warehouse:'正在打开仓库…',aquarium:'正在打开水族馆…'}[action]);
  if(action==='enter')preload(selected,'enter');
  try{
    if(action==='aquarium'){
      select(null);preload(null);
      const {openAquarium,loadFishModels}=await import('./aquarium.js');
      if(!cloudAccount.status().canPlay||document.querySelector('dialog[open]'))return;
      // Reuse an existing runtime's slot adapter so later inventory writes see the new revision.
      const store=game?.aquarium??createSaveSlots({storage:cloudAccount.storage}).aquarium;
      const fishModels=await loadFishModels(store.stock());
      if(!cloudAccount.status().canPlay||document.querySelector('dialog[open]')){fishModels?.dispose();return;}
      try{
        aquarium=openAquarium(store,error=>{
          fishModels?.dispose();
          aquarium=null;showWorld();aquariumButton.focus({preventScroll:true});
          if(error)say(error);
        },fishModels);
      }catch(error){fishModels?.dispose();throw error;}
      root.hidden=true;
      return;
    }
    const runtime=await (action==='enter'?loadForEntry(destination):loadGame());
    if(action==='enter'){await runtime.enter(destination);root.hidden=true;}else runtime.openWarehouse();
    document.querySelector('#world-reload').hidden=true;say('点击白色光点选择钓点');
  }
  catch(error){say(error.entryDenied?error.message:'暂时无法加载：'+error.message+'。可重新选择钓点或重新加载。');document.querySelector('#world-reload').hidden=!!error.entryDenied;storeGear.hidden=!error.blockedTackle||selected?.id!==destination;}
  finally{preload(null);busy=false;enableMarkers();warehouseButton.disabled=aquariumButton.disabled=false;}
}
aquariumButton.addEventListener('click',()=>void run('aquarium'));
cloudAccount.subscribe(state=>{if(!state.canPlay)aquarium?.close();});
document.querySelector('#world-preview-close').addEventListener('click',()=>select(null));
document.querySelector('#world-warehouse').addEventListener('click',()=>void run('warehouse'));
document.querySelector('#world-reload').addEventListener('click',()=>location.reload());
preview.addEventListener('error',()=>{preview.hidden=true;document.querySelector('#world-preview-fallback').hidden=false;});
image.addEventListener('load',()=>{ready=true;enableMarkers();layout();say('点击白色光点选择钓点');});
image.addEventListener('error',()=>{ready=false;enableMarkers();say('世界地图图片加载失败，请重新加载。');document.querySelector('#world-reload').hidden=false;});image.src=assetUrl(WORLD_IMAGE);
function changeZoom(next){zoom=Math.max(1,Math.min(4,next));layout();}
document.querySelector('#world-zoom-in').addEventListener('click',()=>changeZoom(zoom*1.25));document.querySelector('#world-zoom-out').addEventListener('click',()=>changeZoom(zoom/1.25));document.querySelector('#world-reset').addEventListener('click',()=>{zoom=1;panX=panY=0;layout();});
viewport.addEventListener('wheel',event=>{event.preventDefault();changeZoom(zoom*(event.deltaY<0?1.15:1/1.15));},{passive:false});
function startPinch(){const [a,b]=[...pointers.values()];pinch={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2,zoom,panX,panY};}
viewport.addEventListener('pointerdown',event=>{
  if(event.target.closest('button')||busy||(event.pointerType!=='touch'&&event.button!==0)||pointers.size>=2)return;
  event.preventDefault();viewport.setPointerCapture(event.pointerId);pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});if(pointers.size===1)moved=false;else{moved=true;startPinch();}
});
viewport.addEventListener('pointermove',event=>{
  const before=pointers.get(event.pointerId);if(!before)return;event.preventDefault();const dx=event.clientX-before.x,dy=event.clientY-before.y;if(Math.hypot(dx,dy)>2)moved=true;pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(pointers.size===2){const [a,b]=[...pointers.values()];zoom=Math.max(1,Math.min(4,pinch.zoom*Math.hypot(a.x-b.x,a.y-b.y)/pinch.distance));panX=pinch.panX+(a.x+b.x)/2-pinch.x;panY=pinch.panY+(a.y+b.y)/2-pinch.y;}else{panX+=dx;panY+=dy;}layout();
});
function endPointer(event){if(!pointers.has(event.pointerId))return;pointers.delete(event.pointerId);pinch=null;if(!pointers.size&&!moved&&event.type==='pointerup')select(null);}
for(const type of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(type,endPointer);
window.addEventListener('resize',layout);window.addEventListener('keydown',event=>{if(!root.hidden&&!document.querySelector('dialog[open]')&&event.key==='Escape')select(null);});
window.worldMap={getState:()=>({screen:aquarium?'aquarium':root.hidden?'lake':'world',aquarium:aquarium?.snapshot()??null,selected:!!selected,selectedMap:selected?.id??null,busy,ready,zoom,panX,panY,gameLoaded:!!game,unlockedMaps:[...unlockedMaps]})};
startBackgroundMusic();
await cloudAccount.init();
if(cloudAccount.status().profile&&cloudAccount.status().canPlay)await accountPanel.receiveRewards();
const splash=document.querySelector('#loading');
// Keep the pond interactive until the world image is available or its retry UI can be shown.
if(!image.complete)await new Promise(resolve=>{
  const timeout=setTimeout(settled,20000);
  function settled(){
    clearTimeout(timeout);
    image.removeEventListener('load',settled);
    image.removeEventListener('error',settled);
    resolve();
  }
  image.addEventListener('load',settled);
  image.addEventListener('error',settled);
});
await finishPond(splash);
removePond(splash);
splash.hidden=true;showWorld();

async function warmWorld(){
  if('serviceWorker' in navigator){
    try{
      const registration=navigator.serviceWorker.register(assetUrl('asset-worker.js'),{type:'module',updateViaCache:'none'});
      await Promise.race([registration.then(()=>navigator.serviceWorker.ready),new Promise(r=>setTimeout(r,1200))]);
    }catch{/* Page queue also works on HTTP and in restricted profiles. */}
  }
  if(!root.hidden&&!busy)(await pipeline()).warmRenderer();
}
const idle=()=>setTimeout(()=>void warmWorld().catch(()=>{}),350);
if(ready)idle();else image.addEventListener('load',idle,{once:true});
