import {AMAZON_CONFLUENCE,riverBank,riverCenter,amazonWaterMaxZ,isAmazonWater} from '../../maps/amazon-confluence.js';
export const MAP=AMAZON_CONFLUENCE;
export {riverBank,riverCenter,amazonWaterMaxZ,isAmazonWater};
export const CHAIRS=[];
export const PROFILES={low:{legacy:true,dpr:1.4},medium:{dpr:1,reflection:[640,360],reflectionInterval:.16,refractionScale:.55,shadow:1024,near:22,mid:65,grass:420},high:{dpr:1.1,reflection:[896,504],reflectionInterval:.12,refractionScale:.65,shadow:1280,near:22,mid:80,grass:720}};
export function rng(seed=17329){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967295;};}
export function elevation(x,z){const side=x<riverCenter(z)?-1:1,d=Math.max((x-riverBank(z,side,MAP.water))*side,MAP.water.minZ-z,z-amazonWaterMaxZ(MAP.water));return d===0?0:d<0?-Math.min(5,Math.pow(-d*.24,1.2)):Math.min(2,d*.18)+Math.sin(x*.28+z*.17)*.09*Math.min(1,d);}
export const inPlatform=(x,z,pad=0)=>{const p=MAP.water.platform;return x>p.minX-pad&&x<p.maxX+pad&&z>p.minZ-pad&&z<p.maxZ+pad;};
