const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/weather');fs.mkdirSync(out,{recursive:true});
const mime={'.jpg':'image/jpeg','.js':'text/javascript','.json':'application/json','.wasm':'application/wasm','.html':'text/html','.webp':'image/webp','.png':'image/png','.css':'text/css'};
const html=`<html><body style="margin:0"><canvas id="scene"></canvas><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><script type="module">
import * as T from '/vendor/three.module.js';import {createMapRuntime} from '/map-runtime.js';
const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,16/9,.06,420),renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true});renderer.setSize(1280,720);renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;camera.rotation.order='YXZ';scene.add(camera);const originalCompile=renderer.compileAsync.bind(renderer);renderer.compileAsync=(...a)=>{if(window.weatherCompileFail)throw Error('weather compile probe');return originalCompile(...a);};let map=null,t=0,frame=0,paused=false,last=0;const intervals=[];
function render(now){requestAnimationFrame(render);if(!map||paused||now-last<38)return;intervals.push(now-last);if(intervals.length>200)intervals.shift();last=now;t+=.04;map.update(t);map.renderReflection({frame:++frame,time:t,metrics:{measure:(_,f)=>f()}});renderer.setRenderTarget(null);map.renderMain();}requestAnimationFrame(render);
window.weatherHarness={async enter(id,n,tier='low'){map?.dispose();map=null;renderer.renderLists.dispose();const before=new Set(scene.children);map=await createMapRuntime({scene,camera,renderer,id,quality:tier,weatherRandom:()=>n});map.renderMain();return this.state();},async quality(q){paused=true;try{await map.setQuality(q);return this.state();}finally{paused=false;intervals.length=0;last=performance.now();}},async command(id){paused=true;try{await map.setWeather(id);return this.state();}finally{paused=false;}},state(){return {map:map?.getDiagnostics(),gpu:{...renderer.info.memory},calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,intervals:intervals.slice(),roots:scene.children.length};},leave(){map?.dispose();map=null;renderer.renderLists.dispose();renderer.render(scene,camera);return this.state();}};
</script></body></html>`;
const server=http.createServer((q,r)=>{if(q.url==='/favicon.ico')return r.writeHead(204).end();if(q.url==='/weather-harness')return r.writeHead(200,{'Content-Type':'text/html'}).end(html);try{const name=decodeURIComponent(new URL(q.url,'http://local').pathname.slice(1)),f=path.resolve(root,name);if(path.relative(root,f).startsWith('..'))return r.writeHead(403).end();const bytes=fs.readFileSync(f);r.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}).end(bytes);}catch{r.writeHead(404).end();}});
(async()=>{let browser;const rows=[],errors=[];try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});const p=await browser.newPage({viewport:{width:1280,height:720}});
 await p.route('**/rendering/scene.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'rendering/scene.js'),'utf8').replace('try{const manifest=await assets.manifest',"try{if(globalThis.weatherTestFail)throw Error('weather recovery probe');const manifest=await assets.manifest")}));p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon.ico'))errors.push(m.text());});await p.goto('http://127.0.0.1:'+server.address().port+'/weather-harness');await p.waitForFunction(()=>window.weatherHarness);
 let baseline=null;const trees={};
 for(const id of ['summer-pond','amazon-confluence','amazon-flooded-forest','sac-actun'])for(const [weather,n]of [['day',.2],['night',.7],['rain',.85],['dusk',.95],...(id==='sac-actun'?[['dusk',.95]]:[])]){
  if(process.env.WEATHER_MAPS&&!process.env.WEATHER_MAPS.split(',').includes(id))continue;if(process.env.WEATHER_FOCUS&&weather!==process.env.WEATHER_FOCUS)continue;let state=await p.evaluate(([id,n,q])=>weatherHarness.enter(id,n,q),[id,n,process.env.WEATHER_FOCUS&&!process.env.WEATHER_TIERS?'high':'low']);assert.equal(state.map.weather.id,weather);if(weather==='day')trees[id+':low']=state.map.treeCount;else if(trees[id+':low']!==undefined)assert.equal(state.map.treeCount,trees[id+':low']);
  for(const tier of (process.env.WEATHER_FOCUS&&!process.env.WEATHER_TIERS?[]:['medium','high'])){state=await p.evaluate(q=>weatherHarness.quality(q),tier);assert.equal(state.map.weather.id,weather);assert.equal(state.map.presentation.quality,tier);if(weather==='day')trees[id+':'+tier]=state.map.treeCount;else if(trees[id+':'+tier]!==undefined)assert.equal(state.map.treeCount,trees[id+':'+tier]);}
  await p.waitForTimeout(900);state=await p.evaluate(()=>weatherHarness.state());if(weather==='dusk')assert.equal(state.map.weather.skySource,'map-assets/weather/dusk-sky-v2.jpg');if(weather==='night')assert.equal(state.map.weather.albedoFill,true);await p.screenshot({path:path.join(out,id+'-'+weather+'.png')});rows.push({id,weather,gpu:state.gpu,calls:state.calls,triangles:state.triangles,weatherDiagnostics:state.map.weather});
  if(!process.env.WEATHER_FOCUS||process.env.WEATHER_TIERS){state=await p.evaluate(()=>weatherHarness.quality('low'));assert.equal(state.map.weather.id,weather);}const released=await p.evaluate(()=>weatherHarness.leave());assert.equal(released.roots,1);
  if(!baseline)baseline=released.gpu;else assert.deepEqual(released.gpu,baseline,'released GPU baseline '+id+' '+weather);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({id,weather,result:'passed',release:released.gpu}));
 }
 if(rows.some(row=>row.id==='sac-actun')){
  for(let i=0;i<2;i++){
   const direct=await p.evaluate(()=>weatherHarness.enter('sac-actun',.95,'high'));
   assert.equal(direct.map.weather.id,'dusk');
   assert.equal(direct.map.lakeFilm,true);
   await p.waitForTimeout(350);
   if(i) {
    const restored=await p.evaluate(async()=>{
     window.weatherCompileFail=true;
     try{await weatherHarness.command('rain');return false;}
     catch(e){return e.message.includes('weather compile probe')&&weatherHarness.state().map.weather.id==='dusk';}
     finally{window.weatherCompileFail=false;}
    });
    assert.equal(restored,true);
   }
   assert.deepEqual((await p.evaluate(()=>weatherHarness.leave())).gpu,baseline);
  }
 }
 await p.evaluate(()=>weatherHarness.enter('summer-pond',.85,'low'));await p.evaluate(()=>window.weatherTestFail=true);
 const failed=await p.evaluate(async()=>{try{await weatherHarness.quality('high');return false;}catch(e){return e.message.includes('weather recovery probe');}});assert.equal(failed,true);await p.evaluate(()=>window.weatherTestFail=false);const fallback=await p.evaluate(()=>weatherHarness.quality('low'));assert.equal(fallback.map.weather.id,'rain');assert.deepEqual((await p.evaluate(()=>weatherHarness.leave())).gpu,baseline);assert.deepEqual(errors,[]);
 await p.evaluate(()=>weatherHarness.enter('summer-pond',.7,'low'));await p.evaluate(()=>window.weatherCompileFail=true);
 const rolledBack=await p.evaluate(async()=>{try{await weatherHarness.command('dusk');return false;}catch(e){return e.message.includes('weather compile probe')&&weatherHarness.state().map.weather.id==='night';}});assert.equal(rolledBack,true);await p.evaluate(()=>window.weatherCompileFail=false);
 for(const kind of ['dusk','rain','day','night'])assert.equal((await p.evaluate(k=>weatherHarness.command(k),kind)).map.weather.id,kind);
 assert.deepEqual((await p.evaluate(()=>weatherHarness.leave())).gpu,baseline);assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,process.env.WEATHER_FOCUS?process.env.WEATHER_FOCUS+'-acceptance.json':'acceptance.json'),JSON.stringify({result:'passed',rows,releasedGpu:baseline,failedQualityRestoresWeather:true,weatherCommandRollback:true,pageErrors:errors},null,2));
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
