import {START,FULL,attach,bedValues,hangings,inPlot,plot,sandHeight,validBed,validMask,wallItem} from './aquarium-plots.js';
import {stockable} from './aquarium-stock.js';
// Metres. Positive local Z faces the viewer. Items in a tank use its own frame.
export const ROOM={side:10,height:3,eye:1.52,radius:.24,speed:1.4};
export const finishes={
  bed:{sand:'白沙',gravel:'河砾',basalt:'黑砂',coral:'珊瑚砂',clay:'赤陶砂'},
  wall:{white:'纯白',wood:'浅橡木',sea:'青碧',linen:'亚麻',slate:'岩灰',blush:'樱粉',lagoon:'浅海',bamboo:'竹青'},
  light:{day:'日光',warm:'暖光',blue:'月光',sunset:'夕照',ice:'冰蓝',rose:'蔷薇',mint:'薄荷',violet:'暮紫'}
};
const rect=(name,width,depth)=>({name,width,depth});
const disc=(name,width)=>({...rect(name,width,width),circle:true});
export const STAND=.68;
export const tanks={
  wide:{...rect('全景缸',3.6,1.14),height:.93},
  cube:{...rect('方形缸',1.68,1.38),height:.93},
  round:{...disc('圆柱缸',1.54),height:.93},
  nano:{...rect('微景方缸',.48,.4),height:.4},
  pearl:{...disc('珍珠小圆缸',.54),height:.48},
  vista:{...rect('巨幕长缸',4.8,1.7),height:1.6},
  tower:{...disc('巨型圆柱缸',3),height:1.85},
  ocean:{...rect('深海巨幕缸',16,7.5),height:10},
  abyss:{...disc('深蓝穹柱缸',10),height:7}
};
export const headroom=type=>Math.ceil((STAND+tanks[type].height+.06)*10)/10;
const clearance=o=>o.type==='partition'?Infinity:isTank(o)?STAND+tanks[o.type].height+.09:
  showpieces[o.type]?showpieces[o.type].height*modelScale(o):1.7;
