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
// The cut edge is a polygon in elliptical coordinates. The mesh and the
// collision test use the same chords, including the irregularities of the foil.
export const opening=Object.freeze({width:18,length:21,centerZ:-23.15,segments:256});
const {width,length,centerZ,segments}=opening;
const step=2*Math.PI/segments;
function radius(i){
  const a=i*step;
  return 1+.012*Math.sin(5*a)+.007*Math.sin(13*a)+.003*Math.sin(37*a);
}
const edge=Array.from({length:segments},(_,i)=>radius(i));
export function bagPoint(i,scale=1){
  const a=i*step,r=edge[i%segments]*scale;
  return [width*r*Math.sin(a),centerZ+length*r*Math.cos(a)];
}
export function inBag(x,z,margin=1){
  const u=x/width,v=(z-centerZ)/length;
  if(!Number.isFinite(u+v))return false;
  const a=Math.atan2(u,v),i=Math.floor(a/step),j=(i+segments)%segments;
  const d=a-i*step;
  const inv=(Math.sin(step-d)/edge[j]+Math.sin(d)/edge[(j+1)%segments])/Math.sin(step);
  return Math.hypot(u,v)*inv<margin;
}
export const SNACK_ROOM=Object.freeze({
  // The level is a reference for the hook and net only. No water is rendered.
  hidden:true,empty:true,encounters,isWater:inBag,
  config:Object.freeze({
    id:ROOM_ID,name:'空白空间',
    spawn:{position:[0,1.78,0],yaw:0,pitch:-.285},water:{level:0},
    labels:{spot:'67',castHint:'请朝袋口里的薯片堆抛竿',reset:'已回正视角'},quality:{fine:{}}
  }),
  load:()=>import('../snack-scene.js'),loadRealistic:()=>import('../snack-scene.js'),
  renderDpr:{low:1.4,medium:1,high:1.35}
});
