import {SNACKS} from '../snack-items.js';
import {FISH_CATALOG} from '../fish-data.js';

export const ROOM_ID='snack-room';
const pool=Object.freeze(SNACKS.map(item=>Object.freeze({
  ...FISH_CATALOG.byId[item.profile],id:item.id,name:item.name,catchColor:item.color
})));
const encounters=Object.freeze({
  exclusive:true,fishPool:pool,qualityTotals:Object.freeze({rainbow:100}),
  probabilityFor:id=>pool.some(p=>p.id===id)?50:0,
  pick(unit){
    if(!Number.isFinite(unit))throw new TypeError('Expected a finite random value');
    return pool[unit<.5?0:1];
  }
});
export const SNACK_ROOM=Object.freeze({
  hidden:true,empty:true,encounters,isWater:()=>true,
  config:Object.freeze({
    id:ROOM_ID,name:'空白空间',
    spawn:{position:[0,1.78,0],yaw:0,pitch:-.065},water:{level:0},
    labels:{spot:'67',reset:'已回正视角'},quality:{fine:{}}
  }),
  load:()=>import('../snack-scene.js')
});
