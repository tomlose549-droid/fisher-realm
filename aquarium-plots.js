// Row-major 1 m cells. The two centre cells along the south edge face the door.
export const FULL='1'.repeat(100),START='0'.repeat(30)+'0001111000'.repeat(7);
export const entrance=[84,85,94,95];
const filled=(m,x,z)=>x>=0&&x<10&&z>=0&&z<10&&m[z*10+x]==='1';
export function validMask(m){
  if(typeof m==='string'&&m.startsWith('@')){
    try{return connected(m);}catch{return false;}
  }
  if(typeof m!=='string'||!/^[01]{100}$/.test(m)||entrance.some(i=>m[i]!=='1'))return false;
  const seen=new Set([94]);
  for(const i of seen){
    const x=i%10,z=Math.floor(i/10);
    for(const [a,b] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]])if(filled(m,a,b))seen.add(b*10+a);
  }
  return seen.size===m.split('1').length-1;
}
const cache=new Map();
// Large plots use non-overlapping [left, back, right, front] rectangles in
// metres. A wide empty hall takes the same space as a small one. The original
// 100-bit mask remains the canonical format for rooms inside the old board.
function rectsOf(mask){
  return plot(mask).runs.map(({x,z,width,depth})=>[x-width/2,z-depth/2,x+width/2,z+depth/2]);
}
function pack(rects,height){
  if(height===3&&rects.every(([l,t,r,b])=>l>=-5&&t>=-5&&r<=5&&b<=5)){
    const bits=Array(100).fill('0');
    for(const [l,t,r,b] of rects)for(let z=t;z<b;z++)bits.fill('1',(z+5)*10+l+5,(z+5)*10+r+5);
    return bits.join('');
  }
  return '@'+JSON.stringify([height,rects]);
}
export function rectangle(width,depth,height=3){
  const x=-Math.floor(width/2);
  return pack([[x,5-depth,x+width,5]],height);
}
export const withHeight=(mask,height)=>height===plot(mask).height?mask:pack(rectsOf(mask),height);
export function changeCell(mask,x,z,on){
  if(z>=5||inPlot(x+.5,z+.5,mask)===on)return mask;
  const rects=rectsOf(mask),height=plot(mask).height;
  if(on){
    const row=rects.find(([l,t,r,b])=>t===z&&b===z+1&&(r===x||l===x+1));
    if(row){row[0]=Math.min(row[0],x);row[2]=Math.max(row[2],x+1);}
    else rects.push([x,z,x+1,z+1]);
  }else{
    const i=rects.findIndex(([l,t,r,b])=>l<=x&&x<r&&t<=z&&z<b);
    const [[l,t,r,b]]=rects.splice(i,1);
    if(t<z)rects.push([l,t,r,z]);
    if(b>z+1)rects.push([l,z+1,r,b]);
    if(l<x)rects.push([l,z,x,z+1]);
    if(r>x+1)rects.push([x+1,z,r,z+1]);
  }
  return pack(rects,height);
}
function expanded(mask){
  const [height,rects]=JSON.parse(mask.slice(1));
  if(!Number.isFinite(height)||height<3||!Array.isArray(rects)||!rects.length)throw Error('地皮尺寸无效');
  const runs=[],edges=[],lines=new Map();
  let left=Infinity,right=-Infinity,top=Infinity,area=0;
  // Sweep signed intervals along each shared boundary to cancel interior walls.
  function line(vertical,fixed,a,b,sign){
    const key=(vertical?'v':'h')+fixed;
    if(!lines.has(key))lines.set(key,{vertical,fixed,events:new Map()});
    const {events}=lines.get(key);
    events.set(a,(events.get(a)??0)+sign);events.set(b,(events.get(b)??0)-sign);
  }
  for(const rect of rects){
    if(!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isSafeInteger))throw Error('地格无效');
    const [l,t,r,b]=rect;
    if(l>=r||t>=b||b>5)throw Error('地格范围无效');
    left=Math.min(left,l);right=Math.max(right,r);top=Math.min(top,t);
    runs.push({x:(l+r)/2,z:(t+b)/2,width:r-l,depth:b-t});area+=(r-l)*(b-t);
    line(false,t,l,r,1);line(false,b,l,r,-1);line(true,l,t,b,1);line(true,r,t,b,-1);
  }
  for(const {vertical,fixed,events} of lines.values()){
    let sign=0,start;
    for(const [end,delta] of [...events].sort((a,b)=>a[0]-b[0])){
      if(!delta)continue;
      if(sign){
        const mid=(start+end)/2;
        edges.push({x:vertical?fixed:mid,z:vertical?mid:fixed,width:end-start,depth:0,
          yaw:vertical?sign*Math.PI/2:sign>0?0:Math.PI});
      }
      sign+=delta;start=end;
    }
  }
  return {height,area,edges,runs,width:right-left,depth:5-top,x:(left+right)/2,z:(top+5)/2};
}
function connected(mask){
  const {runs}=plot(mask);
  if(entrance.some(i=>!inPlot(i%10-4.5,Math.floor(i/10)-4.5,mask)))return false;
  const seen=new Set([runs[0]]);
  for(const a of seen)for(const b of runs){
    if(a===b)continue;
    const dx=(a.width+b.width)/2-Math.abs(a.x-b.x),dz=(a.depth+b.depth)/2-Math.abs(a.z-b.z);
    if(dx>0&&dz>0)return false;
    if((dx===0&&dz>0)||(dz===0&&dx>0))seen.add(b);
  }
  return seen.size===runs.length;
}
export function plot(mask=START){
  if(cache.has(mask))return cache.get(mask);
  if(cache.size>24)cache.clear();
  if(mask.startsWith('@')){
    const result=expanded(mask);cache.set(mask,result);return result;
  }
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
      if(!run){run={x,z,width:1,depth:1};runs.push(run);}else{run.x+=.5;run.width++;}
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
    else edges.push({...w,width:1,depth:0});
  }
  const result={tiles,edges,runs,voids,area:tiles.length,height:3,width:right-left,depth:5-top,x:(left+right)/2,z:(top+5)/2};
  cache.set(mask,result);return result;
}
export function inPlot(x,z,mask=START){
  if(mask.startsWith('@'))return plot(mask).runs.some(r=>x>=r.x-r.width/2&&x<r.x+r.width/2&&z>=r.z-r.depth/2&&z<r.z+r.depth/2);
  return filled(mask,Math.floor(x+5),Math.floor(z+5));
}
export const wallArt={
  helm:{name:'柚木船舵',width:.78,height:.78},buoy:{name:'航海救生圈',width:.66,height:.66},
  porthole:{name:'落日舷窗',width:.85,height:.85},compass:{name:'罗盘星',width:.84,height:.84},
  weaving:{name:'山岚挂毯',width:.83,height:1.04},lunar:{name:'月相挂饰',width:1.32,height:.37}
};
export const paintings={
  mistPeaks:{name:'云岫归舟',width:.88,height:.88},
  tideTower:{name:'潮汐灯塔',width:.88,height:.88},
  moonJellies:{name:'海月流光',width:.88,height:.88},
  lilyRain:{name:'雨后新荷',width:.88,height:.88},
  starHarbor:{name:'极光夜航',width:.88,height:.88}
};
export const hangings={
  ...wallArt,...paintings,
  print:{name:'林影画',width:.78,height:.86},clock:{name:'黄铜钟',width:.61,height:.61},
  sconce:{name:'月弧壁灯',width:.44,height:.68},shelf:{name:'绿植架',width:.84,height:.67},
  wave:{name:'浪纹浮雕',width:.91,height:.47}
};
export const wallItem=o=>!!o&&Object.hasOwn(hangings,o.type);
// Project onto the inward side of the closest wall run. Recesses and islands use the same data.
export function attach(o,x,z,mask,edges=plot(mask).edges){
  let best=Infinity,pose=null;
  for(const edge of edges){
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
export const bedGrid=t=>({cols:['wide','vista','ocean','abyss'].includes(t.type)?8:4,rows:4});
// Coarse zones remain readable in legacy saves. Only a brushed tank needs a
// dense, centimetre-based height field. Samples include the glass perimeter.
export const sandGrid=t=>['wide','vista','ocean'].includes(t.type)?{cols:65,rows:25}:{cols:41,rows:41};
export const sandLimit=size=>Math.floor(size.height*80);
export const bedValues=t=>t.sculpt??t.levels??Array(bedGrid(t).cols*4).fill(7.5);
export function validBed(t,values,dense,size){
  const {cols,rows}=dense?sandGrid(t):bedGrid(t);
  return Array.isArray(values)&&values.length===cols*rows&&values.every(v=>Number.isFinite(v)&&v>=2&&v<=sandLimit(size));
}
export function sandHeight(t,x,z){
  if(!t.sculpt&&!t.levels)return .075;
  const dense=!!t.sculpt,values=t.sculpt??t.levels;
  const {cols,rows}=dense?sandGrid(t):bedGrid(t);
  const coord=(q,n)=>Math.max(0,Math.min(n-1,dense?(q+.5)*(n-1):(q+.5)*n-.5));
  const u=coord(x,cols),v=coord(z,rows);
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const row=k=>values[k*cols+i]*(1-a)+values[k*cols+Math.min(cols-1,i+1)]*a;
  return (row(j)*(1-b)+row(Math.min(j+1,rows-1))*b)/100;
}
export function resizeBed(t,previous){
  const {cols,rows}=bedGrid(t);
  return Array.from({length:cols*rows},(_,i)=>Math.round(sandHeight(previous,(i%cols+.5)/cols-.5,(Math.floor(i/cols)+.5)/rows-.5)*100));
}
export function sampleSand(t,previous=t){
  const {cols,rows}=sandGrid(t);
  return Array.from({length:cols*rows},(_,i)=>Math.round(1000*sandHeight(previous,(i%cols)/(cols-1)-.5,Math.floor(i/cols)/(rows-1)-.5))/10);
}
export function setZone(t,size,index,cm){
  cm=Math.max(2,Math.min(sandLimit(size),cm));
  if(index===-1){
    delete t.sculpt;
    t.levels=Array(bedGrid(t).cols*4).fill(cm);
  }else if(!t.sculpt){
    t.levels=bedValues(t).map((v,i)=>i===index?cm:v);
  }else{
    const {cols,rows}=bedGrid(t),{cols:w,rows:h}=sandGrid(t);
    t.sculpt=t.sculpt.map((v,i)=>{
      const dx=Math.abs(i%w/(w-1)*cols-index%cols-.5);
      const dz=Math.abs(Math.floor(i/w)/(h-1)*rows-Math.floor(index/cols)-.5);
      const d=Math.min(1,Math.max(dx,dz));
      return Math.round(10*(cm+(v-cm)*d*d*(3-2*d)))/10;
    });
  }
}
// The tool radius is in world metres, even in long, narrow tanks.
export function brushSand(t,size,tool,x,z,radius,amount){
  const {width:w,depth:d,circle}=size;
  if(circle?Math.hypot(x,z)>w/2:Math.abs(x)>w/2||Math.abs(z)>d/2)return false;
  const {cols,rows}=sandGrid(t),dx=w/(cols-1),dz=d/(rows-1);
  const old=t.sculpt??sampleSand(t),next=old.slice(),max=sandLimit(size);
  const clamp=v=>Math.max(2,Math.min(max,v));
  let changed=false;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const q=Math.hypot(i*dx-w/2-x,j*dz-d/2-z)/radius;
    if(q>=1)continue;
    const k=j*cols+i,v=old[k],weight=(1-q)**2*(1+2*q);
    const avg=((old[k-cols]??v)+(old[k+cols]??v)+(i?old[k-1]:v)+(i+1<cols?old[k+1]:v))/4;
    const delta=tool==='smooth'?(avg-v)*Math.min(1,amount*1.5):(tool==='raise'?amount:-amount);
    next[k]=clamp(v+weight*delta);
    changed||=Math.abs(next[k]-v)>.001;
  }
  if(!changed)return false;
  // Let steep material spill into adjacent samples rather than form vertical spikes.
  function settle(a,b,step){
    if(next[a]===old[a]&&next[b]===old[b])return;
    const diff=next[a]-next[b],excess=Math.abs(diff)-step*80;
    if(excess<=0)return;
    const shift=Math.sign(diff)*excess*.32;
    next[a]-=shift;next[b]+=shift;
  }
  for(let pass=0;pass<3;pass++)for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=j*cols+i;
    if(i+1<cols)settle(k,k+1,dx);
    if(j+1<rows)settle(k,k+cols,dz);
  }
  t.sculpt=next.map(v=>Math.round(10*clamp(v))/10);
  delete t.levels;
  return true;
}
