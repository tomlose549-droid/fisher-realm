import {REDEEM_CODES} from './redeem-codes.js';
import {FISH_SPECIES} from './fishing-rules.js';

export function createOwnerPanel({fishing,onOpen,toast,onClearAll,onRich,onOwnerHack,onGive,onRedeem,onWeather=()=>{}}){
  const command=document.querySelector('#realm-command'),message=document.querySelector('#realm-command-message'),dialog=document.querySelector('#owner-dialog'),select=document.querySelector('#owner-fish'),status=document.querySelector('#owner-mode-status');
  for(const fish of FISH_SPECIES){const option=document.createElement('option');option.value=fish.name;option.textContent=fish.name;select.appendChild(option);}
  const giveDialog=document.querySelector('#give-dialog'),giveSelect=document.querySelector('#give-fish'),giveStatus=document.querySelector('#give-status');
  for(const fish of FISH_SPECIES){const option=document.createElement('option');option.value=fish.name;option.textContent=fish.name;giveSelect.append(option);}
  document.querySelector('#give-form').addEventListener('submit',event=>{
    event.preventDefault();if(!giveDialog.open)return;
    const result=onGive(giveSelect.value);if(!result.ok){giveStatus.textContent=result.error;return;}
    giveDialog.close();toast('已获得 '+result.name+' ×1 · 仓库箱子 '+(result.box+1));
  });
  document.querySelector('#give-cancel').addEventListener('click',()=>giveDialog.close());
  giveDialog.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))document.querySelector('#settings-toggle').focus({preventScroll:true});});
  let lastStatus='';
  function update(){const mode=fishing.getOwnerState(),text=mode.remaining>0?`当前：${mode.fishName} · 剩余 ${mode.remaining} 条`:'当前：随机鱼种';if(text!==lastStatus){status.textContent=text;lastStatus=text;}}
  function open(){
    if(command.value.trim()==='owner hack'){command.value='';message.textContent='';onOwnerHack();return true;}
    if(command.value.trim()!=='realm owner')return false;
    command.value='';message.textContent='';onOpen();lastStatus='';update();
    const mode=fishing.getOwnerState();if(mode.fishName)select.value=mode.fishName;
    dialog.showModal();return true;
  }
  command.addEventListener('input',()=>{message.textContent=command.value.trim()==='clear'?'按回车清空鱼堆、背包和金币，并重置鱼竿升级。仓库与图鉴保留。':'';open();});
  document.querySelector('#realm-command-form').addEventListener('submit',event=>{
    event.preventDefault();const value=command.value.trim();
    if(value==='clear'){
      command.value='';const result=onClearAll();
      message.textContent=result.ok?`已重置鱼堆、背包、金币和鱼竿升级，共清除 ${result.removed} 件物品。仓库与图鉴保留。`:result.error;
      if(result.ok)toast(`鱼堆、背包和金币已清空，鱼竿升级已重置 · ${result.removed} 件物品`);return;
    }
    if(value==='weather'){command.value='';message.textContent='';onWeather();return;}
    if(value==='give'){command.value='';message.textContent='';onOpen();giveStatus.textContent='';giveSelect.selectedIndex=0;giveDialog.showModal();giveSelect.focus();return;}
    if(value==='rich'){command.value='';message.textContent='';onRich();return;}
    if(Object.hasOwn(REDEEM_CODES,value)){
      const result=onRedeem(value);
      if(result.ok&&value==='land lord'){command.value='';message.textContent='已解锁水族馆地皮自定义，回世界地图进入水族馆，点击「地皮」即可新建。每个存档共 3 块。';toast('已解锁水族馆地皮自定义');return;}
      message.textContent=result.ok?`兑换成功：${result.coins}金币；${result.items.map(([name,n])=>name+' ×'+n).join('、')}已放入仓库。`:result.error;
      if(result.ok){command.value='';toast(`兑换成功 · ${result.coins}金币及道具已发放`);}return;
    }
    if(!open())message.textContent='未识别的内容';
  });
  document.querySelector('#owner-close').addEventListener('click',()=>dialog.close());
  document.querySelector('#owner-fish-form').addEventListener('submit',event=>{
    event.preventDefault();
    if(!fishing.setForcedFish(select.value)){status.textContent='请先结束当前这一轮，再确认选择';return;}
    update();dialog.close();toast(`已选择${select.value} · 接下来成功钓获 10 条`);
  });
  dialog.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))document.querySelector('#settings-toggle').focus({preventScroll:true});});
  return {update:()=>{if(dialog.open)update();}};
}
