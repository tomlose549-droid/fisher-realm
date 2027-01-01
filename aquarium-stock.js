// Stored references are per physical item, never a species unlock.
export const residents={
  '罗非鱼':{length:.35,image:'tilapia',layer:'中下层'},
  '尼罗罗非鱼':{length:.40,image:'nile-tilapia',layer:'中层及浅水区',motion:'nile'},
  '普通鲤鱼':{length:.55,image:'common-carp',layer:'中下层至底层',motion:'carp'},
  '黑莓鲈':{length:.28,image:'blackberry',layer:'中层',motion:'crappie'},
  '欧洲河鲈':{length:.32,image:'european-perch',layer:'中下层',motion:'perch'},
  '红耳太阳鱼':{length:.26,image:'redear',layer:'近底至中下层',motion:'redear'},
  '草鱼':{length:.62,image:'grass-carp',layer:'中上层至中层',motion:'grass'},
  '蓝鳃太阳鱼':{length:.22,image:'bluegill',layer:'中层及草边',motion:'bluegill'},
  '白鮰':{length:.46,image:'white-catfish',layer:'中下层至贴底',motion:'whitecat'},
  '玛雅慈鲷':{length:.30,image:'mayan-cichlid',layer:'中下层及浅滩',motion:'maya'},
  '黄鲶':{length:.32,image:'yellow-bullhead',layer:'贴底',motion:'bullhead'},
  '斑点叉尾鮰':{length:0.53,image:'channel-catfish',layer:'中下层至底层',motion:'channel'},
  '地图鱼':{length:0.31,image:'oscar',layer:'中层',motion:'oscar'},
  '美洲鳗鲡':{length:0.61,image:'american-eel',layer:'近底及中下层',motion:'eel'},
  '行走鲶':{length:0.37,image:'walking-catfish',layer:'贴底及浅滩',motion:'walking'},
  '湖吸口鱼':{length:0.34,image:'lake-sucker',layer:'水底及草间',motion:'sucker'},
  '金色闪光鲦':{length:0.14,image:'shiner',layer:'中上层',motion:'shiner'},
  '大口黑鲈':{length:0.43,image:'largemouth-bass',layer:'中层及遮蔽物旁',motion:'bass'},
  '弓鳍鱼':{length:0.5,image:'bowfin',layer:'中下层及草泽',motion:'bowfin'},
  '非洲宝石慈鲷':{length:0.15,image:'african-jewel-cichlid',layer:'中下层及浅滩',motion:'jewel'},
  '豹纹翼甲鲶':{length:.42,image:'leopard-pleco',layer:'底层',bottom:true},
  '红鳍狗鱼':{length:.27,image:'redfin-pickerel',layer:'浅水草间',motion:'redfin'},
  '杰克登普西慈鲷':{length:.21,image:'jack-dempsey',layer:'中下层及沉木石块旁',motion:'dempsey'},
  '孔雀鲈':{length:.46,image:'peacock-bass',layer:'中上层至中层',motion:'peacock'},
  '链纹狗鱼':{length:.54,image:'chain-pickerel',layer:'中层及水草边缘',motion:'chain'},
  '佛罗里达雀鳝':{length:.72,image:'florida-gar',layer:'中上层至近水面',motion:'florida'},
  '长吻雀鳝':{length:.91,image:'longnose-gar',layer:'表层至中上层',motion:'longnose'}
};
export const stockable=item=>item&&Object.hasOwn(residents,item.name)&&typeof item.id==='string'&&/^[1-9]\d*$/.test(item.id)&&Number.isSafeInteger(+item.id);
export function stocked(layout){
  return (layout?.plots??[layout]).flatMap(p=>(p?.objects??[]).filter(o=>o?.resident).map(o=>o.resident));
}

export function availableStock(storage){
  const result=[];
  for(const [box,b] of (storage?.boxes??[]).entries()){
    if(!b?.unlocked||!Array.isArray(b.items))continue;
    for(const item of b.items)if(stockable(item))result.push({...item,box});
  }
  return result.concat(structuredClone(storage?.aquariumFish??[]));
}

// Work on a cloned slot, releasing outgoing warehouse spaces before any
// returns. Preserve the entire item, including gift origin and original cell.
export function transferStock(storage,layout,place){
  const desired=stocked(layout),previous=storage?.aquariumFish??[];
  if(!desired.length&&!previous.length)return {ok:true,changed:false};
  const available=new Map();
  for(const item of availableStock(storage)){
    if(!stockable(item)||available.has(item.id))return {ok:false,error:'仓库鱼只记录异常，已停止保存以保护存档。'};
    available.set(item.id,item);
  }
  const next=[];
  for(const ref of desired){
    const item=available.get(ref.id);
    if(!stockable(ref)||!item||item.name!==ref.name)return {ok:false,error:'这条鱼已被使用或不在仓库，请重新选择。'};
    next.push(item);available.delete(ref.id);
  }
  const ids=new Set(next.map(item=>item.id));
  if(previous.length===ids.size&&previous.every(item=>ids.has(item.id)))return {ok:true,changed:false};
  for(const box of storage.boxes)if(box?.unlocked)box.items=box.items.filter(i=>!ids.has(i.id));
  const returns=previous.filter(item=>!ids.has(item.id));
  // The deeper pleco needs two rows. Reserve those spaces before single rows.
  returns.sort((a,b)=>residents[b.name].length-residents[a.name].length);
  for(const {box,...item} of returns){
    if(!place(storage.boxes,item,box))return {ok:false,error:'仓库没有足够的连续空格，鱼仍在原缸。请整理仓库后再试。'};
  }
  if(next.length)storage.aquariumFish=next;
  else delete storage.aquariumFish;
  return {ok:true,changed:true};
}
