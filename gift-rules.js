import {FISH_DATA} from './fish-data.js';
import {PlayerStorage} from './storage-rules.js';
import {validReward} from './gift-options.js';
import {REDEEM_CODES} from './redeem-codes.js';
export {GIFT_COMMANDS,GIFT_QUESTS,validReward} from './gift-options.js';
// Build a complete candidate without touching the live model. The RPC commits the
// candidate and receipt together under the existing save revision and writer lease.
export function applyGift(data,event){
 const next=structuredClone(data),slot=next.slots.find(s=>s.id===(event.kind==='fish'?next.activeId:event.payload.slot));
 if(!slot)throw Error('目标存档不存在，奖励仍保留。');
 const model=new PlayerStorage(slot.data.inventory);let result;
 if(event.kind==='fish'){result=model.receiveCatch(event.payload.fish);if(result.ok)result.item.giftOrigin=event.id;}
 else{
  const p=event.payload;if(!validReward(p))throw Error('奖励配置无效，请更新游戏后再试。');
  if(p.command==='give'){result=model.giveFish(p.fish);if(result.ok){const id=FISH_DATA.find(f=>f.name===p.fish).id;if(!slot.data.discoveries.fishIds.includes(id))slot.data.discoveries.fishIds.push(id);}}
  else if(p.command==='rich')result=model.setCoins(p.amount);
  else if(p.command==='clear')result=model.clearAll();
  else if(p.command==='owner hack')result=model.hackQuest(p.owner,p.quest);
  else if(['realm owner','weather'].includes(p.command)){
   slot.data.remoteEffects??=[];slot.data.remoteEffects.push({id:event.id,...p});result={ok:true};
  }else{
   const code=REDEEM_CODES[p.command];
   // Searcher grants ignore the normal once-per-save restriction, without resetting it.
   if(!Number.isSafeInteger(model.coins+code.coins))throw Error('金币超出范围，奖励仍保留。');
   for(const [name,n]of code.items){result=model.receiveGoods(name,n);if(!result.ok)throw Error(result.error);}
   model.coins+=code.coins;result={ok:true};
  }
 }
 if(!result?.ok)throw Error(result?.error||'无法领取，礼物仍保留。');
 slot.data.inventory=model.serialize();next.revision++;return next;
}
