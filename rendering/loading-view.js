import {openPond,finishPond,removePond} from './waiting-pond.js';
import {assetUrl} from '../release-assets.js';
import {WORLD_LOCATIONS} from '../world-map-data.js';
import {assetPlan,preloadMap,stopPreview} from './map-loading.js';
import {assets} from './asset-queue.js';
import {FILES} from './asset-catalog.js';

const names={
  'summer-pond':'Lake Okeechobee',
  'amazon-confluence':'Meeting of the Waters',
  'amazon-flooded-forest':'Amazon Flooded Forest',
  'sac-actun':'Sistema Sac Actun',
  'indian-island':'Indian Island',
  'bynoe-harbour':'Bynoe Harbour'
};
const root=document.querySelector('#render-loading');
const fallback=root.querySelector('#render-fallback');
root.innerHTML=`<div class="arrival">
  <div class="arrival-kicker"><span>FISHER REALM</span><span id="arrival-tier"></span></div>
  <h2 id="arrival-name"></h2><div id="arrival-en" lang="en"></div>
  <div class="arrival-row"><span id="render-progress" role="status"></span><strong id="arrival-percent"></strong></div>
  <progress id="arrival-meter" max="100" aria-label="场景准备进度"></progress>
  <div class="arrival-row arrival-detail"><span id="arrival-bytes"></span><span id="arrival-reuse"></span></div>
  <div class="arrival-actions"><button id="arrival-back" type="button">返回世界地图</button></div>
</div>`;
root.removeAttribute('role');
root.setAttribute('aria-labelledby','arrival-name');
const field=name=>root.querySelector('#arrival-'+name);
field('back').before(fallback);
fallback.textContent='切换低画质';
const mb=n=>(n/1048576).toFixed(2)+' MB';
const labels=['正在读取地图素材','正在构建场景','正在准备天气与光照','正在编译材质','正在绘制首帧','钓点已就绪'];
let timer,refresh;
export function showLoading(id,tier,back,boot=false){
  clearInterval(timer);
  const location=WORLD_LOCATIONS.find(place=>place.id===id);
  root.style.setProperty('--arrival-image','url("'+assetUrl(location.preview)+'")');
  field('name').textContent=location.name;
  field('en').textContent=names[id];
  field('tier').textContent=({low:'低',medium:'中',high:'高'})[tier]+'画质';
  field('back').hidden=!back;
  field('back').onclick=back??null;
  fallback.hidden=boot||tier==='low';
  const paths=assetPlan(id,tier);
  const resident=new Set(paths.filter(path=>assets.inspect(path).ready));
  const total=paths.reduce((n,path)=>n+FILES[path][0],0);
  const decodes=paths.filter(path=>/\.(?:hdr|glb|gltf)$/.test(path)||path.endsWith('.ktx2')&&!path.includes('/models/')).length;
  let stage=0,decoded=0,start=performance.now(),initial=assets.transferred,rate=0;
  if(!boot)preloadMap(id,'enter',tier);
  refresh=(kind,done)=>{
    if(kind==='scene')stage=1;
    else if(kind==='weather')stage=2;
    else if(kind==='compile')stage=3;
    else if(kind==='frame')stage=4;
    else if(kind==='ready')stage=5;
    else if(done)decoded=Math.max(decoded,done);
    let count=0,bytes=0,hits=0;
    for(const path of paths){
      const item=assets.inspect(path);
      bytes+=Math.min(item.size,FILES[path][0]);
      if(item.ready){count++;if(item.hit||resident.has(path))hits++;}
    }
    const now=performance.now();
    if(now-start>=450){
      rate=(assets.transferred-initial)*1000/(now-start);
      initial=assets.transferred;start=now;
    }
    // Count completed file, decode and renderer tasks. Only a presented frame
    // may finish the final task, even when every file was already cached.
    const tasks=paths.length+decodes+5;
    const percent=stage===5?100:Math.floor(100*(count+Math.min(decoded,decodes)+stage)/tasks);
    root.querySelector('#render-progress').textContent=boot?'正在启动渲染引擎':labels[stage<2&&count<paths.length?0:Math.max(stage,1)];
    field('percent').textContent=percent+'%';
    field('meter').value=percent;
    field('bytes').textContent=total?mb(bytes)+' / '+mb(total)+(count<paths.length?'  ·  '+mb(rate)+'/s':''):'基础场景';
    field('reuse').textContent=total?'已复用 '+hits+' / '+paths.length+' 项':'';
  };
  refresh();
  root.hidden=false;
  openPond(root);
  timer=setInterval(refresh,125);
}
export function renderProgress(kind,done){refresh?.(kind,done);}
// Finish outside the renderer deadline, while gameplay and the fee transaction are still paused.
export function finishLoading(){
  clearInterval(timer);
  return finishPond(root);
}
export function closeLoading(boot=false){
  removePond(root);
  if(!boot)stopPreview();
  clearInterval(timer);
  refresh=null;
  root.hidden=true;
  field('back').onclick=null;
}
