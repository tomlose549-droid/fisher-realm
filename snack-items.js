// These collectibles can be landed like fish, but are not fish for quests, gifts or discoveries.
export const SNACKS=Object.freeze([
  ['LAYS_TUBE','桶装乐事',1,2,'tube','AMERICAN_EEL'],
  ['LAYS_BAG','袋装乐事',2,1,'bag','CHANNEL_CATFISH']
].map(([id,name,w,h,slug,profile])=>Object.freeze({
  id,name,w,h,profile,kind:'collectible',quality:'rainbow',color:'#ffcb62',
  image:'cutouts/lays-'+slug+'.png',sellPrice:0
})));
export const SNACK_BY_NAME=Object.freeze(Object.fromEntries(SNACKS.map(item=>[item.name,item])));
export const isSnack=name=>typeof name==='string'&&Object.hasOwn(SNACK_BY_NAME,name);
