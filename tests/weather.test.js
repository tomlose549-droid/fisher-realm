import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {WEATHER,chooseWeather,weatherRng,weatherUnit} from '../weather-rules.js';
import {createMapWeather,loadWeatherSky,DUSK_SKY} from '../rendering/weather.js';
import {getMapContext} from '../map-registry.js';
import {isAperture} from '../rendering/cenote/config.js';
import {createRainAudio} from '../weather-audio.js';

test('weather: exact mutually exclusive 60/20/10/10 intervals, independent entropy',()=>{
 assert.equal(WEATHER.reduce((n,w)=>n+w.percent,0),100);
 const totals={day:0,night:0,rain:0,dusk:0};for(let i=0;i<10000;i++)totals[chooseWeather(()=>(i+.5)/10000).id]++;
 assert.deepEqual(totals,{day:6000,night:2000,rain:1000,dusk:1000});
 assert.equal(chooseWeather(()=>.6).id,'night');assert.equal(chooseWeather(()=>.8).id,'rain');assert.equal(chooseWeather(()=>.9).id,'dusk');
 for(const n of [-1,1,NaN,Infinity])assert.throws(()=>chooseWeather(()=>n));
 const old=Math.random;Math.random=()=>{throw Error('gameplay RNG consumed');};try{assert.ok(weatherUnit()>=0);assert.ok(weatherUnit()<1);const a=weatherRng(12),b=weatherRng(12);for(let i=0;i<100;i++)assert.equal(a(),b());}finally{Math.random=old;}
});

test('weather audio: lazy source, modal/visibility suspension and listener cleanup',()=>{
 const events=new Map(),visibility=new Map(),count={created:0,resumed:0,suspended:0,stopped:0,closed:0};
 const audioNode={connect(){return this;},start(){},stop(){count.stopped++;},disconnect(){}};
 class Audio{constructor(){count.created++;this.sampleRate=100;this.currentTime=0;this.destination={};}createBuffer(){return {getChannelData:()=>new Float32Array(300)};}createBufferSource(){return {...audioNode};}createBiquadFilter(){return {...audioNode,frequency:{value:0}};}createGain(){return {...audioNode,gain:{value:0,setTargetAtTime(){}}};}resume(){count.resumed++;return Promise.resolve();}suspend(){count.suspended++;return Promise.resolve();}close(){count.closed++;return Promise.resolve();}}
 const host={AudioContext:Audio,document:{hidden:false,addEventListener:(k,v)=>visibility.set(k,v),removeEventListener:k=>visibility.delete(k)},addEventListener:(k,v)=>events.set(k,v),removeEventListener:k=>events.delete(k)};
 const rain=createRainAudio({host});assert.equal(count.created,0);rain.setPaused(false);assert.equal(count.created,1);rain.setPaused(true);assert.ok(count.suspended>0);rain.setPaused(false);host.document.hidden=true;visibility.get('visibilitychange')();assert.ok(count.suspended>=2);rain.dispose();rain.dispose();assert.equal(count.closed,1);assert.equal(count.stopped,1);assert.equal(events.size,0);assert.equal(visibility.size,0);
});

