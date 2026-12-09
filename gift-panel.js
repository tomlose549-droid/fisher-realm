import {createFishCard} from './item-card.js';
import {FISH_DATA} from './fish-data.js';

export function chooseGift({account,peer,settle,reload=()=>location.reload()}){
 const dialog=document.createElement('dialog');dialog.className='account-dialog';dialog.id='gift-picker';
 dialog.innerHTML='<header><h2>赠送仓库里的鱼</h2><button type="button" data-close>×</button></header><p>每天合计3条 · 北京时间零点重置。点击选中，再点同一条确认赠送；不会清空鱼堆。</p><div class="gift-boxes"></div><div class="gift-grid warehouse-grid"></div><p role="status"></p>';
 document.body.append(dialog);let selected=null,busy=false,cleanup=[],box=0;const message=dialog.querySelector('[role=status]'),grid=dialog.querySelector('.gift-grid');
 async function start(){try{await settle();if(!await account.flush())throw Error(account.status().error);render();dialog.showModal();}catch(e){dialog.remove();globalThis.alert(e.message);}}
 function render(){cleanup.forEach(f=>f());cleanup=[];grid.replaceChildren();const data=account.backup().data,slot=data.slots.find(s=>s.id===data.activeId),boxes=slot.data.inventory.storage?.boxes??[];const tabs=dialog.querySelector('.gift-boxes');tabs.replaceChildren();boxes.forEach((b,i)=>{if(!b.unlocked)return;const button=document.createElement('button');button.textContent='箱子 '+(i+1);button.addEventListener('click',()=>{if(!busy){box=i;selected=null;render();}});tabs.append(button);});grid.style.gridTemplateColumns='repeat(10,minmax(24px,1fr))';grid.style.gridTemplateRows='repeat(10,32px)';
 for(const item of boxes[box]?.items??[]){if(!FISH_DATA.some(f=>f.name===item.name))continue;const c=createFishCard(item,{selected:item.id===selected});cleanup.push(c.dispose);c.element.addEventListener('click',async()=>{if(busy)return;if(selected!==item.id){selected=item.id;render();message.textContent='再点击 '+item.name+' 确认赠送给 '+peer.name;return;}busy=true;message.textContent='正在赠送…';try{await account.giftTransaction('send',{peer:peer.id,slot:data.activeId,box,item:item.id,request:crypto.randomUUID()});message.textContent='已赠送，正在更新存档…';reload();}catch(e){message.textContent=e.message;busy=false;}});grid.append(c.element);}}
 dialog.querySelector('[data-close]').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{cleanup.forEach(f=>f());dialog.remove();});void start();
}

