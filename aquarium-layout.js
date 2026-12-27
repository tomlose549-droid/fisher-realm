// Metres. Each display's local +Z faces the aisle. Side displays turn by 90°.
export const ROOM={side:10,height:2,eye:1.52,radius:.24,speed:1.4};
export const displays=[
  {name:'中央',x:0,z:-4,yaw:0},
  {name:'左侧',x:-3.36,z:-2.34,yaw:Math.PI/2},
  {name:'右侧',x:3.36,z:-2.34,yaw:-Math.PI/2}
];
export const sizes={
  wide:{width:3.6,depth:1.14},cube:{width:1.68,depth:1.38},
  round:{width:1.54,depth:1.54},empty:{width:0,depth:0}
};
export const finishes={
  tank:{wide:'全景缸',cube:'方形缸',round:'圆柱缸',empty:'移除'},
  plants:{meadow:'翠叶',ribbon:'长叶',ruby:'红莲',none:'无水草'},
  bed:{sand:'白沙',gravel:'河砾',basalt:'黑砂'},
  wall:{white:'纯白',wood:'浅橡木',sea:'青碧'},
  light:{day:'日光',warm:'暖光',blue:'月光'}
};
const defaults=[
  {tank:'wide',plants:'meadow',bed:'sand'},
  {tank:'round',plants:'ruby',bed:'basalt'},
  {tank:'cube',plants:'ribbon',bed:'gravel'}
];
export function layoutFrom(data){
  const valid=(key,value,fallback)=>typeof value==='string'&&Object.hasOwn(finishes[key],value)?value:fallback;
  return {wall:valid('wall',data?.wall,'white'),light:valid('light',data?.light,'day'),
    displays:defaults.map((initial,i)=>Object.fromEntries(Object.entries(initial).map(([k,v])=>[k,valid(k,data?.displays?.[i]?.[k],v)])))};
}
export function spawn(){return {x:0,z:2.45,yaw:0,pitch:-.14};}
export function walkable(x,z,layout){
  if(Math.max(Math.abs(x),Math.abs(z))>ROOM.side/2-ROOM.radius)return false;
  return displays.every((d,i)=>{
    const type=layout.displays[i].tank;
    if(type==='empty')return true;
    const {width,depth}=sizes[type];
    const dx=Math.abs(x-d.x),dz=Math.abs(z-d.z);
    if(type==='round')return Math.hypot(dx,dz)>=width/2+ROOM.radius;
    return Math.hypot(Math.max(0,(d.yaw?dz:dx)-width/2),Math.max(0,(d.yaw?dx:dz)-depth/2))>=ROOM.radius;
  });
}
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
