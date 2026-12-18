import {SAC_ACTUN,cenoteShorePoint,isSacActunWater} from '../../maps/sac-actun.js';
export const MAP=SAC_ACTUN;
export {cenoteShorePoint,isSacActunWater};
export const PROFILES={medium:{dpr:1,reflection:[640,360],reflectionInterval:.16,refractionScale:.6,shadow:1024,detail:0},high:{dpr:1.05,reflection:[960,540],reflectionInterval:.12,refractionScale:.8,shadow:2048,detail:1}};
export const BANYAN=Object.freeze({height:42,spread:1.18,leafLayers:5,aerialRoots:12});
export const SKYLIGHT=Object.freeze({radii:Object.freeze([14,17]),shaftHeight:6,flare:.48});
export function rng(seed=81239){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const hash=(x,z)=>{let a=Math.imul(x+317,374761393)^Math.imul(z+719,668265263);a=Math.imul(a^(a>>>13),1274126177);return ((a^(a>>>16))>>>0)/4294967295;};
export function noise(x,z){const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz,s=u*u*(3-2*u),t=v*v*(3-2*v),a=hash(ix,iz)*(1-s)+hash(ix+1,iz)*s,b=hash(ix,iz+1)*(1-s)+hash(ix+1,iz+1)*s;return (a*(1-t)+b*t)*2-1;}
export function relief(x,z){return noise(x*.12,z*.12)*.9+noise(x*.37+18,z*.37)*.32+noise(x*1.2,z*1.2+9)*.11;}
export function ceilingHeight(x,z){
 // Lift the lip facing the fishing station while keeping the shaft footprint.
 const dx=(x+6)/16,dz=(z+8)/12;
 return 13.5+relief(x,z)*1.5+Math.sin(x*.035-z*.05)*1.8+6.45*Math.exp(-dx*dx-dz*dz);
}
export function aperture(a,scale=1){const r=1+.08*Math.sin(a*3)+.045*Math.sin(a*7+.3);return [6+Math.cos(a)*SKYLIGHT.radii[0]*r*scale,-20+Math.sin(a)*SKYLIGHT.radii[1]*r*scale];}
export function isAperture(x,z){const nx=(x-6)/SKYLIGHT.radii[0],nz=(z+20)/SKYLIGHT.radii[1],a=Math.atan2(nz,nx),r=1+.08*Math.sin(a*3)+.045*Math.sin(a*7+.3);return Math.hypot(nx,nz)<r;}
export function wallPoint(a,t){
 const u=Math.cos(a),v=Math.sin(a),fold=noise(17*u,17*v);
 const h=t+.045*Math.sin(Math.PI*t)*noise(9*u+t,9*v-t);
 const relief=.048*noise(u*6+h*2,v*6+h*3)+.027*noise(u*28+h*3,v*28-h*2)
   +.014*noise(u*57+h*9,v*57+h*5)+.017*Math.tanh(3*noise(u*11+h*7,v*11+h*11));
 // The dry pocket backs the fixed station. Keep the exact shore and roof joins.
 const pocket=Math.exp(-18*((u+.61)**2+(v-.79)**2));
 const scale=1-.065*t*t+(.019+relief+.027*fold)*Math.sin(t*Math.PI)
   +pocket*.12*(1-Math.exp(-t*24))*(1-t*t);
 const [x,,z]=cenoteShorePoint(a,scale,MAP.water);
 return [x,(ceilingHeight(x,z)+.4)*h,z];
}
export function bedHeight(x,z){const w=MAP.water,nx=(x-w.center[0])/w.radii[0],nz=(z-w.center[1])/w.radii[1],a=Math.atan2(nz,nx),r=Math.hypot(nx,nz)/(1+.028*Math.sin(a*5+.4)+.015*Math.cos(a*9));return r>=1?Math.min(2,(r-1)*14):-Math.min(7,((1-r)*35*.28)**1.15);}
export function waterSurface(){
 const p=[MAP.water.center[0],MAP.water.level,MAP.water.center[1]],idx=[],steps=192;
 for(const r of [.08,.16,.24,.32,.4,.5,.62,.72,.8,.86,.9,.94,.97,.99,1]){
   const start=p.length/3;
   for(let i=0;i<steps;i++){
     p.push(...cenoteShorePoint(i/steps*2*Math.PI,r));
     const a=start+i,b=start+(i+1)%steps;
     if(start===1)idx.push(0,b,a);
     else idx.push(a-steps,b,a,b,a-steps,b-steps);
   }
 }
 return {p,idx};
}
