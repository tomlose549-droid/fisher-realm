import {AMAZON_CONFLUENCE,riverBank,riverCenter,amazonWaterMaxZ,isAmazonWater} from '../../maps/amazon-confluence.js';
export const MAP=AMAZON_CONFLUENCE;
export {riverBank,riverCenter,amazonWaterMaxZ,isAmazonWater};
export const CHAIRS=[];
export const PROFILES={
 low:{legacy:true,dpr:1.4},
 medium:{dpr:1,reflection:[640,360],reflectionInterval:.16,refractionScale:.6,shadow:1024},
 high:{dpr:1.1,reflection:[960,540],reflectionInterval:.12,refractionScale:.8,shadow:2048}
};
export function rng(seed=17329){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967295;};}
// Never derive a new collision boundary from the display mesh.
export function elevation(x,z,map=MAP){
 const w=map.water,side=x<riverCenter(z)?-1:1;
 const d=Math.max((x-riverBank(z,side,w))*side,w.minZ-z,z-amazonWaterMaxZ(w));
 const ripple=Math.sin(x*1.8+z*.63)*Math.sin(z*1.15-x*.46);
 if(d===0)return 0;
 if(d>0){
   const y=Math.min(2.8,d*.19)+Math.min(1,d)*(.08*Math.sin(x*.52+z*.34)+.032*ripple);
   if(map.decorations)return y;
   // The deck has a fixed top at 46 cm. Grade the slope below the boards
   // without moving the waterline or changing the platform collision box.
   const p=w.platform;
   const outside=Math.max(0,p.minX-x,x-p.maxX,p.minZ-z,z-p.maxZ);
   return Math.min(y,.245+.24*Math.max(0,outside-1.8));
 }
 const depth=-d*(map.decorations?.205:.174);
 return -Math.min(5.2,depth*(.95+.11*Math.sin(x*.85+z*.27)+.045*ripple));
}
export function inPlatform(x,z,pad=0,map=MAP){
 const p=map.water.platform;
 return x>p.minX-pad&&x<p.maxX+pad&&z>p.minZ-pad&&z<p.maxZ+pad;
}

// The bed and water sample exactly the same cross-sections. Concentrate
// vertices along the shore and around the fixed fishing station.
export function crossSections(map,land,visit){
 const w=map.water,end=amazonWaterMaxZ(w);
 const dry=land?[.24,.52,1,1.6,2.4,3.6,5,7,8,9,10,11,12,14,21,34,55,85]:[];
 const rows=[];
 for(let z=w.minZ;z<end;z+=z>=10&&z<45?.5:z>=-65&&z<100?1:3)rows.push(z);
 rows.push(end);
 if(land)rows.push(end+.5,end+3,end+16,end+75);
 for(const [i,z] of rows.entries()){
   const left=riverBank(z,-1,w),right=riverBank(z,1,w),half=(right-left)/2;
   const widths=[...dry.map(d=>-d).reverse(),0,.18,.5,1,1.7,2.6,4,6,8,10,12,12+(half-12)*.5];
   const xs=[...widths.map(d=>left+d),left+half,...widths.reverse().map(d=>right-d)];
   for(const [j,x] of xs.entries())visit(x,elevation(x,z,map),z,i,j,xs.length);
 }
}
