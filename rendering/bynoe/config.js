import {BYNOE_HARBOUR as MAP,riverCenter,riverBank} from '../../maps/bynoe-harbour.js';
export {MAP,riverCenter,riverBank};
export const PROFILES={
 low:{legacy:true},
 medium:{reflection:[512,288],reflectionInterval:.34,refractionScale:.42,shadow:768,near:5.5,mid:24,grass:420},
 high:{reflection:[704,396],reflectionInterval:.235,refractionScale:.6,shadow:896,near:8.5,mid:42,grass:900}
};
export function rng(seed=937){return()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)}
export const nearStation=(x,z)=>Math.hypot(x-9.35,z-25)<1.7;
export function elevation(x,z){
 const s=x<riverCenter(z)?-1:1,d=(x-riverBank(z,s))*s;
 const rough=.084*Math.sin(2.3*x+.44*z)*Math.sin(z*1.41)+.026*Math.cos(x*7-z*4)+.014*Math.cos(x*12+z*13);
 if(d===0)return 0;
 return d<0?-Math.min(4,-d*(.24-.072*d)):Math.min(2.8,.36*Math.sqrt(d)+.08*d)+Math.min(1,d*2)*rough;
}
