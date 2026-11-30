import {SAC_ACTUN,cenoteShorePoint,isSacActunWater} from '../../maps/sac-actun.js';
export const MAP=SAC_ACTUN;
export {cenoteShorePoint,isSacActunWater};
export const PROFILES={medium:{dpr:1,reflection:[640,360],reflectionInterval:.20,refractionScale:.5,shadow:768,detail:0},high:{dpr:1.05,reflection:[896,504],reflectionInterval:.16,refractionScale:.65,shadow:1024,detail:1}};
export const SWAMP_TREE=Object.freeze({height:34,spread:1.18,leafLayers:5,aerialRoots:12});
export const SKYLIGHT=Object.freeze({radii:Object.freeze([14,17]),shaftHeight:6,flare:.48});
export const ENV={sun:[18,55,-8],absorption:[.32,.085,.063],scatter:[.006,.038,.052]};
export function rng(seed=81239){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const hash=(x,z)=>{let a=Math.imul(x+317,374761393)^Math.imul(z+719,668265263);a=Math.imul(a^(a>>>13),1274126177);return ((a^(a>>>16))>>>0)/4294967295;};
export function noise(x,z){const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz,s=u*u*(3-2*u),t=v*v*(3-2*v),a=hash(ix,iz)*(1-s)+hash(ix+1,iz)*s,b=hash(ix,iz+1)*(1-s)+hash(ix+1,iz+1)*s;return (a*(1-t)+b*t)*2-1;}
export function relief(x,z){return noise(x*.12,z*.12)*.9+noise(x*.37+18,z*.37)*.32+noise(x*1.2,z*1.2+9)*.11;}
export function ceilingHeight(x,z){return 13.5+relief(x,z)*1.5+Math.sin(x*.035-z*.05)*1.8;}
export function aperture(a,scale=1){const r=1+.08*Math.sin(a*3)+.045*Math.sin(a*7+.3);return [6+Math.cos(a)*SKYLIGHT.radii[0]*r*scale,-20+Math.sin(a)*SKYLIGHT.radii[1]*r*scale];}
export function isAperture(x,z){const nx=(x-6)/SKYLIGHT.radii[0],nz=(z+20)/SKYLIGHT.radii[1],a=Math.atan2(nz,nx),r=1+.08*Math.sin(a*3)+.045*Math.sin(a*7+.3);return Math.hypot(nx,nz)<r;}
export function wallPoint(a,t){const scale=1+.045*Math.sin(t*Math.PI)-.065*t*t+(noise(Math.cos(a)*5+t*4,Math.sin(a)*5+t*4)*.035+noise(Math.cos(a)*19+t*11,Math.sin(a)*19+t*11)*.018+noise(Math.cos(a)*47+t*31,Math.sin(a)*47+t*31)*.006)*Math.sin(t*Math.PI),[x,,z]=cenoteShorePoint(a,scale,MAP.water);return [x,(ceilingHeight(x,z)+.4)*t,z];}
export function bedHeight(x,z){const w=MAP.water,nx=(x-w.center[0])/w.radii[0],nz=(z-w.center[1])/w.radii[1],a=Math.atan2(nz,nx),r=Math.hypot(nx,nz)/(1+.028*Math.sin(a*5+.4)+.015*Math.cos(a*9));return r>=1?Math.min(2,(r-1)*14):-Math.min(7,((1-r)*35*.28)**1.15);}
export function waterSurface(){const p=[MAP.water.center[0],0,MAP.water.center[1]],idx=[];for(let i=0;i<=192;i++){p.push(...cenoteShorePoint(i/192*Math.PI*2));if(i)idx.push(0,i+1,i);}return {p,idx};}
