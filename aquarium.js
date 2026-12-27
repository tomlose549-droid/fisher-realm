import {createRenderSettings,nextFrameTime} from './render-settings.js';
import {createGallery} from './rendering/aquarium.js';
import {displays,finishes,layoutFrom,spawn,walk,walkable} from './aquarium-layout.js';

const drawings={
  wide:'M2 6h28v15H2z M2 10h28 M5 21v3h22v-3',
  cube:'M7 3h18v19H7z M7 8h18 M9 22v3h14v-3',
  round:'M7 6a9 3 0 1 0 18 0a9 3 0 1 0-18 0v15a9 3 0 0 0 18 0V6 M7 11a9 3 0 0 0 18 0',
  empty:'M6 14h20',none:'M6 14h20',
  meadow:'M16 25Q4 24 4 10Q15 11 16 25Q16 11 28 9Q27 22 16 25M13 11Q12 6 16 3Q21 7 19 12',
  ribbon:'M10 25C11 15 2 10 9 4M16 25C9 14 24 12 16 2M22 25C19 19 30 11 24 6',
  ruby:'M16 25V6M16 21Q5 21 5 13Q14 13 16 21M16 16Q17 8 27 8Q27 15 16 16M16 12Q9 11 10 3Q17 4 16 12',
  edit:'M4 7h6m5 0h13M4 20h14m5 0h5M12 4a3 3 0 1 0 .01 6A3 3 0 0 0 12 4M21 17a3 3 0 1 0 .01 6A3 3 0 0 0 21 17',
  back:'M14 5l-9 9 9 9M5 14h22'
};
const icon=id=>'<svg viewBox="0 0 32 28" aria-hidden="true"><path d="'+drawings[id]+'"/></svg>';
const titles={tank:'鱼缸',plants:'水草',bed:'底砂',wall:'墙面',light:'灯光'};
function choices(key){
  return '<fieldset data-options="'+key+'"><legend>'+titles[key]+'</legend>'+
    Object.entries(finishes[key]).map(([id,name])=>'<button data-key="'+key+'" data-choice="'+id+'">'+
      (drawings[id]?icon(id):'<i></i>')+name+'</button>').join('')+'</fieldset>';
}
function createPanel(){
  const el=document.createElement('section');
  el.id='aquarium';el.setAttribute('aria-label','水族馆');
  el.innerHTML=`
    <canvas tabindex="0" aria-label="水族馆展厅，使用 WASD 移动，鼠标拖动转向"></canvas>
    <header>
      <button data-action="exit">${icon('back')}世界地图</button>
      <div><b>水族馆</b><small>10 × 10 米 · 层高 2 米</small></div>
      <button data-action="edit">${icon('edit')}布置水族馆</button>
    </header>
    <div class="aq-help"><span><kbd>W A S D</kbd> 步行</span><span>拖动转向</span><span>点击鱼缸布置</span><span><kbd>Esc</kbd> 返回</span></div>
    <aside hidden aria-label="布置水族馆">
      <div class="aq-scroll">
        <h2>布置水族馆</h2>
        <div class="aq-caption">选择展位</div>
        <nav aria-label="展位">${displays.map((d,i)=>'<button data-site="'+i+'">0'+(i+1)+' '+d.name+'</button>').join('')}</nav>
        ${choices('tank')}${choices('plants')}${choices('bed')}
        <div class="aq-caption">全馆环境</div>
        ${choices('wall')}${choices('light')}
      </div>
      <footer><button data-action="cancel">取消</button><button data-action="save">保存布置</button></footer>
    </aside>
    <div role="status" hidden></div>`;
  return el;
}
export function openAquarium(store,onExit){
  const el=createPanel(),find=s=>el.querySelector(s),canvas=find('canvas'),panel=find('aside'),message=find('[role=status]');
  const settings=createRenderSettings().value,keys=new Set(),events=new AbortController();
  const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal});
  let saved=layoutFrom(store.read()),layout=structuredClone(saved),p=spawn();
  let gallery,index=-1,request,drag,notice,disposed=false,next=0,last=0,time=0;
  function say(text){
    clearTimeout(notice);message.textContent=text;message.hidden=false;
    notice=setTimeout(()=>{message.hidden=true;},3500);
  }
  function close(error){
    if(disposed)return;
    disposed=true;clearTimeout(notice);cancelAnimationFrame(request);events.abort();
    try{gallery?.dispose();}finally{el.remove();onExit(error);}
  }
  function resetInput(){
    keys.clear();drag=null;last=0;canvas.removeAttribute('data-target');
  }
  function draw(){gallery.render(p,index,layout,time);}
  function refresh(){
    const edit=index!==-1;
    panel.hidden=!edit;el.classList.toggle('editing',edit);
    if(edit){
      for(const button of el.querySelectorAll('[data-site]'))button.setAttribute('aria-pressed',String(+button.dataset.site===index));
      const config=layout.displays[index];
      for(const button of panel.querySelectorAll('[data-choice]')){
        const {key,choice}=button.dataset;
        button.setAttribute('aria-pressed',String((config[key]??layout[key])===choice));
      }
      for(const key of ['plants','bed'])find('[data-options="'+key+'"]').disabled=config.tank==='empty';
    }
    gallery.apply(layout);gallery.resize();draw();
  }
  function focusSite(i){
    index=i;resetInput();refresh();
    find('[data-site="'+i+'"]').focus({preventScroll:true});
  }
  function finish(save){
    if(save&&JSON.stringify(layout)!==JSON.stringify(saved)){
      const result=store.save(layout);
      if(!result.ok){say(result.error);return;}
      saved=structuredClone(layout);say('布置已保存');
    }else{layout=structuredClone(saved);message.hidden=true;}
    index=-1;resetInput();
    if(!walkable(p.x,p.z,layout))p=spawn();
    refresh();canvas.focus({preventScroll:true});
  }
  function select(button){
    const {site,key,choice,action}=button.dataset;
    if(action==='exit')close();
    else if(action==='edit')focusSite(0);
    else if(action==='save'||action==='cancel')finish(action==='save');
    else if(site!==undefined)focusSite(+site);
    else if(key){
      const target=Object.hasOwn(layout.displays[index],key)?layout.displays[index]:layout;
      if(target[key]===choice)return;
      target[key]=choice;refresh();
    }
  }
  function step(now){
    if(disposed)return;
    request=requestAnimationFrame(step);
    if(now+.1<next||document.hidden)return;
    next=nextFrameTime(now,next,settings.maxFps);
    const dt=last?Math.min((now-last)/1000,.1):0;last=now;time+=dt;
    if(index===-1){
      const pressed=(...codes)=>Number(codes.some(k=>keys.has(k)));
      p.yaw+=(pressed('ArrowLeft')-pressed('ArrowRight'))*dt*1.7;
      walk(p,pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown'),pressed('KeyD')-pressed('KeyA'),dt,layout);
    }
    draw();
  }
  const pick=e=>{
    const b=canvas.getBoundingClientRect();
    return gallery.pick(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height);
  };
  document.body.append(el);
  try{
    gallery=createGallery(canvas,settings);refresh();
    on(el,'click',e=>{const button=e.target.closest('button');if(button)select(button);});
    on(window,'keydown',e=>{
      if(document.querySelector('dialog[open]'))return;
      if(e.key==='Escape'){
        e.preventDefault();if(!e.repeat){if(index===-1)close();else finish(false);}return;
      }
      if(index>=0||e.altKey||e.metaKey||e.ctrlKey)return;
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
        e.preventDefault();keys.add(e.code);
      }
    });
    on(window,'keyup',e=>keys.delete(e.code));
    on(window,'blur',resetInput);on(document,'visibilitychange',resetInput);
    on(window,'resize',()=>{gallery.resize();draw();});
    on(canvas,'pointerdown',e=>{
      if(index!==-1||e.button!==0||drag)return;
      canvas.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:p.yaw,pitch:p.pitch,moved:false};
    });
    on(canvas,'pointermove',e=>{
      if(index!==-1)return;
      if(!drag){canvas.dataset.target=pick(e)!==-1?'active':'';return;}
      if(drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)>3)drag.moved=true;
      if(drag.moved){p.yaw=drag.yaw-dx*.004;p.pitch=Math.max(-1.4,Math.min(1.4,drag.pitch-dy*.004));}
    });
    on(canvas,'pointerup',e=>{
      if(drag?.id!==e.pointerId)return;
      if(drag.moved)draw();
      const hit=drag.moved?-1:pick(e);drag=null;
      if(hit==='exit')close();
      else if(hit>=0)focusSite(hit);
    });
    on(canvas,'lostpointercapture',()=>{drag=null;});
    on(canvas,'webglcontextlost',()=>close('水族馆画面已中断，请重新进入。'));
    on(window,'pagehide',()=>close());
    canvas.focus({preventScroll:true});request=requestAnimationFrame(step);
  }catch(error){
    events.abort();gallery?.dispose();el.remove();throw error;
  }
  return {close,snapshot:()=>({position:{...p},editing:index,layout:structuredClone(layout)})};
}
