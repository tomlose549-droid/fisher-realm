export {INDIAN_ISLAND as MAP,height,classicHeight,X,Z,sample,classicSample} from '../../maps/indian-island.js';
export const PROFILES={
 low:{detail:0,reflection:[416,234]},
 medium:{detail:1,reflection:[640,360],reflectionInterval:.16,refractionScale:.6,shadow:1024},
 high:{detail:2,reflection:[960,540],reflectionInterval:.12,refractionScale:.8,shadow:2048}
};
export function rng(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
