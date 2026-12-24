import {createReflectionSchedule} from './render-settings.js';
import * as THREE from './vendor/three.module.js';
import {getMapDefinition,getMapContext,DEFAULT_MAP_ID} from './map-registry.js';
import {withDeadline,nextPaint,cancelable} from './rendering/preparation.js';
import {chooseWeather,weatherUnit,WEATHER} from './weather-rules.js';
import {createMapWeather,loadWeatherSky} from './rendering/weather.js';
import {createRainAudio} from './weather-audio.js';

// One map instance at a time. This factory does not create UI, saves or a render loop.
export async function createMapRuntime({scene,camera,renderer,id=DEFAULT_MAP_ID,sharedResources=new Set(),quality='high',onProgress=()=>{},signal,hooks={},weatherRandom=weatherUnit}){
 const definition=getMapDefinition(id),hasRealistic=typeof definition.loadRealistic==='function',reflections=createReflectionSchedule((definition.config.quality.fine.reflectionEvery??3)/25);
 let view=null,tier=null,controller=null,generation=0,disposed=false,busy=false;
 const context=getMapContext(id,()=>tier??normalize(quality));
 let weather=definition.empty?null:chooseWeather(weatherRandom),weatherSeed=Math.floor(weatherUnit()*4294967296),audio=weather?.id==='rain'?createRainAudio({cave:id==='sac-actun'}):null,paused=true,elapsed=0,weatherJob=null;
 async function decorate(candidate,next,previousChildren,signal){
  const roots=scene.children.filter(o=>!previousChildren.has(o));let layer=null,skyImage=null,style=weather,seed=weatherSeed,activeTier=next,closed=false;
  // Rain hits are placed during preparation, before the new tier becomes active.
  const weatherContext=definition.config.classicWater?getMapContext(id,()=>activeTier):context;
  const apply=value=>{candidate.setLight?.(style.id);layer=createMapWeather({scene,renderer,context:weatherContext,roots,weather:style,seed,quality:value,skyImage});};
  try{skyImage=await loadWeatherSky(weather,signal);if(signal.aborted)throw signal.reason;apply(next);}catch(error){skyImage?.close();candidate.dispose();throw error;}
  const update=candidate.update.bind(candidate),dispose=candidate.dispose.bind(candidate),diagnostics=candidate.getDiagnostics.bind(candidate),set=candidate.setQuality?.bind(candidate);
  const pass=fn=>(...args)=>{layer.hideReflection?.();try{return fn.apply(candidate,args);}finally{layer.restoreReflection?.();}};
  return {...candidate,update(t,gear){update(t,gear);layer.update(t);},setQuality(value){layer.dispose();set?.(value!=='low');activeTier=value;apply(value);},
   async replaceWeather(nextStyle,nextSeed,signal,validate){
    const image=await loadWeatherSky(nextStyle,signal);if(closed||signal.aborted){image?.close();throw signal.reason??new DOMException('Cancelled','AbortError');}
    const previous={style,seed,skyImage};layer.dispose();style=nextStyle;seed=nextSeed;skyImage=image;
    try{apply(activeTier);await validate();if(closed||signal.aborted)throw signal.reason??new DOMException('Cancelled','AbortError');}
    catch(error){if(!closed){layer?.dispose();style=previous.style;seed=previous.seed;skyImage=previous.skyImage;apply(activeTier);}else previous.skyImage?.close();image?.close();throw error;}
    previous.skyImage?.close();
   },
   ...(candidate.renderPrepasses?{renderPrepasses:pass(candidate.renderPrepasses)}:{renderReflection:pass(candidate.renderReflection)}),
   getDiagnostics:()=>({...diagnostics(),weather:layer.diagnostics()}),dispose(){if(closed)return;closed=true;layer?.dispose();skyImage?.close();skyImage=null;dispose();}};
 }
 const normalize=value=>typeof value==='boolean'?(value?'high':'low'):['low','medium','high'].includes(value)?value:'high';
 const measure=(name,fn)=>fn();
 function resize(candidate=view){const size=renderer.getDrawingBufferSize?.(new THREE.Vector2());if(size)candidate?.resize?.(size.x,size.y);}
 function draw(candidate){if(candidate?.renderMain)candidate.renderMain();else renderer.render(scene,camera);}
 function prepasses(candidate,options){if(candidate.renderPrepasses){try{options.before?.();candidate.renderPrepasses(options.time??0,options.metrics??{measure},[]);}finally{options.after?.();}}else candidate.renderReflection({...options,fine:true,force:true});}
 async function setQuality(value){
  if(weatherJob)throw Error('天气正在切换，请稍候');
  if(disposed)throw Error('地图已释放');const next=normalize(value);
  if(view&&next===tier)return;
  if(!hasRealistic&&view&&(!definition.loadLow||(tier==='low')===(next==='low'))){view.setQuality(next);tier=next;return;}
  const token=++generation;view?.dispose();view=null;controller?.abort();controller=new AbortController();const job=controller;busy=true;
  const abort=()=>job.abort(signal.reason);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  let candidate=null;const release=()=>candidate?.dispose();job.signal.addEventListener('abort',release,{once:true});
  try{
   const work=(async()=>{
    onProgress('scene',0,0);
    // Present the pond and accept input before synchronous scene construction.
    await nextPaint();
    const previousChildren=new Set(scene.children);
    if(job.signal.aborted)throw job.signal.reason??new DOMException('Cancelled','AbortError');
    if(hasRealistic&&next!=='low'){
     const module=await definition.loadRealistic();if(job.signal.aborted)throw job.signal.reason??new DOMException('Cancelled','AbortError');
     candidate=await module.createRealistic({parentScene:scene,renderer,camera,quality:next,progress:onProgress,signal:job.signal});
    }else{const {createMap}=await (next==='low'&&definition.loadLow?definition.loadLow:definition.load)();if(job.signal.aborted)throw job.signal.reason??new DOMException('Cancelled','AbortError');candidate=createMap(scene,camera,renderer,definition.config,{sharedResources});candidate.setQuality((hasRealistic&&!definition.loadLow)||next!=='low');}
    if(job.signal.aborted){release();throw job.signal.reason??new DOMException('Cancelled','AbortError');}
    onProgress('weather',0,0);
    if(!definition.empty)candidate=await decorate(candidate,next,previousChildren,job.signal);
    // Retained fishing/rod materials were compiled against the previous environment
    // and shadow filter. Rebuild their programs once when replacing the visual view.
    const materials=new Set();scene.traverse(o=>{for(const m of [].concat(o.material??[]))materials.add(m);});for(const m of materials)m.needsUpdate=true;
    resize(candidate);onProgress('compile',0,0);
    if(renderer.compileAsync)await withDeadline(cancelable(renderer.compileAsync(scene,camera),job.signal),20000,()=>job.abort(Error('材质准备超时')),'材质准备');
    if(job.signal.aborted)throw job.signal.reason;onProgress('frame',0,0);candidate.update(0);prepasses(candidate,{frame:1,time:0,...hooks});renderer.setRenderTarget?.(null);draw(candidate);await nextPaint();return candidate;
   })();
   const ready=await withDeadline(cancelable(work,job.signal),45000,()=>job.abort(Error('场景准备超时')),'场景准备');
   if(token!==generation||disposed||job.signal.aborted){ready.dispose();throw new DOMException('Cancelled','AbortError');}
   view=ready;tier=next;onProgress('ready',0,0);
  }catch(error){release();throw error;}finally{signal?.removeEventListener('abort',abort);job.signal.removeEventListener('abort',release);if(token===generation)busy=false;}
 }
 async function setWeather(id){
  if(definition.empty)throw Error('空白空间不使用天气');
  const next=WEATHER.find(w=>w.id===id);if(!next)throw Error('天气无效');if(disposed||!view)throw Error('请先进入钓点');if(busy||weatherJob)throw Error('画面正在准备，请稍候');if(next.id===weather.id)return;
  const job=new AbortController();weatherJob=job;busy=true;const seed=Math.floor(weatherUnit()*4294967296),current=view;
  try{await withDeadline(cancelable(current.replaceWeather(next,seed,job.signal,async()=>{
    const materials=new Set();scene.traverse(o=>[].concat(o.material??[]).forEach(m=>materials.add(m)));materials.forEach(m=>m.needsUpdate=true);
    if(renderer.compileAsync)await cancelable(renderer.compileAsync(scene,camera),job.signal);
    if(job.signal.aborted||disposed)throw job.signal.reason??new DOMException('Cancelled','AbortError');current.update(elapsed);prepasses(current,{frame:1,time:elapsed,...hooks});renderer.setRenderTarget?.(null);draw(current);
   }),job.signal),30000,()=>job.abort(Error('天气切换超时')),'天气切换');
   weather=next;weatherSeed=seed;audio?.dispose();audio=next.id==='rain'?createRainAudio({cave:context.id==='sac-actun'}):null;audio?.setPaused(paused);
  }finally{weatherJob=null;busy=false;}
 }
 const previousPosition=camera.position.clone(),previousQuaternion=camera.quaternion.clone();
 camera.position.set(...context.spawn.position);camera.rotation.set(context.spawn.pitch,context.spawn.yaw,0);camera.updateMatrixWorld();
 try{await setQuality(quality);}catch(error){disposed=true;controller?.abort();view?.dispose();audio?.dispose();camera.position.copy(previousPosition);camera.quaternion.copy(previousQuaternion);camera.updateMatrixWorld();throw error;}
 return Object.freeze({context,get weather(){return weather;},get preparingLake(){return (context.id==='summer-pond'||context.id.startsWith('amazon-')||context.id==='sac-actun'||context.id==='indian-island'||context.id==='bynoe-harbour')&&tier!=='low'&&busy;},playerPosition:new THREE.Vector3(...context.spawn.position),setQuality,setWeather,setPaused(value){paused=value;audio?.setPaused(value);},
  renderMain:()=>draw(view),update:(t,gear)=>{elapsed=t;view?.update(t,gear);},resize:()=>resize(),setAdaptive:value=>view?.setAdaptive?.(value),
  renderReflection:options=>{if(!view)return;if(view.renderPrepasses)prepasses(view,options);else if(!Number.isFinite(options.time)||reflections.due(options.time,options.force))view.renderReflection({...options,fine:true,force:true});},
  getDiagnostics:()=>{const d=view?.getDiagnostics()??{disposed,chairs:[],treeCount:0};return {...d,waterLevel:context.waterLevel,renderBusy:busy,presentation:{...d.presentation,quality:tier??normalize(quality),backend:d.backend??'classic'}};},
  dispose(){if(disposed)return;disposed=true;generation++;weatherJob?.abort();view?.dispose();view=null;controller?.abort();audio?.dispose();}
 });
}
