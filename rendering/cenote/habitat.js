import {MAP,bedHeight,rng} from './config.js';
// Visual shoal only: never injected into isWater or fishing collision rules.
export function habitatBed(x,z){const [tx,,tz]=MAP.landmarks.tree,d=Math.hypot((x-tx)/1.12,z-tz),base=bedHeight(x,z),u=Math.max(0,1-d/11);return base+(base<0?(-base+.12)*u*u*(3-2*u):0);}
export function habitatLayout(){const random=rng(72945),range=(a,b)=>a+random()*(b-a),[tx,,tz]=MAP.landmarks.tree,roots=[],stones=[],grass=[];
 for(let i=0;i<15;i++){const a=i*2.399,length=range(5,11),x=tx+Math.cos(a)*length,z=tz+Math.sin(a)*length;roots.push({points:[[tx+Math.cos(a)*.28,range(1.5,3.4),tz+Math.sin(a)*.28],[tx+Math.cos(a)*1.8,range(.25,.65),tz+Math.sin(a)*1.8],[tx+Math.cos(a)*length*.65,habitatBed(tx+Math.cos(a)*length*.65,tz+Math.sin(a)*length*.65)+.14,tz+Math.sin(a)*length*.65],[x,habitatBed(x,z)+.12,z]],radii:[range(.18,.31),.19,.12,.018]});}
 for(let i=0;i<56;i++){const near=i<22,a=range(0,6.283),r=range(3,12),x=near?-19+Math.cos(a)*r*.65:tx+Math.cos(a)*r,z=near?11+Math.sin(a)*r*.7:tz+Math.sin(a)*r,scale=range(.5,1.8);stones.push({x,z,y:habitatBed(x,z)-.08,scale,yaw:range(0,6.283),variant:i%6});}
 for(let i=0;i<76;i++){const near=i<38,a=range(0,6.283),r=range(6,14),x=near?-21+Math.cos(a)*r*.5:tx+Math.cos(a)*r,z=near?13+Math.sin(a)*r*.55:tz+Math.sin(a)*r,y=habitatBed(x,z);if(y>-.65||y< -6)continue;grass.push({x,y:y+.015,z,height:Math.min(range(.5,1.15),-y-.28),yaw:range(0,6.283)});}
 return {tree:[tx,0,tz],roots,stones,grass};}
