import {SHOP_BY_NAME,quantityOf} from './item-data.js';
import {inventoryImageSources,loadInventoryImage} from './inventory-images.js';
import {assetUrl} from './release-assets.js';
import {drawTool,HOOK,SEAT,LINE_START,GUIDES} from './workbench-art.js';

export function carriedLures(items){
  return [...new Set(items.filter(item=>item.x!=null&&SHOP_BY_NAME[item.name]?.kind==='lure'&&quantityOf(item)>0)
    .map(item=>item.name))].map(name=>SHOP_BY_NAME[name]);
}

// A single pointer event can cross several guides. Consume only ordered crossings.
export function threadGuides(start,end,index){
  const dx=end.x-start.x,dy=end.y-start.y;
  let previous=0;
  for(;index<GUIDES.length;index++){
    const g=GUIDES[index];
    const t=Math.max(previous,Math.min(1,((g.x-start.x)*dx+(g.y-start.y)*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(start.x+t*dx-g.x,start.y+t*dy-g.y)>32)break;
    previous=t;
  }
  return index;
}

const instructions={
  lure:['挂上鱼饵','将每种鱼饵拖到钩尖，各装一次','钩尖'],
  line:['安装鱼线','将线卷拖至轮座下方，再拉出线头','线卷位置'],
  reel:['安装渔轮','将渔轮拖到握柄前方的轮座','轮座']
};

function place(el,{x,y}){
  el.style.left=(x/1100*100)+'%';
  el.style.top=(y/360*100)+'%';
}

export function openWorkbench(products){
  if(!products.length)return Promise.resolve(true);
  if(document.querySelector('#workbench'))return Promise.resolve(false);
  const mode=products[0].kind;
  const [title,hint,label]=instructions[mode];
  const destination=mode==='lure'?HOOK:SEAT;
  const dialog=document.createElement('dialog');
  dialog.id='workbench';
  dialog.dataset.mode=mode;
  dialog.setAttribute('aria-labelledby','wb-title');
  dialog.setAttribute('aria-describedby','wb-hint');
  dialog.style.setProperty('--table',`url("${assetUrl('./workbench/table.png')}")`);
  dialog.innerHTML=`
    <header>
      <div class="wb-caption"><svg width="34" height="24" viewBox="0 0 34 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M1 8 Q7 1 17 6 T33 4 M1 15 Q7 8 17 13 T33 11 M1 22 Q7 15 17 20 T33 18"/></svg>湖畔休息室</div>
      <button type="button" class="wb-cancel">取消 <span aria-hidden="true">×</span></button>
    </header>
    <section class="wb-instruction">
      <h2 id="wb-title">${title}</h2>
      <div id="wb-hint" role="status">${hint}</div>
    </section>
    <div class="wb-area"><div class="wb-stage">
      ${drawTool(mode)}
      <button class="wb-target" type="button"><span>${label}</span></button>
      <button class="wb-end" type="button" hidden aria-label="鱼线线头"><span>拉出线头</span></button>
    </div></div>
    <footer>
      <div class="wb-progress" aria-live="polite"></div>
      <div class="wb-tray"></div>
      <div class="wb-note">${mode==='lure'?'挂饵不消耗数量 · 抛竿时优先使用最贵的鱼饵':'安装完成后生效 · 取消可保留原装备'}</div>
    </footer>`;
  const find=selector=>dialog.querySelector(selector);
  const stage=find('.wb-stage'),tray=find('.wb-tray'),progress=find('.wb-progress');
  const target=find('.wb-target'),end=find('.wb-end'),thread=find('.wb-thread');
  const status=find('#wb-hint'),cancel=find('.wb-cancel');
  const disposers=[],events=new AbortController();
  let drag=null,picked=null,installed=0,guide=0,locked=false,timer;
  place(target,destination);
  function updateProgress(){
    progress.textContent=end.hidden?`已安装  ${installed} / ${products.length}`:`已穿过  ${guide} / ${GUIDES.length}`;
  }
  function finish(){
    locked=true;
    updateProgress();
    target.hidden=end.hidden=true;
    find('#wb-title').textContent=mode==='lure'?'鱼饵就绪':'安装完成';
    status.textContent=mode==='lure'?'正在前往钓点…':'正在返回改装台…';
    dialog.classList.add('wb-success');
    timer=setTimeout(()=>dialog.close('done'),480);
  }
  function drawLine(point){
    const passed=GUIDES.slice(0,guide);
    const anchor=passed.at(-1)??LINE_START;
    let d=`M${LINE_START.x} ${LINE_START.y}`+passed.map(g=>` L${g.x} ${g.y}`).join('');
    if(point){
      const sag=Math.min(26,Math.hypot(point.x-anchor.x,point.y-anchor.y)*.14);
      d+=` Q${(point.x+anchor.x)/2} ${(point.y+anchor.y)/2+sag} ${point.x} ${point.y}`;
    }
    thread.setAttribute('d',d);
    place(end,point??anchor);
  }
  function advanceLine(from,to){
    guide=threadGuides(from,to,guide);
    updateProgress();
    if(guide===GUIDES.length){
      drawLine({x:1071,y:212});
      finish();
      return;
    }
    place(target,GUIDES[guide]);
    target.firstElementChild.textContent=`导环 ${guide+1}`;
    drawLine(to);
  }
  function makeGhost(button){
    const ghost=document.createElement('div');
    ghost.className='wb-ghost';
    const image=button.querySelector('img');
    if(image.naturalWidth){
      ghost.append(image.cloneNode());
      if(image.naturalHeight>image.naturalWidth)ghost.classList.add('wb-vertical');
    }
    else ghost.textContent=button.dataset.name;
    stage.append(ghost);
    return ghost;
  }
  function install(button,ghost){
    button.disabled=true;
    button.setAttribute('aria-pressed','false');
    picked=null;
    installed++;
    ghost.classList.add('wb-mounted');
    place(ghost,destination);
    updateProgress();
    if(mode==='line'){
      end.hidden=false;
      target.classList.add('wb-guide');
      status.textContent='从线头向右拖动，依次穿过导环，直到竿尖';
      advanceLine(LINE_START,LINE_START);
      end.focus({preventScroll:true});
    }else if(installed===products.length)finish();
    else{
      ghost.classList.add('wb-stow');
      ghost.addEventListener('animationend',()=>ghost.remove(),{once:true});
      status.textContent=`${button.dataset.name}已挂好，继续装下一种`;
    }
  }
  function point(event){
    const rect=stage.getBoundingClientRect();
    return {x:(event.clientX-rect.left)*1100/rect.width,y:(event.clientY-rect.top)*360/rect.height};
  }
  function near(p){
    return Math.hypot(p.x-destination.x,p.y-destination.y)<(mode==='lure'?68:82);
  }
  function select(button){
    picked?.setAttribute('aria-pressed','false');
    picked=button;
    if(picked)picked.setAttribute('aria-pressed','true');
  }
  function begin(event,button){
    if(locked||drag||event.button!==0||!event.isPrimary)return;
    const pulling=button===end;
    if(!pulling)select(button);
    const p=point(event);
    drag={id:event.pointerId,button,pulling,from:p,start:p,moved:false};
    button.setPointerCapture(event.pointerId);
  }
  function move(event){
    if(!drag||event.pointerId!==drag.id||locked)return;
    const p=point(event);
    if(!drag.moved&&Math.hypot(p.x-drag.start.x,p.y-drag.start.y)<5)return;
    drag.moved=true;
    if(drag.pulling){
      advanceLine(drag.from,p);
      drag.from=p;
    }else{
      drag.ghost??=makeGhost(drag.button);
      place(drag.ghost,p);
      target.classList.toggle('wb-hover',near(p));
    }
  }
  function stop(event,drop=false){
    if(!drag||(event.pointerId!=null&&drag.id!==event.pointerId))return;
    if(drop)move(event);
    const {button,ghost,pulling,moved}=drag;
    drag=null;
    target.classList.remove('wb-hover');
    if(locked)return;
    if(pulling){drawLine();return;}
    if(drop&&moved&&near(point(event)))install(button,ghost);
    else{
      ghost?.remove();
      if(!drop||moved)select(null);
      if(drop)status.textContent=moved?`没对准，再拖到${label}试试`:`已选择${button.dataset.name}，点击${label}安装`;
    }
  }

  for(const product of products){
    const button=document.createElement('button');
    button.type='button';
    button.className='wb-item';
    button.dataset.name=product.name;
    button.setAttribute('aria-pressed','false');
    const picture=new Image(),name=document.createElement('span');
    picture.alt='';picture.draggable=false;
    name.textContent=product.name;
    button.append(picture,name);tray.append(button);
    button.addEventListener('pointerdown',event=>begin(event,button));
    button.addEventListener('click',event=>{
      if(!event.detail&&!button.disabled&&!locked){
        select(button);
        status.textContent=`已选择${product.name}，点击${label}安装`;
        target.focus({preventScroll:true});
      }
    });
    disposers.push(loadInventoryImage(picture,inventoryImageSources(product.image),state=>button.dataset.image=state));
  }
  end.addEventListener('pointerdown',event=>begin(event,end));
  end.addEventListener('click',event=>{if(!event.detail)target.focus({preventScroll:true});});
  target.addEventListener('click',event=>{
    if(locked||drag)return;
    if(!end.hidden){
      // Pointer users pull the loose end. Enter/Space advances one guide at a time.
      if(event.detail)return;
      advanceLine(GUIDES[guide-1]??LINE_START,GUIDES[guide]);
    }else if(picked)install(picked,makeGhost(picked));
    else status.textContent=hint;
  });
  dialog.addEventListener('pointermove',move);
  dialog.addEventListener('pointerup',event=>stop(event,true));
  for(const type of ['pointercancel','lostpointercapture'])dialog.addEventListener(type,event=>stop(event));
  window.addEventListener('blur',event=>stop(event),{signal:events.signal});
  cancel.addEventListener('click',()=>dialog.close());
  updateProgress();
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>{
      clearTimeout(timer);
      events.abort();
      for(const dispose of disposers)dispose();
      dialog.remove();
      resolve(dialog.returnValue==='done');
    },{once:true});
    document.body.append(dialog);
    dialog.showModal();
  });
}
