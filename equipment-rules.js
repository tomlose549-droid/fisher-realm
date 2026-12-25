// A per-save entitlement, never a transferable inventory item.
export const ROD_UPGRADE=Object.freeze({id:'ROD_2',name:'鱼竿升级2.0',price:3000,shop:'soda',lineBonus:35,reelBonus:.5,regenBonus:.5});
export const TACKLE=Object.freeze({
  '1号鱼线':Object.freeze({slot:'line',lineBonus:4,reelBonus:.1,slowdown:.01,maxWear:20}),
  '2号鱼线':Object.freeze({slot:'line',lineBonus:10,reelBonus:.1,slowdown:.03,maxWear:40}),
  '3号鱼线':Object.freeze({slot:'line',lineBonus:25,reelBonus:.1,slowdown:.03,maxWear:20}),
  '4号鱼线':Object.freeze({slot:'line',lineBonus:3,reelBonus:.32,slowdown:.02,maxWear:15}),
  '5号鱼线':Object.freeze({slot:'line',lineBonus:19,reelBonus:.3,slowdown:.03,maxWear:20}),
  '6号鱼线':Object.freeze({slot:'line',lineBonus:28,reelBonus:.33,slowdown:.036,maxWear:40}),
  '7号鱼线':Object.freeze({slot:'line',lineBonus:51,reelBonus:0,slowdown:.05,maxWear:20}),
  '8号鱼线':Object.freeze({slot:'line',lineBonus:40,reelBonus:.5,slowdown:.02,maxWear:50}),
  '9号鱼线':Object.freeze({slot:'line',lineBonus:35,reelBonus:1,slowdown:.01,maxWear:30}),
  '10号鱼线':Object.freeze({slot:'line',lineBonus:60,reelBonus:.8,slowdown:.04,maxWear:20}),
  '3号渔轮-进阶钓手':Object.freeze({slot:'reel',lineBonus:18,reelBonus:.8,slowdown:.04,maxWear:null}),
  '2号渔轮-常规级':Object.freeze({slot:'reel',lineBonus:20,reelBonus:.18,slowdown:.04,maxWear:null}),
  '1号渔轮-初学者':Object.freeze({slot:'reel',lineBonus:0,reelBonus:.15,slowdown:.02,maxWear:null})
});
export const tackleFor=name=>typeof name==='string'&&Object.hasOwn(TACKLE,name)?TACKLE[name]:null;
export function wearFields(raw){
  const config=tackleFor(raw.name);if(!config?.maxWear)return {};
  const lineWear=raw.lineWear??config.maxWear;
  if(!Number.isInteger(lineWear)||lineWear<1||lineWear>config.maxWear)throw Error('鱼线耐久资料异常，已停止加载以保护存档。');
  return {lineWear};
}
// Legacy saves keep their original reel in the freshwater slot.
export const reelSlot=water=>water==='sea'?'seaReel':'reel';
export const slotKind=slot=>slot==='seaReel'?'reel':slot;
export const tackleSlots=Object.freeze(['line','reel','seaReel']);
export function tackleStats(equipment={},upgraded=false,water='fresh'){
  const line=tackleFor(equipment.line?.name),reel=tackleFor(equipment[reelSlot(water)]?.name);
  return Object.freeze({
    lineMaximum:100+(upgraded?ROD_UPGRADE.lineBonus:0)+(line?.lineBonus??0)+(reel?.lineBonus??0),
    reelBaseSpeed:3.75+(upgraded?ROD_UPGRADE.reelBonus:0)+(line?.reelBonus??0)+(reel?.reelBonus??0),
    fishSpeedScale:1-(line?.slowdown??0)-(reel?.slowdown??0),
    ...(upgraded?{regenBonus:ROD_UPGRADE.regenBonus}:{})
  });
}
export function wearRoll(unit){
  if(!Number.isFinite(unit)||unit<0||unit>1)throw TypeError('Invalid wear roll');
  return {normalLoss:unit<.65?1:0,brokenLoss:unit<.95?1:3};
}
export function tackleDescription(name){
  const stats=tackleFor(name);if(!stats)return '';
  return (stats.lineBonus?`线韧性 +${stats.lineBonus} · `:'')+`收线 +${stats.reelBonus} 米/秒 · 鱼移速降低 ${Number((stats.slowdown*100).toFixed(2))}%`+(stats.maxWear?` · 满耐久 ${stats.maxWear}`:' · 无耐久损耗');
}