export const exhibits={
  lounge:rect('湖绿单椅',.89,.82),tea:rect('午后茶几',.88,.56),bookcase:rect('藏书架',1.12,.4),
  telescope:rect('黄铜望远镜',1.04,.79),porcelain:disc('青花瓶插花',.76),
  radio:rect('复古收音机',.78,.42),bonsai:rect('松景盆栽',.92,.55)
};
export const showpieces={
  whaleSong:{...rect('鲸歌',3.4,1.33),tier:'giant',height:2.26},
  clipper:{...rect('远洋帆船',3.4,.9),tier:'giant',height:2.7},
  mapleGarden:{...rect('枫影石庭',3.4,1.8),tier:'giant',height:2.56},
  orrery:{...rect('鎏金星仪',.98,.98),tier:'large',height:1.3},
  pearlShell:{...rect('砗磲明珠',1.3,.9),tier:'large',height:1.19},
  seaNettle:{...rect('海月琉璃',.83,.76),tier:'large',height:1.3}
};
// Keep the original model at 100% so existing placements retain their footprint.
export const exhibitMax=300;
export function exhibitLimit(type,mask){
  // Leave room for the ceiling lamps and trim, rounded down to whole slider steps.
  return Math.min(exhibitMax,Math.floor((plot(mask).height-.055)*100/showpieces[type].height));
}
export function exhibitStart(type,mask){
  const area=plot(mask),s=showpieces[type];
  return Math.min(exhibitLimit(type,mask),Math.floor((area.width-.18)*100/s.width),
    Math.floor((area.depth-.18)*100/s.depth))/100;
}
export function placeExhibit(list,source,mask){
  const scale=exhibitStart(source.type,mask);
  let best=freePlace(list,null,{...source,scale},mask);
  if(best)return best;
  // Smaller copies fit the same footprint. Bisect the 10% fallback steps
  // instead of searching the whole room up to 26 more times.
  let low=4,high=Math.ceil(scale*10)-1;
  while(low<=high){
    const step=Math.floor((low+high)/2);
    const candidate=freePlace(list,null,{...source,scale:step/10},mask);
    if(candidate){best=candidate;low=step+1;}
    else high=step-1;
  }
  return best;
}
export const seascapes={
  beacon:disc('航标灯塔',.37),wreck:rect('沉船残骸',.79,.32),treasure:rect('海盗宝箱',.38,.32),
  divingBell:disc('黄铜潜水钟',.35),anchor:rect('铁锚礁',.45,.25),submarine:rect('迷你潜艇',.57,.24),
  pagoda:disc('五重塔',.43),torii:rect('朱红鸟居',.62,.21),ruins:rect('古柱遗迹',.57,.28),
  tubes:disc('蓝管海绵',.36),fanCoral:rect('晚霞海扇',.53,.21),plates:disc('紫叶珊瑚',.44)
};
export const riverbed={
  dragonRidge:rect('青龙石峰',.66,.39),tangledRoots:rect('盘根沉木',.78,.44),pebbleBar:rect('溪谷卵石',.63,.37)
};
export const partition=rect('隔墙 · 1 米',1,.12);
export const furniture={...tanks,...showpieces,partition,bench:rect('橡木凳',1.46,.48),pot:disc('盆栽',.74),lantern:disc('落地灯',.46),...exhibits};
export const stackingStones={
  slate:disc('青板岩',.5),sandstone:disc('赤砂岩',.5),quartz:disc('白纹石',.5),
  basaltRock:disc('玄武岩',.5),jade:disc('翠河石',.5)
};
export const isStone=o=>!!o&&Object.hasOwn(stackingStones,o.type);
export const aquaticPlants={
  pennywort:disc('铜钱草',.42),rotala:disc('红宫廷',.38),
  corkscrew:disc('螺旋苦草',.31),cabomba:disc('绿菊草',.4),
  anubias:disc('波叶水榕',.48),tigerLotus:disc('红虎斑睡莲',.54)
};
export const reefLife={
  giantKelp:disc('巨型海带',.36),bubbleTip:disc('泡泡海葵',.4),
  violetTip:disc('紫须海葵',.4),mintCarpet:disc('薄荷地毯葵',.4)
};
export const isAnemone=o=>!!o&&['bubbleTip','violetTip','mintCarpet'].includes(o.type);
export const isCoral=o=>!!o&&['branch','fanCoral','plates'].includes(o.type);
export const anemoneTier=tier=>tier==='micro'?'micro':'small';
export const coralCapacity=o=>shape(o).width*.4;
export const decor={
  ...riverbed,
  ...reefLife,
  ...aquaticPlants,
  ...stackingStones,
  meadow:disc('翠叶',.39),ribbon:disc('长叶',.39),ruby:disc('红莲',.39),
  rock:disc('青岩',.52),wood:rect('沉木',.8,.32),moss:disc('苔石',.28),
  arch:rect('石拱门',.72,.32),branch:disc('红枝珊瑚',.47),shell:disc('扇贝壳',.34),
  jar:disc('古陶罐',.33),spire:disc('石笋',.35),lotus:disc('睡莲',.41),
  fern:disc('蕨丛',.38),crystal:disc('水晶簇',.38),bridge:rect('木桥',.72,.34),...seascapes
};
export const sizes={...furniture,...decor,...Object.fromEntries(Object.entries(hangings).map(([k,v])=>[k,rect(v.name,v.width,.128)]))};
// Maximum nominal span (m). Even at 40% each tier exceeds the preceding one at 100%.
export const decorTiers={
  micro:{label:'微型',span:.07},small:{label:'小型',span:.19},medium:{label:'中型',span:.5},
  large:{label:'大型',span:1.3},giant:{label:'巨形',span:3.4},titan:{label:'泰坦',span:9}
};
// Maximum height above the bed in metres, including all three detail levels.
export const decorHeight={
  giantKelp:1,bubbleTip:.26,violetTip:.32,mintCarpet:.15,
  pennywort:.31,rotala:.54,corkscrew:.7,cabomba:.5,
  slate:.085,sandstone:.115,quartz:.15,basaltRock:.19,jade:.22,
  meadow:.55,ribbon:.64,ruby:.48,rock:.46,wood:.52,moss:.13,arch:.42,branch:.44,shell:.15,
  jar:.37,spire:.60,lotus:.46,fern:.34,crystal:.47,bridge:.29,beacon:.76,wreck:.54,
  treasure:.31,divingBell:.40,anchor:.52,submarine:.39,pagoda:.56,torii:.49,ruins:.57,
  tubes:.43,fanCoral:.34,plates:.34,
  dragonRidge:.51,tangledRoots:.52,pebbleBar:.16,anubias:.35,tigerLotus:.49
};
// Recommend the tallest legal kelp for an unscaled template. A tier chosen
// explicitly in the editor always takes precedence over the suggestions.
export function reefSize(tank,type){
  if(type!=='giantKelp')return {tier:'small'};
  const room=tanks[tank.type].height-.022-Math.min(...bedValues(tank))/100;
  for(const tier of Object.keys(decorTiers).reverse()){
    const scale=Math.min(1,Math.floor(room/decorTiers[tier].span*100)/100);
    if(scale>=.4)return {tier,scale};
  }
  return {tier:'micro'};
}
export function modelScale(o){
  const scale=o.scale??1;
  if(showpieces[o.type])return Math.max(.4,Math.min(scale,exhibitMax/100));
  const tier=isAnemone(o)?anemoneTier(o.tier):o.tier;
  // Pre-tier layouts retain their exact original geometry.
  if(!tier||!Object.hasOwn(decorTiers,tier)||!Object.hasOwn(decor,o.type))return scale;
  return decorTiers[tier].span*Math.max(.4,Math.min(scale,1))/Math.max(decor[o.type].width,decorHeight[o.type]);
}
export const isTank=o=>!!o&&Object.hasOwn(tanks,o.type);
export const door={x:0,z:4.14,yaw:0,width:1.8,depth:1.72};
export const spawn=layout=>({x:0,z:layout?.mask===FULL?2.45:3.52,yaw:0,pitch:-.14});
const choose=(options,value,fallback)=>typeof value==='string'&&Object.hasOwn(options,value)?value:fallback;
export function shape(o){
  const base=sizes[o.type]??o;
  const k=modelScale(o);
  if(k===1)return base;
  return {...base,width:base.width*k,depth:base.depth*k};
}
const axes=o=>{const c=Math.cos(o.yaw),s=Math.sin(o.yaw);return [[c,-s],[s,c]];};
const project=(a,b,[x,z])=>Math.abs((a.x-b.x)*x+(a.z-b.z)*z);
function extent(o,[x,z]){
  const {width,depth,circle}=shape(o);
  if(circle)return width/2;
  const [[c,s]]=axes(o);
  return (width*Math.abs(x*c+z*s)+depth*Math.abs(z*c-x*s))/2;
}
function nearBox(point,box,radius){
  const [u,v]=axes(box),{width,depth}=shape(box);
  const dx=Math.max(0,project(point,box,u)-width/2),dz=Math.max(0,project(point,box,v)-depth/2);
  return dx*dx+dz*dz<radius*radius;
}
export function overlaps(a,b,gap=0){
  const A=shape(a),B=shape(b);
  if(A.circle&&B.circle)return Math.hypot(a.x-b.x,a.z-b.z)<(A.width+B.width)/2+gap;
  if(A.circle)return nearBox(a,b,A.width/2+gap);
  if(B.circle)return nearBox(b,a,B.width/2+gap);
  return [...axes(a),...axes(b)].every(axis=>project(a,b,axis)<extent(a,axis)+extent(b,axis)+gap);
}
export function contains(o,x,z){
  const {width,depth,circle}=shape(o);
  if(circle)return Math.hypot(x-o.x,z-o.z)<=width/2;
  const [u,v]=axes(o);
  return project(o,{x,z},u)<=width/2&&project(o,{x,z},v)<=depth/2;
}
// Centimetres at the substrate. Flexible foliage can mingle, but its roots
// cannot overlap. Keep the entire outer silhouette for glass clearance.
const bases={
  giantKelp:[8],bubbleTip:[19],violetTip:[18],mintCarpet:[27],
  pennywort:[17],rotala:[15],corkscrew:[12],cabomba:[15],
  ...Object.fromEntries(Object.keys(stackingStones).map(type=>[type,[50]])),
  meadow:[18],ribbon:[17],ruby:[18],fern:[20],lotus:[19],branch:[22],
  rock:[42,28],wood:[76,21],moss:[20],shell:[26],jar:[30],spire:[31,14],
  crystal:[31,14],bridge:[70,31],arch:[69,22],beacon:[34],wreck:[76,27],
  treasure:[35,29],divingBell:[32],anchor:[42,19],submarine:[49,20],
  pagoda:[30,30],torii:[60,17],ruins:[54,24],tubes:[31],fanCoral:[52,13],plates:[40],
  dragonRidge:[64,38],tangledRoots:[68,36],pebbleBar:[62,36],anubias:[16],tigerLotus:[14]
};
export function footprintOf(o){
  const base=bases[o.type];
  if(!base)return o;
  const [w,d]=base,k=modelScale(o)/100;
  return {x:o.x,z:o.z,yaw:o.yaw,width:w*k,depth:(d??w)*k,circle:!d};
}
function underGate(gate,small,tank){
  const opening=gate.type==='arch'?.18:gate.type==='torii'?.19:0;
  const height=small.type==='moss'?.12:small.type==='shell'?.16:0;
  if(!opening||!height)return false;
  const s=sizes[tank.type],base=o=>sandHeight(tank,o.x/s.width,o.z/s.depth);
  const k=modelScale(gate);
  return project(gate,small,axes(gate)[0])+shape(small).width/2<=.18*k&&
    base(small)+height*modelScale(small)<=base(gate)+opening*k;
}
// Exact shared centres define a pile. The saved item array orders its layers
// from bottom to top. Removing a layer just lets the remaining stones settle.
export function stonePile(o,items){
  return items.filter(b=>isStone(b)&&b.x===o.x&&b.z===o.z);
}
export const stoneHeight=o=>decorHeight[o.type]*modelScale(o);
export const occupant=(o,list)=>o?.id?list.find(b=>b.support===o.id):undefined;
export const supportOf=(o,list)=>o.support?list.find(b=>b.id===o.support):undefined;
export const coralSeat=(type,nest)=>decorHeight[type]*(nest?.48:1);
export function supportLift(o,list){
  const host=supportOf(o,list);
  if(!host)return 0;
  const stone=isStone(host)?host:supportOf(host,list);
  const base=stone&&isStone(stone)?stonePile(stone,list).reduce((sum,s)=>sum+stoneHeight(s),0):0;
  return base+(isCoral(host)?coralSeat(host.type,o.nest)*modelScale(host):0);
}
// One central perch on an exposed stone, and one recessed or crown seat on a coral.
// A stone may carry a coral which in turn carries an anemone. No arbitrary chains.
export function mountItem(o,host,nest=false){
  delete o.support;delete o.nest;
  if(!host)return;
  o.support=host.id;o.x=host.x;o.z=host.z;
  if(nest&&isCoral(host))o.nest=true;
}
export function moveWithLoad(o,list){
  const child=occupant(o,list);
  if(!child)return;
  child.x=o.x;child.z=o.z;
  if(isCoral(child)){
    const animal=occupant(child,list);
    if(animal){animal.x=o.x;animal.z=o.z;}
  }
}
function attachmentProblem(o,list){
  if(!o.support)return '';
  const host=supportOf(o,list);
  if(!host||host===o||host.x!==o.x||host.z!==o.z||isStone(o))return '请将造景放在有效的支撑面上';
  if(list.some(b=>b.id!==o.id&&b.support===host.id))return '这里已有造景，请先移开';
  if(isStone(host)){
    if(stonePile(host,list).at(-1)!==host)return '请放到最上层的石头上';
    const s=shape(o);
    if(Math.max(s.width,s.depth)>=shape(host).width-1e-7)return '造景底面要比顶层石头小';
  }else if(isCoral(host)&&isAnemone(o)){
    return '这株珊瑚没有合适的天然附着面，请放在底砂或石面上';
  }else return '只有海葵能附着在珊瑚上';
  return '';
}
function sameMount(child,base,list){
  if(!child.support)return false;
  if(child.support===base.id)return true;
  if(!isStone(base)||child.x!==base.x||child.z!==base.z)return false;
  const host=supportOf(child,list);
  return isStone(host)||isStone(host&&supportOf(host,list));
}
// Motion is visual only and bounded by the spare space inside the declared
// envelope, including tentacle sway. Coordinates in the save never drift.
export function anemoneOffset(o,seconds){
  const r=shape(o).width*.034,phase=o.id*2.39996;
  return {x:r*Math.sin(seconds*.106+phase),z:r*.64*Math.cos(seconds*.079+phase)};
}
function pileProblem(o,list,parent){
  const pile=stonePile(o,list);
  if(!pile.includes(o))pile.push(o);
  if(pile.length>1&&list.some(child=>child.support&&pile.some(b=>b!==pile.at(-1)&&b.id===child.support)))return '请先移开石面上的造景';
  const s=sizes[parent.type];
  let width=Infinity,y=sandHeight(parent,o.x/s.width,o.z/s.depth);
  for(const b of pile){
    const diameter=shape(b).width;
    if(diameter>width+1e-7)return '上层石头不能比下层更宽';
    width=diameter;y+=stoneHeight(b);
  }
  return y>s.height-.022?'叠石超过缸盖，请缩小石头或降低底砂':'';
}
function needsClearance(a,b){
  return isAnemone(a)&&(isCoral(b)||isStone(b))||isAnemone(b)&&(isCoral(a)||isStone(a));
}
function crowded(a,b,tank,list){
  if(isStone(a)&&isStone(b)&&a.x===b.x&&a.z===b.z)return false;
  if(sameMount(a,b,list)||sameMount(b,a,list))return false;
  if(a.support||b.support||needsClearance(a,b))return overlaps(a,b,.003);
  return overlaps(footprintOf(a),footprintOf(b),.003)&&!underGate(a,b,tank)&&!underGate(b,a,tank);
}
// Partitions may touch at their ends, but cannot cross or occupy the same strip.
function roomOverlap(a,b){
  const flush=a.type==='partition'&&(b.type==='partition'||wallItem(b))||b.type==='partition'&&wallItem(a);
  return overlaps(a,b,flush?-1e-6:.035);
}
export function nextPartition(o,end=1,list=[]){
  const dx=end*partition.width*Math.cos(o.yaw),dz=-end*partition.width*Math.sin(o.yaw);
  let next={...o,x:o.x+dx,z:o.z+dz};
  // A middle segment can extend the whole row, including reversed panels.
  for(let i=0;i<list.length;i++){
    const neighbor=list.find(b=>b.type==='partition'&&Math.hypot(b.x-next.x,b.z-next.z)<1e-6&&
      Math.abs(Math.sin(b.yaw-o.yaw))<1e-6);
    if(!neighbor)break;
    next={...neighbor,x:neighbor.x+dx,z:neighbor.z+dz,yaw:o.yaw};
  }
  return next;
}
export function snapPartition(o,list,mask){
  let nearest=null,distance=.18;
  for(const b of list){
    if(b.type!=='partition'||b.id===o.id)continue;
    for(const end of [-1,1]){
      const {x,z,yaw}=nextPartition(b,end);
      const d=Math.hypot(x-o.x,z-o.z);
      if(d>=distance||problem({...o,x,z,yaw},list,null,mask))continue;
      nearest={x,z,yaw};
      distance=d;
    }
  }
  return nearest;
}
// Join collinear panels into mounting surfaces, even across colour boundaries.
// Anchors use the same x/z/yaw representation as perimeter art in legacy saves.
const mountOffset=partition.depth/2+.064;
export function partitionFaces(list){
  const pending=new Set(list.filter(o=>o.type==='partition')),faces=[];
  for(const start of pending){
    pending.delete(start);
    const panels=[start],c=Math.cos(start.yaw),s=Math.sin(start.yaw);
    for(const dir of [-1,1]){
      let last=start;
      while(pending.size){
        const next=[...pending].find(o=>Math.abs(Math.sin(o.yaw-start.yaw))<1e-6&&
          Math.hypot(o.x-last.x-dir*c*partition.width,o.z-last.z+dir*s*partition.width)<1e-6);
        if(!next)break;
        pending.delete(next);
        if(dir<0)panels.unshift(next);else panels.push(next);
        last=next;
      }
    }
    const x=(panels[0].x+panels.at(-1).x)/2,z=(panels[0].z+panels.at(-1).z)/2;
    for(const side of [1,-1])faces.push({panels,width:panels.length*partition.width,
      x:x+side*s*partition.depth/2,z:z+side*c*partition.depth/2,yaw:start.yaw+(side<0?Math.PI:0)});
  }
  return faces;
}
export function wallPose(o,x,z,mask,list){
  return attach(o,x,z,mask,[...plot(mask).edges,...partitionFaces(list)]);
}
export function mountedOn(art,panel){
  if(!wallItem(art)||panel.type!=='partition'||Math.abs(Math.sin(art.yaw-panel.yaw))>1e-6)return false;
  const [along,normal]=axes(panel);
  return Math.abs(project(art,panel,normal)-mountOffset)<1e-5&&
    project(art,panel,along)<(partition.width+hangings[art.type].width)/2-1e-6;
}
// Recompute from the start of the gesture so dragging back never accumulates drift.
export function moveWallArt(panel,list,before){
  const original=before.find(o=>o.id===panel.id),angle=panel.yaw-original.yaw;
  const c=Math.cos(angle),s=Math.sin(angle);
  for(const old of before){
    if(!mountedOn(old,original))continue;
    const x=old.x-original.x,z=old.z-original.z;
    Object.assign(list.find(o=>o.id===old.id),{x:panel.x+x*c+z*s,z:panel.z-x*s+z*c,yaw:old.yaw+angle});
  }
}
export function problem(o,list,parent,mask=FULL){
  if(!Number.isFinite(o.x)||!Number.isFinite(o.z))return '物件位置无效';
  if(isTank(o)&&plot(mask).height<headroom(o.type))return '含底座和缸盖，层高至少需要 '+headroom(o.type)+' 米';
  if(wallItem(o)){
    const anchor=wallPose(o,o.x,o.z,mask,list);
    if(!anchor||Math.hypot(o.x-anchor.x,o.z-anchor.z)>.001||Math.cos(anchor.yaw-o.yaw)<.99999999)return '请将墙饰放在足够宽的墙面上';
    if(o.z>4.8&&Math.abs(o.x)<.83+sizes[o.type].width/2)return '请留出门口';
    if(o.y<hangings[o.type].height/2+.15||o.y>plot(mask).height-hangings[o.type].height/2-.12)return '墙饰超出墙面';
    if(plot(mask).edges.some(b=>overlaps(o,b,-1e-6)))return '墙饰超出展厅边界';
    return list.some(b=>b.id!==o.id&&roomOverlap(o,b)&&(!wallItem(b)?o.y-hangings[o.type].height/2<clearance(b):
      Math.abs(o.y-b.y)<(hangings[o.type].height+hangings[b.type].height)/2+.02))?'墙饰位置重叠':'';
  }
  const frame=parent&&sizes[parent.type],edge=.033;
  if(parent&&isAnemone(o)&&!['micro','small'].includes(o.tier))return '海葵仅支持微型和小型';
  if(showpieces[o.type]){
    if(parent)return '展厅装饰只能放在鱼缸外';
    if(modelScale(o)>exhibitLimit(o.type,mask)/100)return '装饰超过展厅层高';
  }
  if(parent&&o.support){
    const error=attachmentProblem(o,list);
    if(error)return error;
  }
  if(parent&&isStone(o)){
    const error=pileProblem(o,list,parent);
    if(error)return error;
  }
  if(parent&&(o.tier||o.support)){
    const host=supportOf(o,list);
    const top=b=>decorHeight[b.type]*modelScale(b)+supportLift(b,list);
    const height=isCoral(host)?Math.max(top(host),top(o)):top(o);
    if(height+sandHeight(parent,o.x/frame.width,o.z/frame.depth)>frame.height-.022)return '造景超过缸盖，请缩小或降低底砂';
  }
  if(!parent){
    if(!inPlot(o.x,o.z,mask)||plot(mask).edges.some(b=>overlaps(o,b,.085)))return '超出展厅边界';
  }else if(frame.circle){
    const {width,depth,circle}=shape(o),[u,v]=axes(o);
    const outer=circle?Math.hypot(o.x,o.z)+width/2:
      Math.hypot(Math.abs(o.x*u[0]+o.z*u[1])+width/2,Math.abs(o.x*v[0]+o.z*v[1])+depth/2);
    if(outer>frame.width/2-edge)return '超出圆缸边缘';
  }else if(Math.abs(o.x)+extent(o,[1,0])>frame.width/2-edge||Math.abs(o.z)+extent(o,[0,1])>frame.depth/2-edge){
    return '超出缸内边缘';
  }
  if(!parent&&overlaps(o,door,.03))return '请留出门口通道';
  if(list.some(b=>b.id!==o.id&&(parent?crowded(o,b,parent,list):
    (!wallItem(b)||b.y-hangings[b.type].height/2<clearance(o))&&roomOverlap(o,b))))return '与其他物件重叠';
  return '';
}
const initial=[
  {tank:'wide',plants:'meadow',bed:'sand',x:0,z:-4,yaw:0},
  {tank:'round',plants:'ruby',bed:'basalt',x:-3.36,z:-2.34,yaw:Math.PI/2},
  {tank:'cube',plants:'ribbon',bed:'gravel',x:3.36,z:-2.34,yaw:-Math.PI/2}
];
function legacy(data){
  return initial.flatMap((d,i)=>{
    const old=data?.displays?.[i];
    if(old?.tank==='empty')return [];
    const type=choose(tanks,old?.tank,d.tank),bed=choose(finishes.bed,old?.bed,d.bed);
    const plant=choose({ruby:1,ribbon:1,meadow:1,none:1},old?.plants,d.plants);
    const tank={id:i+1,type,x:d.x,z:d.z,yaw:d.yaw,bed,fill:100,items:[]};
    function add(kind,x,z,scale=1){
      const id=tank.items.length+1,o={id,type:kind,x,z,scale,yaw:id*2.38%6.28};
      if(!problem(o,tank.items,tank))tank.items.push(o);
    }
    if(type==='wide'){
      add('rock',-1,.123);add('rock',1.12,.129,.83);
      add('moss',-.616,.28);add('moss',.85,.34,.73);
      if(plant!=='none'){
        for(const [x,z,k] of [[-1.55,-.28,1],[-1.14,-.323,1],[-.73,-.31,1],[-.36,-.26,.8],[.01,-.35,.6],
          [.51,-.29,.8],[.89,-.31,1],[1.29,-.29,.94],[1.615,-.18,.65],[-1.49,.14,.97],[-.51,.015,.56],
          [-.355,.309,.45],[.48,.04,.6],[.72,.08,.54],[1.53,.18,.96],[1.36,.42,.46]])add(plant,x,z,k);
      }
    }else{
      add('rock',.17,.06);add('moss',-.21,.32);
      if(plant!=='none')for(const [x,z,k] of [[-.42,-.06,1],[-.21,-.44,1],[.22,-.45,1],[.5,-.192,.68],
        [-.49,.32,.65],[.44,.395,.58],[.069,.46,.63],[-.151,.06,.47]])add(plant,x,z,k);
    }
    return [tank];
  });
}
export const limits={objects:32,tanks:12,items:120};
export function capacity(layout,parent,o){
  if(parent&&parent.items.length>=limits.items)return '单缸最多 '+limits.items+' 件造景';
  if(!parent&&layout.objects.length>=limits.objects)return '展厅最多 32 件物件';
  if(!parent&&isTank(o)&&layout.objects.filter(isTank).length>=limits.tanks)return '最多布置 12 个鱼缸';
  return '';
}
export function layoutFrom(data){
  const mask=validMask(data?.mask)?data.mask:data?FULL:START;
  const layout={version:2,mask,wall:choose(finishes.wall,data?.wall,'white'),light:choose(finishes.light,data?.light,'day'),objects:[]};
  if(data?.version!==2){
    layout.objects=legacy(data);
    if(!data){
      const [wide]=layout.objects;
      wide.z=-1.26;
      layout.objects=[wide,{id:2,type:'pot',x:-1.54,z:.15,yaw:0},
        {id:3,type:'bench',x:1.6,z:.58,yaw:-Math.PI/2},
        {id:4,type:'wave',...attach({type:'wave'},0,-2,START),y:2.21}];
    }
    return layout;
  }
  function load(records,parent){
    const list=parent?parent.items:layout.objects;
    const ordered=Array.isArray(records)?records.slice():[];
    // A dragged ornament can precede its support in older inventory order.
    if(parent)ordered.sort((a,b)=>rank(a)-rank(b));
    else ordered.sort((a,b)=>Number(wallItem(a))-Number(wallItem(b)));
    function rank(r){return isAnemone(r)?2:r?.support?1:0;}
    const displaced=[];
    for(const record of ordered){
      if(!record||!choose(parent?decor:{...furniture,...hangings},record.type,null))continue;
      if(parent&&isAnemone(record)&&['medium','large','giant','titan'].includes(record.tier))continue;
      const {id,type,x,z,yaw}=record;
      if(!Number.isSafeInteger(id)||id<1||id>1e9||list.some(o=>o.id===id)||![x,z,yaw].every(Number.isFinite))continue;
      const o={id,type,x,z,yaw};
      // A missing or unknown finish follows the current hall, including old partitions.
      if(type==='partition'&&choose(finishes.wall,record.finish,null))o.finish=record.finish;
      if(!parent&&showpieces[type])o.scale=Number.isFinite(record.scale)?modelScale(record):1;
      if(parent){
        o.scale=Number.isFinite(record.scale)&&record.scale>=.4&&record.scale<=1?record.scale:1;
        if(choose(decorTiers,record.tier,null))o.tier=record.tier;
        if(isAnemone(o))o.tier=anemoneTier(o.tier);
        if(Number.isSafeInteger(record.support)&&record.support>0){
          const host=list.find(b=>b.id===record.support);
          if(host)mountItem(o,host,record.nest===true);
        }
      }
      if(wallItem(o))o.y=Number.isFinite(record.y)?record.y:1.85;
      if(capacity(layout,parent,o))continue;
      if(problem(o,list,parent,mask)){
        // Old sand placements only checked the foot of each animal. Defer
        // relocation until all other valid positions have been reserved.
        if(parent&&isAnemone(o)&&((record.support&&isCoral(supportOf(o,list)))||(!record.support&&list.some(b=>needsClearance(o,b)&&
          overlaps(o,b,.003)&&!overlaps(footprintOf(o),footprintOf(b),.003)))))displaced.push(o);
        continue;
      }
      list.push(o);
      if(isTank(o)){
        o.bed=choose(finishes.bed,record.bed,'sand');o.items=[];
        if(stockable(record.resident))o.resident={id:record.resident.id,name:record.resident.name};
        o.fill=Number.isFinite(record.fill)?Math.max(0,Math.min(100,Math.round(record.fill))):100;
        if(validBed(o,record.sculpt,true,tanks[type]))o.sculpt=[...record.sculpt];
        else if(validBed(o,record.levels,false,tanks[type]))o.levels=[...record.levels];
        load(record.items,o);
      }
    }
    for(const o of displaced){
      if(capacity(layout,parent,o)||list.some(b=>b.id===o.id))continue;
      const safe=freePlace(list,parent,o)??freePlace(list,parent,{...o,tier:'micro',scale:.4});
      if(safe)list.push({...safe,id:o.id});
      else throw Error('海葵无法安全安放，已停止加载以保护原存档');
    }
    if(parent?list.some(b=>b.support||isAnemone(b)):list.some(wallItem)){
      const order=new Map(records.map((r,i)=>[r?.id,i]));
      list.sort((a,b)=>order.get(a.id)-order.get(b.id));
    }
  }
  load(data.objects,null);
  return layout;
}
export function freePlace(list,parent,source,mask=FULL,preferred=null){
  const o=structuredClone(source);
  if(parent)mountItem(o,null);
  o.id=1;while(list.some(b=>b.id===o.id))o.id++;
  if(isTank(o)&&headroom(o.type)>plot(mask).height)return null;
  if(parent){
    const s=sizes[parent.type],item=shape(o);
    // Reject impossible sizes before searching thousands of points in a giant tank.
    const w=s.width/2-.033-extent(o,[1,0]),d=s.depth/2-.033-extent(o,[0,1]);
    if(w<0||d<0)return null;
    if(s.circle&&!item.circle&&Math.hypot(item.width,item.depth)>s.width-.066)return null;
    if(o.tier&&decorHeight[o.type]*modelScale(o)+Math.min(...bedValues(parent))/100>s.height-.022)return null;
    // Only search viable centres. Scale the sampling interval with the base
    // of large ornaments and include both glass margins even off the grid.
    const base=footprintOf(o),step=Math.max(.05,Math.min(.25,base.width/12,base.depth/12));
    const x=Math.max(-w,Math.min(w,source.x)),z=Math.max(-d,Math.min(d,source.z));
    const left=Math.ceil((x+w)/step),right=Math.ceil((w-x)/step);
    const back=Math.ceil((z+d)/step),front=Math.ceil((d-z)/step);
    // Cheap inscribed circles skip occupied samples without repeating a full
    // collision scan at each grid point. Keep openings under gates accessible.
    const blockers=list.filter(b=>!underGateType(o,b)&&!underGateType(b,o)).map(b=>{
      const footprint=footprintOf(b);
      const r=(Math.min(base.width,base.depth)+Math.min(footprint.width,footprint.depth))/2+.003;
      return {x:b.x,z:b.z,squared:r*r};
    });
    function underGateType(a,b){
      return (a.type==='arch'||a.type==='torii')&&(b.type==='shell'||b.type==='moss');
    }
    function fits(i,j){
      o.x=Math.max(-w,Math.min(w,x+i*step));
      o.z=Math.max(-d,Math.min(d,z+j*step));
      for(const b of blockers)if((o.x-b.x)**2+(o.z-b.z)**2<b.squared)return false;
      return !problem(o,list,parent,mask);
    }
    if(fits(0,0))return o;
    const limit=Math.max(left,right,back,front);
    for(let n=1;n<=limit;n++){
      for(let i=-Math.min(n,left);i<=Math.min(n,right);i++){
        if((n<=back&&fits(i,-n))||(n<=front&&fits(i,n)))return o;
      }
      for(let j=-Math.min(n-1,back);j<=Math.min(n-1,front);j++){
        if((n<=left&&fits(-n,j))||(n<=right&&fits(n,j)))return o;
      }
    }
    return null;
  }
  if(wallItem(o)){
    o.y??=2.19;
    const faces=partitionFaces(list);
    if(preferred?.type==='partition'){
      for(const face of faces.filter(f=>f.panels.includes(preferred))){
        const pose=attach(o,preferred.x,preferred.z,mask,[face]);
        if(pose&&!problem({...o,...pose},list,null,mask))return {...o,...pose};
      }
      return null;
    }
    if(wallItem(preferred)||source.id){
      const ref=preferred??source;
      for(const face of faces.filter(f=>f.panels.some(p=>mountedOn(ref,p)))){
        const step=(hangings[ref.type].width+hangings[o.type].width)/2+.05;
        for(const delta of [step,-step,0]){
          const pose=attach(o,ref.x+delta*Math.cos(face.yaw),ref.z-delta*Math.sin(face.yaw),mask,[face]);
          if(pose&&!problem({...o,...pose},list,null,mask))return {...o,...pose};
        }
      }
    }
    for(const e of plot(mask).edges)for(let i=.5;i<e.width&&i<=1+list.length*3;i+=.25){
      const offset=e.width>10?Math.min(e.width/2-.01,i-.5):i-e.width/2;
      Object.assign(o,attach(o,e.x+offset*Math.cos(e.yaw),e.z-offset*Math.sin(e.yaw),mask));
      if(!problem(o,list,null,mask))return o;
    }
    for(const face of faces)for(const panel of face.panels){
      const pose=attach(o,panel.x,panel.z,mask,[face]);
      if(pose&&!problem({...o,...pose},list,null,mask))return {...o,...pose};
    }
    return null;
  }
  const large=o.type==='ocean'||o.type==='abyss';
  // Avoid probing thousands of out-of-bounds positions at each smaller scale.
  const bounds=showpieces[o.type]?plot(mask):null;
  const rx=bounds&&bounds.width/2-extent(o,[1,0])-.085;
  const rz=bounds&&bounds.depth/2-extent(o,[0,1])-.085;
  if(bounds&&(rx<0||rz<0))return null;
  const step=large ? .5 : .2,limit=50;
  // The long display only fits lengthwise in the starter hall. Keep copies at their original angle.
  const angles=(o.type==='vista'||o.type==='ocean')&&!source.id?[source.yaw,source.yaw+Math.PI/2]:[source.yaw];
  if(mask.startsWith('@')){
    const area=plot(mask);
    for(const run of [area,...area.runs]){
      for(const yaw of angles){
        o.yaw=yaw;
        const w=extent(o,[1,0]),d=extent(o,[0,1]);
        const left=run.x-run.width/2+w+.09,right=run.x+run.width/2-w-.09;
        const back=run.z-run.depth/2+d+.09,front=run.z+run.depth/2-d-.09;
        if(left>right||back>front)continue;
        const xs=[source.x,run.x,left,right],zs=large?[run.z,back,front]:[source.z,run.z,back,front];
        for(const b of list){
          const dx=extent(b,[1,0])+w+.05,dz=extent(b,[0,1])+d+.05;
          xs.push(b.x-dx,b.x+dx);zs.push(b.z-dz,b.z+dz);
        }
        for(const z of zs)for(const x of xs){
          if(x<left||x>right||z<back||z>front)continue;
          o.x=x;o.z=z;
          if(!problem(o,list,null,mask)&&(!(isTank(o)||showpieces[o.type])||openEntrance({mask,objects:[...list,o]})))return o;
        }
      }
    }
    if(large)return null;
  }
  // Try nearby positions first, including spaces across the centre line.
  for(let n=0;n<=limit;n++)for(let i=-n;i<=n;i++)for(const j of n===0?[0]:[-n,n]){
    for(const [dx,dz] of [[i,j],[j,i]]){
      o.x=source.x+dx*step;o.z=source.z+dz*step;
      if(bounds&&(Math.abs(o.x-bounds.x)>rx||Math.abs(o.z-bounds.z)>rz))continue;
      for(const yaw of angles){
        o.yaw=yaw;
        if(problem(o,list,parent,mask))continue;
        if((o.type==='tower'||o.type==='vista'||showpieces[o.type])&&!openEntrance({mask,objects:[...list,o]}))continue;
        return o;
      }
    }
  }
  return null;
}
export function walkable(x,z,layout,r=ROOM.radius){
  const mask=layout.mask??FULL;
  if(!inPlot(x,z,mask)||plot(mask).edges.some(v=>nearBox({x,z},v,r)))return false;
  return !layout.objects.some(o=>{
    if(wallItem(o))return false;
    const s=shape(o);
    return s.circle?Math.hypot(x-o.x,z-o.z)<s.width/2+r:nearBox({x,z},o,r);
  });
}
// Flood from the reserved entrance. Extra clearance covers the segments between
// samples as well as the final short step to the player's exact position.
function reachable(layout,goal){
  const size=81,start=40+73*size,seen=new Uint8Array(size*size),queue=[start];
  seen[start]=1;
  for(let k=0;k<queue.length;k++){
    const i=queue[k],x=(i%size-40)/8,z=(Math.floor(i/size)-40)/8;
    if(!walkable(x,z,layout,ROOM.radius+.09))continue;
    if(goal(x,z))return true;
    for(const j of [i-size,i-1,i+1,i+size])if(!seen[j]){seen[j]=1;queue.push(j);}
  }
  return false;
}
// In expanded halls, compress long straight corridors into single edges. Test
// the entire swept strip, so no step can jump across a tank or an inner wall.
function routeTo(layout,goal){
  const obstacles=[...plot(layout.mask).edges,...layout.objects.filter(o=>!wallItem(o))];
  const xs=new Set([0,goal.x]),zs=new Set([4.125,goal.z]),r=ROOM.radius+.01;
  for(const b of obstacles){
    const dx=extent(b,[1,0])+r+.04,dz=extent(b,[0,1])+r+.04;
    xs.add(b.x-dx).add(b.x+dx);zs.add(b.z-dz).add(b.z+dz);
  }
  const X=[...xs].sort((a,b)=>a-b),Z=[...zs].sort((a,b)=>a-b);
  const queue=new Set([X.indexOf(0)+X.length*Z.indexOf(4.125)]);
  for(const key of queue){
    const i=key%X.length,j=Math.floor(key/X.length),x=X[i],z=Z[j];
    if(x===goal.x&&z===goal.z)return true;
    for(const [a,b] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
      const next=a+b*X.length;
      if(X[a]===undefined||Z[b]===undefined||queue.has(next))continue;
      const strip={x:(x+X[a])/2,z:(z+Z[b])/2,yaw:0,width:Math.abs(x-X[a])+2*r,depth:Math.abs(z-Z[b])+2*r};
      if(!obstacles.some(o=>overlaps(strip,o)))queue.add(next);
    }
  }
  return false;
}
export function safePosition(p,layout){
  if(walkable(p.x,p.z,layout)&&(layout.mask?.startsWith('@')?routeTo(layout,p):
    reachable(layout,(x,z)=>Math.hypot(x-p.x,z-p.z)<.09)))return p;
  return {...spawn(),z:4.125};
}
export const openEntrance=layout=>reachable(layout,(_,z)=>z<Math.max(1.6,5-plot(layout.mask??FULL).depth+1));
export function walk(p,forward,right,seconds,layout){
  const length=Math.hypot(forward,right);
  if(!length)return;
  const distance=ROOM.speed*seconds,steps=Math.max(1,Math.ceil(distance/.06));
  const k=distance/(length*steps),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  const dx=(right*c-forward*s)*k,dz=(-forward*c-right*s)*k;
  for(let i=0;i<steps;i++){
    if(walkable(p.x+dx,p.z,layout))p.x+=dx;
    if(walkable(p.x,p.z+dz,layout))p.z+=dz;
  }
}
export function estateFrom(data){
  if(data?.version!==3)return {version:3,active:0,plots:[layoutFrom(data)]};
  if(!Array.isArray(data.plots)||!data.plots.length||data.plots.length>3||!Number.isInteger(data.active)||!data.plots[data.active])throw Error('地皮记录异常，已停止加载');
  return {version:3,active:data.active,plots:data.plots.map(layoutFrom)};
}
export function plotError(layout,mask){
  if(!validMask(mask))return '请连接所有地格并保留入口';
  for(const o of layout.objects){
    const error=problem(o,layout.objects,null,mask);
    if(error)return sizes[o.type].name+' · '+error;
  }
  if(!openEntrance({...layout,mask}))return '请留出一条通往展厅的走道';
  return '';
}
