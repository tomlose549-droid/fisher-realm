import {START,entrance,plot} from './aquarium-plots.js';
import {layoutFrom,plotError} from './aquarium-layout.js';

// Changes live in this modal's candidate until the slot transaction succeeds.
export function chooseLand(root,estate,unlocked,commit){
  const dialog=document.createElement('dialog');
  dialog.className='aq-land';root.append(dialog);
  dialog.innerHTML=`<div><h2>我的地皮</h2><section></section>
    <div class="aq-map"></div><p class="aq-info"></p><p class="aq-alert" role="alert"></p>
    <nav><button data-op="back">取消</button><button data-op="delete">删除</button>
    <button data-op="apply">进入</button></nav></div>`;
  const find=s=>dialog.querySelector(s),grid=find('.aq-map'),info=find('.aq-info'),error=find('.aq-alert');
  const tabs=find('section'),ok=find('[data-op=apply]'),remove=find('[data-op=delete]');
  let index=estate.active,mask,source,brush,lastCell,confirming=false;
  for(let i=0;i<100;i++){
    const cell=document.createElement('button');
    cell.dataset.cell=i;cell.setAttribute('aria-label','第'+(1+Math.floor(i/10))+'行第'+(i%10+1)+'列');
    if(i===94||i===95)cell.textContent=i===94?'入':'口';
    grid.append(cell);
  }
  function update(){
    const shape=plot(mask),fresh=index===estate.plots.length;
    for(let i=0;i<100;i++){
      const b=grid.children[i];b.className=entrance.includes(i)?'gate':mask[i]==='1'?'on':'';
      b.setAttribute('aria-pressed',String(mask[i]==='1'));
    }
    ok.textContent=confirming?'确认删除':fresh?'创建并进入':mask!==source.mask?'保存并进入':'进入';
    remove.hidden=fresh||confirming||!unlocked||estate.plots.length===1;
    info.textContent=shape.width+' × '+shape.depth+' 米 · '+shape.tiles.length+' m² · '+(unlocked?'拖动增减地格，每格 1 米':'在钓点输入兑换码解锁自定义');
    error.textContent=confirming?'确定删除这块地和所有布置？删除后无法恢复。':'';
  }
  function select(i){
    index=i;confirming=false;
    source=estate.plots[i]??layoutFrom({version:2,mask:START,objects:[]});
    mask=source.mask;
    tabs.innerHTML=estate.plots.map((_,k)=>'<button data-land="'+k+'" aria-pressed="'+(i===k)+'">地皮 '+(k+1)+(k===estate.active?' · 当前':'')+'</button>').join('')+
      (unlocked&&estate.plots.length<3?'<button data-land="'+estate.plots.length+'" aria-pressed="'+(i===estate.plots.length)+'">＋ 新建</button>':'');
    update();
  }
  function paint(i,value){
    if(!unlocked||entrance.includes(i)||confirming||mask[i]===value)return;
    mask=mask.slice(0,i)+value+mask.slice(i+1);update();
  }
  grid.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.target.hasAttribute('data-cell'))return;
    grid.setPointerCapture(e.pointerId);const i=+e.target.dataset.cell;
    lastCell=i;brush=mask[i]==='1'?'0':'1';paint(i,brush);
  });
  grid.addEventListener('pointermove',e=>{
    if(!grid.hasPointerCapture(e.pointerId)||!brush)return;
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
    if(cell!==undefined&&e.detail===0)paint(+cell,mask[cell]==='1'?'0':'1');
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
