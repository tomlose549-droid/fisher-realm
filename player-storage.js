import {blockedCarry,restrictedTackle,waterForMap} from './map-entry.js';
import {PlayerStorage} from './storage-rules.js';
export const PLAYER_STORAGE_KEY='fisher-realm-inventory-v1';

export function createPlayerStorage({storage=localStorage,getMapId=()=>null,onSaveError=()=>{}}={}){
  let saved;try{saved=JSON.parse(storage.getItem(PLAYER_STORAGE_KEY));}catch{}
  let model=new PlayerStorage(saved),dirty=false;const listeners=new Set();
  function persist(next){try{storage.setItem(PLAYER_STORAGE_KEY,JSON.stringify(next.serialize()));return true;}catch{onSaveError();return false;}}
  function publish(){for(const listener of listeners)listener(model);}
  // Aquarium swaps share one slot commit with the layout. Update the live
  // warehouse only after that commit so the next catch cannot restore a copy.
  storage.bindInventory?.({dirty:()=>dirty,replace(next){model=next;publish();}});
  return {
    get water(){return waterForMap(getMapId());},
    get model(){return model;},
    tackleBlocked:name=>restrictedTackle(getMapId(),name),
    subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
    run(method,args=[],{retainOnFailure=false}={}){
      const next=model.clone(),result=next[method](...args);if(!result.ok)return {...result,saved:!dirty};
      if((method==='equip'||method==='unequip'||method==='transfer')&&blockedCarry(getMapId(),next).length){
        return {ok:false,saved:!dirty,error:'此钓点禁用 Soda Shop 鱼线和渔轮。'};
      }
      const saved=persist(next);
      // Economic/destructive operations roll back together if saving fails. Catches stay playable and retry later.
      if(saved||retainOnFailure){model=next;dirty=!saved;publish();return {...result,saved};}
      return {ok:false,saved:false,error:'保存失败，本次操作未执行；请释放浏览器存储空间后重试。'};
    },
    flush(){if(!dirty)return true;if(!persist(model))return false;dirty=false;return true;},
    snapshot:()=>model.serialize()
  };
}
