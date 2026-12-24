import {BYNOE_HARBOUR as MAP,riverCenter,riverBank} from '../../maps/bynoe-harbour.js';
export {MAP,riverCenter,riverBank};
export const PROFILES={
 low:{legacy:true},
 medium:{reflection:[640,360],reflectionInterval:.16,refractionScale:.6,shadow:1024,near:10,mid:55,grass:420,high:false},
 high:{reflection:[960,540],reflectionInterval:.12,refractionScale:.8,shadow:2048,near:15,mid:55,grass:900,high:true}
};
export function rng(seed=937){return()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)}
export const nearStation=(x,z)=>Math.hypot(x-9.35,z-25)<1.7;
export const classic=MAP.classicWater;
export const classicElevation=(x,z)=>elevation(x,z,classic);
export function elevation(x,z,{riverCenter,riverBank}=MAP.water){
 const s=x<riverCenter(z)?-1:1,d=(x-riverBank(z,s))*s;
 const rough=.084*Math.sin(2.3*x+.44*z)*Math.sin(z*1.41)+.026*Math.cos(x*7-z*4)+.014*Math.cos(x*12+z*13);
 if(d===0)return 0;
 return d<0?-Math.min(4,-d*(.24-.072*d)):Math.min(2.8,.36*Math.sqrt(d)+.08*d)+Math.min(1,d*2)*rough;
}
