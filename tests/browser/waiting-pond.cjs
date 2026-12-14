// Run with an isolated local origin, no production account or save.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/pond');
fs.mkdirSync(out,{recursive:true});
const mobile=require('../../package.json').name==='realm-owner-mobile';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.mp3':'audio/mpeg','.wasm':'application/wasm'};
let holdScenery,holdLake;
const server=http.createServer(async(req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',file=path.resolve(root,name);
 if(path.relative(root,file).startsWith('..')||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
 if(name.startsWith('waiting/pond-')&&name.endsWith('.webp')&&holdScenery)await holdScenery;
 if(name==='pond-scene.js'&&holdLake)await holdLake;
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(fs.readFileSync(file));
});
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--enable-unsafe-swiftshader']});
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
  p.setDefaultTimeout(20000);
  const errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
  const press=async loc=>mobile?loc.tap():loc.click();
  const pond=p.frameLocator('iframe.waiting-pond'),splash=p.locator('#loading'),arrive=p.locator('#render-loading');
  const snap=name=>p.screenshot({path:path.join(out,name+'.png')});
  const block=async pattern=>{
   let release;
   const gate=new Promise(r=>release=r);
   await p.route(pattern,async r=>{await gate;await r.continue()},{times:1});
   return release;
  };
  await p.addInitScript(isMobile=>{
   if(window.top===window){
    localStorage.setItem((isMobile?'realm-owner-mobile':'fisher-realm')+'-render-settings-v1',JSON.stringify({quality:'low',automatic:false}));
    if(!localStorage.getItem('fisher.waiting.guide.v1'))localStorage.setItem('fisher.waiting.guide.v1','["TILAPIA"]');
   }else{
    // Stabilize a fish near the centre, and hold the animation across a real renderer completion.
    Math.random=()=>.18;
    const request=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>request(function tick(now){if(window.hold)request(tick);else cb(now)});
   }
  },mobile);
  const ready=()=>p.waitForFunction(()=>window.worldMap?.getState().ready&&document.querySelector('#loading').hidden);
  const waitPond=()=>p.locator('#waiting-pond.playing[data-state=idle]').waitFor();
  const hold=()=>p.locator('iframe.waiting-pond').evaluate(el=>{el.contentWindow.hold=true});
  const resume=()=>p.locator('iframe.waiting-pond').evaluate(el=>{el.contentWindow.hold=false});
  const state=s=>p.locator('iframe[data-state="'+s+'"]').waitFor();
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('fisher.waiting.guide.v1')));
  const guide=()=>press(pond.locator('#guide'));
  const close=()=>press(pond.locator('#book .close'));
  const clickFish=async hit=>{
   await hold();
   const xy=await pond.locator('#pool').evaluate((_,hit)=>{
    const s=shadows[0];return hit?[s.x,s.y]:[cx-rx*.4,cy-ry*.4];
   },hit);
   await (mobile?p.touchscreen.tap(...xy):p.mouse.click(...xy));
   await state('scoop');
  };
  let release=await block('**/package.json*');
  await p.goto(url,{waitUntil:'commit'});await waitPond();
  assert.ok(await p.locator('#bootstrap-style').count());
  await pond.locator('#land').evaluate(img=>img.decode());
  await snap('startup');
  assert.equal(requests.filter(x=>x.includes('/waiting/')&&x.includes('.webp')).length,1);
  await guide();await state('book');await p.waitForTimeout(420);await snap('guide');
  release();await p.locator('#loading.pond-ready').waitFor();
  assert.match(await pond.locator('#total').textContent(),/1 \/ 68/);
  const tab=pond.locator('#front .tabs button').first();
  await press(tab);await press(tab);await press(pond.locator('#next'));
  await press(pond.locator('#back'));assert.ok(await splash.isVisible());
  await close();await ready();
  console.log('Startup guide, paging and exit passed');
  const pressPoint=()=>press(p.locator('#world-bynoe-point'));
  release=await block('**/rendering/bynoe/classic.js*');
  await pressPoint();await pressPoint();
  await p.waitForFunction(()=>window.lakeside&&worldMap.getState().busy&&!document.querySelector('#arrival-back').hidden);
  await p.waitForFunction(()=>document.querySelector('#render-progress').textContent==='正在构建场景');
  await waitPond();await snap('pond');
  assert.equal(requests.filter(x=>x.includes('/waiting/pond.html')).length,1);
  await clickFish(true);release();
  await p.locator('#render-loading.pond-ready').waitFor();
  assert.equal(await arrive.locator('#arrival-percent').textContent(),'100%');
  await state('scoop');
  assert.equal(await pond.locator('#pool').evaluate(()=>scoop.t),0);
  await resume();await state('catch');
  await pond.locator('#prizeImage').evaluate(el=>el.decode());
  await p.waitForTimeout(550);await snap('catch');
  const ids=await saved();
  assert.ok(ids.includes('TILAPIA')&&ids.length===2);
  assert.equal(await p.evaluate(()=>worldMap.getState().busy),true);
  await press(pond.locator('#catch'));
  await p.waitForFunction(()=>lakeside.getState().screen==='lake'&&!worldMap.getState().busy);
  assert.equal(await p.locator('iframe.waiting-pond.playing').count(),0);
  assert.equal(await p.evaluate(()=>lakeside.getState().storage.coins),0);
  console.log('Scoop through 100%, catch acknowledgement, save and map activation passed');
  const allowQuality=await block('**/rendering/bynoe/scene.js*');
  await p.evaluate(()=>{window.qualitySwitch=lakeside.setQuality('medium')});
  await waitPond();await guide();await state('book');
  allowQuality();
  await p.locator('#render-loading.pond-ready').waitFor({timeout:60000});
  assert.ok(await p.evaluate(()=>lakeside.getState().renderBusy));
  assert.ok(await pond.locator('#book').isVisible());
  await close();await p.evaluate(()=>window.qualitySwitch);
  assert.equal(await p.evaluate(()=>lakeside.getState().quality),'medium');
  assert.equal(await p.locator('iframe.waiting-pond.playing').count(),0);
  console.log('Guide holds quality switch until closed');
  for(const mode of ['book','catch','miss','idle','missing']){
   const unblock=await block('**/world-map.js*');
   const missing=mode==='missing'&&p.waitForRequest('**/waiting/pond.html*');
   if(missing)await p.route('**/waiting/pond.html*',r=>r.fulfill({status:404,body:'not found'}),{times:1});
   await p.reload({waitUntil:'commit'});
   if(missing)await missing;else await waitPond();
   if(mode==='book'){await guide();assert.match(await pond.locator('#total').textContent(),/2 \/ 68/)}
   if(mode==='catch'){await clickFish(true);await resume();await state('catch')}
   if(mode==='miss')await clickFish(false);
   unblock();
   if(['book','catch','miss'].includes(mode))await p.locator('#loading.pond-ready').waitFor();
   if(mode==='book')await close();
   if(mode==='catch')await press(pond.locator('#catch'));
   if(mode==='miss')await resume();
   await ready();assert.equal(await p.locator('iframe.waiting-pond.playing').count(),0);
   assert.deepEqual(await saved(),ids);
   console.log(mode,'passed');
  }
  let scenery;
  holdScenery=new Promise(resolve=>scenery=resolve);
  const manifest=await block('**/package.json*');
  await p.reload({waitUntil:'commit'});await waitPond();
  assert.equal(await pond.locator('#land').evaluate(img=>img.complete),false);
  await clickFish(true);manifest();
  await p.locator('#loading.pond-ready').waitFor();
  assert.equal(await pond.locator('#pool').evaluate(()=>scoop.t),0);
  assert.equal(await pond.locator('#land').evaluate(img=>img.naturalWidth),0);
  scenery();await resume();await state('catch');
  await press(pond.locator('#catch'));await ready();
  assert.deepEqual(await saved(),ids);
  console.log('First input before manifest and background survives startup');
  const engine=await block('**/main.js*');
  let scene;
  holdLake=new Promise(resolve=>scene=resolve);
  const marker=p.locator('#world-lake-point');
  await press(marker);await press(marker);
  await waitPond();await guide();await state('book');
  engine();
  await p.locator('#render-loading.pond-ready').waitFor();
  await state('book');await close();
  await p.waitForFunction(()=>document.querySelector('#render-progress').textContent==='正在构建场景');
  await waitPond();
  assert.equal(await p.locator('#arrival-percent').textContent(),'20%');
  await snap('lake');
  await clickFish(false);scene();
  await p.locator('#render-loading.pond-ready').waitFor();
  await state('scoop');await resume();
  await p.waitForFunction(()=>lakeside.getState().screen==='lake'&&!worldMap.getState().busy);
  assert.equal(await p.locator('iframe.waiting-pond.playing').count(),0);
  console.log('Lake Okeechobee engine, 20% scene and empty net passed');
  assert.deepEqual(errors,[]);
 }finally{server.close();server.closeAllConnections();await browser?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
