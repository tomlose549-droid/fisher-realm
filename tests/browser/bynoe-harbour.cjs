// Run against a local server.cjs with BYNOE_URL set to its loopback URL.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/realistic-bynoe');
fs.mkdirSync(out,{recursive:true});
const url=new URL(process.env.BYNOE_URL||'http://127.0.0.1:5173/');
assert.equal(url.hostname,'127.0.0.1');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[],files=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/GL_INVALID|Shader Error/.test(m.text()))errors.push(m.text());});
  p.on('request',r=>files.push(new URL(r.url()).pathname));
  await p.addInitScript(()=>localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({version:1,quality:'low',automatic:false,maxFps:25,showStats:true})));
  await p.route('**/weather-rules.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'weather-rules.js'),'utf8').replace(/export function weatherUnit\(\)\{[^}]+\}/,'export function weatherUnit(){return .2;}')}));
  await p.goto(url.href);await p.waitForFunction(()=>window.worldMap?.getState().ready);
  const state=()=>p.evaluate(()=>lakeside.getState());
  const point=p.locator('#world-bynoe-point');
  for(const [width,height] of [[1024,720],[1366,768]]){
   await p.setViewportSize({width,height});await point.click();
   assert.equal(await p.locator('#world-entry-fee').textContent(),'免费入场');
   await p.waitForFunction(()=>document.querySelector('#world-preview-image').naturalWidth>0);
   const a=await point.boundingBox(),c=await p.locator('#world-preview').boundingBox();
   assert.ok(a.x>=c.x+c.width||a.x+a.width<=c.x);
   if(width===1024)await p.locator('#world-preview-close').click();
  }
  assert.equal(await p.evaluate(()=>!!window.lakeside),false);
  await p.screenshot({path:path.join(out,'world.png')});
  await point.click();await require('./finish-workbench.cjs')(p);
  await p.waitForFunction(()=>window.lakeside?.getState().screen==='lake');
  const s=await state();assert.equal(s.scene,'bynoe-harbour');assert.equal(s.storage.coins,0);
  assert.equal(s.map.presentation.backend,'classic');
  await p.screenshot({path:path.join(out,'integrated-low.png')});
  async function checkWeather(backend){
   for(const id of ['night','dusk','rain','day']){
    await p.locator('#settings-toggle').click();await p.locator('#realm-command').fill('weather');
    await p.locator('#realm-command').press('Enter');
    await p.locator('#weather-options [data-weather="'+id+'"]').click();
    await p.waitForFunction(id=>lakeside.getState().map.weather.id===id&&!lakeside.getState().paused,id);
    const current=await state();
    assert.equal(current.storage.coins,0);assert.equal(current.mapSession.created,s.mapSession.created);
    assert.equal(current.map.presentation.backend,backend);
    if(backend==='classic'){
     const style=await p.addStyleTag({content:'body *:not(#scene){visibility:hidden!important}#scene{visibility:visible!important}'});
     await p.locator('#scene').screenshot({path:path.join(out,'classic-'+id+'.png')});
     await style.evaluate(el=>el.remove());
    }else if(id==='rain')await p.screenshot({path:path.join(out,'integrated-rain.png')});
   }
  }
  await checkWeather('classic');
  assert.ok(!files.some(f=>f.endsWith('.ktx2')||f.endsWith('.glb')||f.endsWith('.gltf')));
  await p.evaluate(()=>lakeside.setQuality('medium'));
  assert.equal((await state()).map.presentation.quality,'medium');
  await p.locator('#scene').screenshot({path:path.join(out,'medium.png')});
  await p.evaluate(()=>lakeside.setQuality('high'));
  assert.equal((await state()).map.presentation.quality,'high');
  await p.waitForTimeout(1600);
  const css=await p.addStyleTag({content:'body *:not(#scene){visibility:hidden!important}#scene{visibility:visible!important}'});
  await p.locator('#scene').screenshot({path:path.join(out,'preview.png')});await css.evaluate(el=>el.remove());
  assert.ok(files.filter(f=>f.endsWith('.ktx2')).length>0);
  assert.equal((await state()).map.decorationColliders,0);
  await checkWeather('realistic');
  // Aim at the new strip across the channel. The old bank is dry at this yaw.
  await p.mouse.move(700,355);await p.mouse.down({button:'right'});
  await p.mouse.move(560,355);await p.mouse.up({button:'right'});
  await p.waitForFunction(()=>Math.abs(lakeside.getState().yaw-1.1)<.01);
  await p.keyboard.press('Space');
  await p.waitForFunction(()=>lakeside.getState().fishing.state==='waiting');
  const before=(await state()).fishing.rods[0];
  await p.evaluate(()=>lakeside.setQuality('low'));
  const switched=await state();
  assert.equal(switched.map.presentation.quality,'low');
  await p.waitForFunction(frame=>lakeside.getState().frames>frame,switched.frames);
  const after=(await state()).fishing.rods[0];
  assert.deepEqual([after.id,after.biteAt,after.durability],[before.id,before.biteAt,before.durability]);
  assert.ok(Math.abs(after.distance-23)<1e-6);
  assert.notDeepEqual(after.fishPosition,before.fishPosition);
  await p.keyboard.press('Space');
  assert.equal((await state()).fishing.rods.length,1);
  await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-dialog').waitFor();
  const back=await state();assert.equal(back.mapSession.liveMaps,0);assert.equal(back.mapSession.liveFishing,0);
  assert.equal(back.storage.coins,0);
  assert.ok(back.gpu.geometries<=25&&back.gpu.textures<=3);
  await p.locator('#warehouse-close').click();
  await point.click();await point.click();await require('./finish-workbench.cjs')(p);
  await p.waitForFunction(()=>lakeside.getState().screen==='lake');
  await p.waitForTimeout(500);
  await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-dialog').waitFor();
  const twice=await state();
  assert.equal(twice.mapSession.liveMaps,0);assert.equal(twice.mapSession.liveFishing,0);
  assert.ok(twice.gpu.geometries<=back.gpu.geometries&&twice.gpu.textures<=back.gpu.textures);
  assert.equal(twice.storage.coins,0);assert.deepEqual(errors,[]);
  console.log('Bynoe: free guest entry, world preview, deferred assets, four weather modes, return and release passed',back.gpu);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
