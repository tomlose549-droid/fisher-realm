import {assetUrl} from '../release-assets.js';
import {createRenderSettings} from '../render-settings.js';
import {assets} from './asset-queue.js';
import {pruneAssets} from './asset-store.js';
import {FILES,PLANS} from './asset-catalog.js';

export const decoder=['js','wasm'].map(ext=>'vendor/addons/libs/basis/basis_transcoder.'+ext);
const files=Object.keys(FILES);
const scenes={
  'summer-pond':['pond-scene.js','rendering/scene.js'],
  'amazon-confluence':['amazon-scene.js','rendering/amazon/scene.js'],
  'amazon-flooded-forest':['amazon-scene.js','rendering/amazon/forest.js'],
  'sac-actun':['cenote-scene.js','rendering/cenote/scene.js'],
  'indian-island':['rendering/island/classic.js','rendering/island/scene.js'],
  'bynoe-harbour':['rendering/bynoe/classic.js','rendering/bynoe/scene.js']
};
export function assetPlan(id,tier){
  const indices=PLANS[id]?.[tier];
  return indices?[...decoder,...indices.map(i=>files[i])]:[];
}
const hinted=new Set();
function hint(path){
  if(hinted.has(path))return;
  hinted.add(path);
  const link=document.createElement('link');
  link.rel='modulepreload';link.fetchPriority='low';link.href=assetUrl(path);
  link.onerror=()=>{hinted.delete(path);link.remove();};
  document.head.append(link);
}
let preview=null;
function warm(paths,priority){
  const job=new AbortController();
  for(const path of paths)assets.get(path,job.signal,priority).catch(()=>{});
  const previous=preview;
  preview=job;
  // Subscribe before releasing shared transfers when destinations change.
  previous?.abort();
}
export function stopPreview(){preview?.abort();preview=null;}
export function preloadMap(id,mode='preview',tier=createRenderSettings().value.quality){
  if(!id){stopPreview();return;}
  if(mode!=='enter'&&navigator.connection?.saveData)return;
  const plan=assetPlan(id,tier);
  hint(scenes[id][plan.length?1:0]);
  if(mode==='hover'){
    warm(plan.slice(0,3),0);
  }else{
    warm(plan,mode==='enter'?1:0);
  }
}
export function warmRenderer(){
  void pruneAssets();
  if(navigator.connection?.saveData||document.hidden)return;
  hint('vendor/three.core.js');
  hint('vendor/three.module.js');
  if(!preview&&createRenderSettings().value.quality!=='low')warm(decoder,0);
}