function canvasStub(){const gradient={addColorStop(){}};return {width:0,height:0,getContext:()=>({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillRect(){},beginPath(){},ellipse(){},fill(){},save(){},translate(){},scale(){},restore(){}})};}
test('weather sky: dusk-only on-demand bitmap, failed image fallback and cancellation',async()=>{
 const oldFetch=globalThis.fetch,oldBitmap=globalThis.createImageBitmap,oldWarn=console.warn;let calls=0;const bitmap={close(){}};
 globalThis.fetch=async url=>{calls++;assert.ok(url.endsWith(DUSK_SKY));return {ok:true,blob:async()=>new Blob()};};globalThis.createImageBitmap=async()=>bitmap;console.warn=()=>{};
 try{assert.equal(await loadWeatherSky(WEATHER[0]),null);assert.equal(await loadWeatherSky(WEATHER[1]),null);assert.equal(calls,0);assert.equal(await loadWeatherSky(WEATHER[3]),bitmap);assert.equal(calls,1);
  globalThis.fetch=async()=>({ok:false,status:404});assert.equal(await loadWeatherSky(WEATHER[3]),null);
  const controller=new AbortController();controller.abort(Error('cancelled sky'));globalThis.fetch=async()=>{throw Error('fetch aborted');};await assert.rejects(loadWeatherSky(WEATHER[3],controller.signal),/cancelled sky/);
 }finally{globalThis.fetch=oldFetch;globalThis.createImageBitmap=oldBitmap;console.warn=oldWarn;}
});
test('weather: reversible classic/PBR layer, no world changes and idempotent resource disposal',()=>{
 const old=globalThis.document;globalThis.document={createElement:canvasStub};
 try{for(const id of ['summer-pond','amazon-confluence','amazon-flooded-forest','sac-actun'])for(const entry of WEATHER){
  const scene=new THREE.Scene(),root=new THREE.Group(),shared=new THREE.Group();scene.add(root,shared);const background=new THREE.Color('#123456'),env=new THREE.Texture(),fog=new THREE.Fog('#abcabc',10,100);scene.background=background;scene.environment=env;scene.fog=fog;
  const sun=new THREE.DirectionalLight('#ffffee',2);sun.position.set(2,8,3);sun.castShadow=true;root.add(sun,sun.target);const sky=new THREE.Mesh();sky.userData.weatherSky=true;root.add(sky);
  const water=new THREE.ShaderMaterial({uniforms:{mirrorMap:{value:null},sunDir:{value:new THREE.Vector3(0,1,0)}},fragmentShader:'void main(){gl_FragColor=vec4(1.);\n#include <tonemapping_fragment>\n}'});root.add(new THREE.Mesh(new THREE.PlaneGeometry(),water));const hook=water.onBeforeCompile,position=sun.position.toArray(),color=sun.color.getHex();
  const leaf=new THREE.MeshStandardMaterial({map:new THREE.Texture(),roughness:.82}),leafHook=leaf.onBeforeCompile,leafMap=leaf.map;root.add(new THREE.Mesh(new THREE.PlaneGeometry(),leaf));
  const context=getMapContext(id),waterSamples=[[-12,0],[0,-20],[35,50]].map(([x,z])=>context.isWater(x,z));
  const renderer={shadowMap:{needsUpdate:false}},layer=createMapWeather({scene,renderer,context,roots:[root],weather:entry,seed:12,quality:'high'});
  assert.equal(layer.diagnostics().id,entry.id);assert.equal(shared.parent,scene);assert.deepEqual([[-12,0],[0,-20],[35,50]].map(([x,z])=>context.isWater(x,z)),waterSamples);
  layer.update(123.4);
  assert.equal(leaf.map,leafMap);assert.equal(leaf.roughness,.82);if(entry.id==='night')assert.notEqual(leaf.onBeforeCompile,leafHook);else assert.equal(leaf.onBeforeCompile,leafHook);
  if(entry.id==='day'){assert.equal(scene.background,background);assert.equal(sun.intensity,2);assert.equal(sky.visible,true);}
  else{assert.equal(sky.visible,false);assert.ok(scene.background.isTexture);const shader={uniforms:{},fragmentShader:water.fragmentShader};water.onBeforeCompile(shader,renderer);assert.match(shader.fragmentShader,/weatherLight/);}
  if(entry.id==='rain'){
   assert.ok(layer.diagnostics().rain>0);assert.equal(layer.diagnostics().extraDrawCalls,id==='sac-actun'?3:2);
   const rain=scene.getObjectByName('weather-rain'),drops=rain.geometry.getAttribute('drop');assert.ok(rain.geometry.instanceCount<=1500);
   layer.hideReflection();assert.equal(rain.visible,false);layer.restoreReflection();assert.equal(rain.visible,true);
   if(id==='sac-actun'){assert.ok(layer.diagnostics().drips>0);for(let i=0;i<rain.geometry.instanceCount;i++)assert.equal(isAperture(6+(drops.getX(i)-6)/.86,-20+(drops.getY(i)+20)/.86),true);}
  }
  const weatherRoot=scene.getObjectByName('weather-effects-'+entry.id);let releases=0;weatherRoot?.traverse(o=>{o.geometry?.addEventListener('dispose',()=>releases++);});layer.dispose();const first=releases;layer.dispose();assert.equal(releases,first);
  assert.equal(scene.background,background);assert.equal(scene.environment,env);assert.equal(scene.fog,fog);assert.equal(sky.visible,true);assert.equal(water.onBeforeCompile,hook);assert.equal(leaf.onBeforeCompile,leafHook);assert.equal(leaf.map,leafMap);assert.equal(sun.intensity,2);assert.equal(sun.color.getHex(),color);assert.deepEqual(sun.position.toArray(),position);assert.deepEqual(scene.children,[root,shared]);
 }}finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
