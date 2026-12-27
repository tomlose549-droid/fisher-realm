import {START,changeCell,inPlot,plot,rectangle,withHeight} from './aquarium-plots.js';
import {layoutFrom,plotError} from './aquarium-layout.js';

// Changes live in this modal's candidate until the slot transaction succeeds.
export function chooseLand(root,estate,unlocked,commit){
  const dialog=document.createElement('dialog');
  dialog.className='aq-land';root.append(dialog);
  dialog.innerHTML=`<div><h2>我的地皮</h2><section></section>
    <div class="aq-dimensions">
      <label>宽 · 米<input name="width" type="number" min="2" step="1"></label>
      <label>进深 · 米<input name="depth" type="number" min="2" step="1"></label>
      <label>层高 · 米<input name="height" type="number" min="3" step="0.1"></label>
      <button data-op="rectangle">铺成矩形</button>
    </div>
    <div class="aq-land-editor">
      <div class="aq-map"></div>
      <div class="aq-navigator">
        <svg aria-label="全图，点击跳转到对应区域" class="aq-overview"></svg>
        <small></small>
        <nav><button data-op="north">↑</button></nav>
        <nav><button data-op="west">←</button><button data-op="home">入口</button><button data-op="east">→</button></nav>
        <nav><button data-op="south">↓</button></nav>
      </div>
    </div><p class="aq-info"></p><p class="aq-alert" role="alert"></p>
    <nav><button data-op="back">取消</button><button data-op="delete">删除</button>
    <button data-op="apply">进入</button></nav></div>`;
  const find=s=>dialog.querySelector(s),grid=find('.aq-map'),info=find('.aq-info'),error=find('.aq-alert');
  const tabs=find('section'),ok=find('[data-op=apply]'),remove=find('[data-op=delete]');
  const width=find('[name=width]'),depth=find('[name=depth]'),height=find('[name=height]'),overview=find('.aq-overview');
  let index=estate.active,mask,source,brush,lastCell,confirming=false,left=-5,top=-5,pending=false;
  const coords=i=>[left+i%10,top+Math.floor(i/10)];
  const occupied=i=>{const [x,z]=coords(i);return inPlot(x+.5,z+.5,mask);};
  const gate=(x,z)=>x>=-1&&x<1&&z>=3&&z<5;
  for(let i=0;i<100;i++){
    const cell=document.createElement('button');
    cell.dataset.cell=i;cell.setAttribute('aria-label','第'+(1+Math.floor(i/10))+'行第'+(i%10+1)+'列');
    grid.append(cell);
  }
  function update(){
    const shape=plot(mask),fresh=index===estate.plots.length;
    const locked=!unlocked||confirming;
    for(const e of dialog.querySelectorAll('.aq-dimensions input,.aq-dimensions button'))e.disabled=locked;
    if(!pending){width.value=shape.width;depth.value=shape.depth;}
    const l=shape.x-shape.width/2,b=5-shape.depth;
    overview.setAttribute('viewBox',[l,b,shape.width,shape.depth].join(' '));
    overview.innerHTML=shape.runs.map(r=>'<rect x="'+(r.x-r.width/2)+'" y="'+(r.z-r.depth/2)+'" width="'+r.width+'" height="'+r.depth+'"/>').join('')+
      '<rect x="'+left+'" y="'+top+'" width="10" height="10" fill="#f7bf563b" stroke="#ffb33d" stroke-width="3" vector-effect="non-scaling-stroke"/>';
    find('.aq-navigator small').textContent='横向 '+left+' 至 '+(left+10)+' m · 向内 '+(-5-top)+' 至 '+(5-top)+' m';
    find('[data-op=south]').disabled=top>=-5;
    for(let i=0;i<100;i++){
      const [x,z]=coords(i),b=grid.children[i],on=occupied(i);
      b.className=gate(x,z)?'gate':on?'on':'';
      b.textContent=gate(x,z)&&z===4?(x===-1?'入':'口'):'';
      b.setAttribute('aria-pressed',String(on));
    }
    ok.textContent=confirming?'确认删除':fresh?'创建并进入':pending||mask!==source.mask||height.valueAsNumber!==plot(source.mask).height?'保存并进入':'进入';
    remove.hidden=fresh||confirming||!unlocked||estate.plots.length===1;
    info.textContent=shape.width+' × '+shape.depth+' 米 · '+shape.area+' m² · '+(unlocked?'每格 1 米，拖动增减。点右侧全图跳转。':'在钓点输入兑换码解锁自定义');
    error.textContent=confirming?'确定删除这块地和所有布置？删除后无法恢复。':'';
  }
  function select(i){
    index=i;confirming=false;
    source=estate.plots[i]??layoutFrom({version:2,mask:START,objects:[]});
    mask=source.mask;left=top=-5;pending=false;height.value=plot(mask).height;
    tabs.innerHTML=estate.plots.map((_,k)=>'<button data-land="'+k+'" aria-pressed="'+(i===k)+'">地皮 '+(k+1)+(k===estate.active?' · 当前':'')+'</button>').join('')+
      (unlocked&&estate.plots.length<3?'<button data-land="'+estate.plots.length+'" aria-pressed="'+(i===estate.plots.length)+'">＋ 新建</button>':'');
    update();
  }
  function resize(){
    if(!unlocked||confirming)return false;
    if(![width,depth].every(e=>Number.isSafeInteger(e.valueAsNumber)&&e.valueAsNumber>=2)){
      error.textContent='宽和进深请填写至少 2 米的整数';return false;
    }
    mask=rectangle(width.valueAsNumber,depth.valueAsNumber,plot(mask).height);
    pending=false;left=top=-5;update();return true;
  }
  for(const e of [width,depth])e.addEventListener('input',()=>{
    pending=true;error.textContent='更改长宽会铺成矩形，已有物件保持原位。';
    ok.textContent='保存并进入';
  });
  height.addEventListener('input',update);
  overview.addEventListener('click',e=>{
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(overview.getScreenCTM().inverse());
    left=Math.round(p.x)-5;top=Math.min(-5,Math.round(p.y)-5);update();
  });
  function paint(i,value){
    const [x,z]=coords(i);
    if(!unlocked||gate(x,z)||confirming||occupied(i)===value)return;
    if(pending){error.textContent='请先点“铺成矩形”，再编辑轮廓';return;}
    mask=changeCell(mask,x,z,value);update();
  }
  grid.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.target.hasAttribute('data-cell'))return;
    grid.setPointerCapture(e.pointerId);const i=+e.target.dataset.cell;
    lastCell=i;brush=!occupied(i);paint(i,brush);
  });
  grid.addEventListener('pointermove',e=>{
    if(!grid.hasPointerCapture(e.pointerId)||brush==null)return;
    const target=document.elementFromPoint(e.clientX,e.clientY);
    if(!grid.contains(target)||target.dataset.cell===undefined)return;
    // Fill skipped cells on fast drags, keeping diagonal strokes edge-connected.
    const end=+target.dataset.cell;
    while(lastCell!==end){
      const dx=end%10-lastCell%10,dy=Math.floor(end/10)-Math.floor(lastCell/10);
      lastCell+=Math.abs(dx)>Math.abs(dy)?Math.sign(dx):10*Math.sign(dy);
      paint(lastCell,brush);
    }
  });
  grid.addEventListener('lostpointercapture',()=>{brush=null;});
  dialog.addEventListener('click',e=>{
    const {op,land,cell}=e.target.dataset;
    if(cell!==undefined&&e.detail===0)paint(+cell,!occupied(+cell));
    if(op==='rectangle')return resize();
    if(['west','east','north','south','home'].includes(op)){
      if(op==='home')left=top=-5;
      if(op==='west')left-=8;if(op==='east')left+=8;
      if(op==='north')top-=8;if(op==='south')top=Math.min(-5,top+8);
      update();return;
    }
    if(land!==undefined)return select(+land);
    if(op==='back')return dialog.close();
    if(op==='delete'){confirming=true;update();return;}
    if(op!=='apply')return;
    const next=structuredClone(estate);
    if(confirming){
      if(!unlocked||next.plots.length===1)return;
      next.plots.splice(index,1);
      next.active=index===estate.active?0:estate.active-Number(index<estate.active);
    }else{
      if(pending&&!resize())return;
      if(!height.checkValidity()||!Number.isFinite(height.valueAsNumber)){
        error.textContent='展厅层高最低 3 米，可按 0.1 米调节';return;
      }
      mask=withHeight(mask,height.valueAsNumber);
      if(index===estate.active&&source.mask===mask)return dialog.close();
      const reason=plotError(source,mask);
      if(reason){error.textContent=reason;return;}
      next.plots[index]={...source,mask};next.active=index;
    }
    const result=commit(next);
    if(result.ok)dialog.close();else error.textContent=result.error;
  });
  dialog.addEventListener('close',()=>dialog.remove());
  select(index);dialog.showModal();
}
