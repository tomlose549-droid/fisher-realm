// Row-major 1 m cells. The two centre cells along the south edge face the door.
export const FULL='1'.repeat(100),START='0'.repeat(30)+'0001111000'.repeat(7);
export const entrance=[84,85,94,95];
const filled=(m,x,z)=>x>=0&&x<10&&z>=0&&z<10&&m[z*10+x]==='1';
export function validMask(m){
  if(typeof m!=='string'||!/^[01]{100}$/.test(m)||entrance.some(i=>m[i]!=='1'))return false;
  const seen=new Set([94]);
  for(const i of seen){
    const x=i%10,z=Math.floor(i/10);
    for(const [a,b] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]])if(filled(m,a,b))seen.add(b*10+a);
  }
  return seen.size===m.split('1').length-1;
}
const cache=new Map();
export function plot(mask=START){
  if(cache.has(mask))return cache.get(mask);
  const tiles=[],walls=[],runs=[],voids=[];
  let left=5,right=-5,top=5;
  for(let j=0;j<10;j++){
    let run=null;
    for(let i=0;i<10;i++){
      const x=i-4.5,z=j-4.5;
      if(!filled(mask,i,j)){
        voids.push({x,z,width:1,depth:1,yaw:0});run=null;continue;
      }
      left=Math.min(left,x-.5);right=Math.max(right,x+.5);top=Math.min(top,z-.5);
      tiles.push({x,z});
      if(!run){run={x,z,width:1};runs.push(run);}else{run.x+=.5;run.width++;}
      for(const [dx,dz,yaw] of [[0,-1,0],[-1,0,Math.PI/2],[0,1,Math.PI],[1,0,-Math.PI/2]]){
        if(!filled(mask,i+dx,j+dz))walls.push({x:x+dx/2,z:z+dz/2,yaw});
      }
    }
  }
  const edges=[];
  for(const w of walls){
    const vertical=Math.abs(Math.sin(w.yaw))>.5;
    const key=vertical?'z':'x',fixed=vertical?'x':'z';
    const edge=edges.find(e=>e.yaw===w.yaw&&e[fixed]===w[fixed]&&e[key]+e.width/2===w[key]-.5);
    if(edge){edge.width++;edge[key]+=.5;}
    else edges.push({...w,width:1});
  }
  const result={tiles,edges,runs,voids,width:right-left,depth:5-top,x:(left+right)/2,z:(top+5)/2};
  if(cache.size>24)cache.clear();
  cache.set(mask,result);return result;
}
export function inPlot(x,z,mask=START){
  return filled(mask,Math.floor(x+5),Math.floor(z+5));
}
export const hangings={
  print:{name:'林影画',width:.78,height:.86},clock:{name:'黄铜钟',width:.61,height:.61},
  sconce:{name:'月弧壁灯',width:.44,height:.68},shelf:{name:'绿植架',width:.84,height:.67},
  wave:{name:'浪纹浮雕',width:.91,height:.47}
};
export const wallItem=o=>!!o&&Object.hasOwn(hangings,o.type);
// Project onto the inward side of the closest wall run. Recesses and islands use the same data.
export function attach(o,x,z,mask){
  let best=Infinity,pose=null;
  for(const edge of plot(mask).edges){
    const limit=(edge.width-hangings[o.type].width)/2-.025;
    if(limit<0)continue;
    const a=Math.cos(edge.yaw),b=Math.sin(edge.yaw);
    const t=Math.max(-limit,Math.min(limit,(x-edge.x)*a-(z-edge.z)*b));
    const px=edge.x+a*t+b*.064,pz=edge.z-b*t+a*.064;
    const d=Math.hypot(x-px,z-pz);
    if(d<best){best=d;pose={x:px,z:pz,yaw:edge.yaw};}
  }
  return pose;
}
export const bedGrid=t=>({cols:t.type==='wide'||t.type==='vista'?8:4,rows:4});
export const bedValues=t=>t.levels??Array(bedGrid(t).cols*4).fill(7.5);
export function sandHeight(t,x,z){
  if(!t.levels)return .075;
  const {cols,rows}=bedGrid(t);
  const u=Math.max(0,Math.min(cols-1,(x+.5)*cols-.5)),v=Math.max(0,Math.min(rows-1,(z+.5)*rows-.5));
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const row=k=>t.levels[k*cols+i]*(1-a)+t.levels[k*cols+Math.min(cols-1,i+1)]*a;
  return (row(j)*(1-b)+row(Math.min(j+1,rows-1))*b)/100;
}
export function resizeBed(t,previous){
  const {cols,rows}=bedGrid(t);
  return Array.from({length:cols*rows},(_,i)=>Math.round(sandHeight(previous,(i%cols+.5)/cols-.5,(Math.floor(i/cols)+.5)/rows-.5)*100));
}
