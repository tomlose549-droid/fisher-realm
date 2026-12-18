import {MAP,bedHeight,noise,rng} from './config.js';
// Visual shoal only: never injected into isWater or fishing collision rules.
export function habitatBed(x,z){
 const [tx,,tz]=MAP.landmarks.tree,d=Math.hypot((x-tx)/1.12,z-tz);
 const base=bedHeight(x,z),u=Math.max(0,1-d/11);
 if(base>=-.4)return base;
 const root=base+(-base+.12)*u*u*(3-2*u);
 const shelf=Math.max(0,1-Math.hypot((x+19)/7,(z-16)/9));
 const undulation=noise(x*.58,z*.58)*.23+noise(x*1.7,z*1.7)*.09;
 return root+Math.max(0,-1.24-root+undulation)*shelf*shelf*(3-2*shelf);
}
export function habitatLayout(){const random=rng(72945),range=(a,b)=>a+random()*(b-a),[tx,,tz]=MAP.landmarks.tree,roots=[],stones=[],grass=[];
 for(let i=0;i<15;i++){const a=i*2.399,length=range(7,14),x=tx+Math.cos(a)*length,z=tz+Math.sin(a)*length;roots.push({points:[[tx+Math.cos(a)*.42,range(2.4,4.8),tz+Math.sin(a)*.42],[tx+Math.cos(a)*2.4,range(.3,.8),tz+Math.sin(a)*2.4],[tx+Math.cos(a)*length*.65,habitatBed(tx+Math.cos(a)*length*.65,tz+Math.sin(a)*length*.65)+.14,tz+Math.sin(a)*length*.65],[x,habitatBed(x,z)+.12,z]],radii:[range(.28,.44),.26,.16,.02]});}
 for(let i=0;i<56;i++){const near=i<22,a=range(0,6.283),r=range(3,12),x=near?-18.9+Math.cos(a)*r*.53:tx+Math.cos(a)*r,z=near?14.6+Math.sin(a)*r*.59:tz+Math.sin(a)*r,scale=near?range(.28,1.24):range(.5,1.8);stones.push({x,z,y:habitatBed(x,z)-.08,scale,yaw:range(0,6.283),variant:i%6});}
 for(let i=0;i<76;i++){const near=i<38,a=range(0,6.283),r=range(6,14),x=near?-19+Math.cos(a)*r*.34:tx+Math.cos(a)*r,z=near?15+Math.sin(a)*r*.38:tz+Math.sin(a)*r,y=habitatBed(x,z);if(y>-.65||y< -6)continue;grass.push({x,y:y+.015,z,height:Math.min(range(.5,1.15),-y-.28),yaw:range(0,6.283)});}
 return {tree:[tx,0,tz],roots,stones,grass};}
