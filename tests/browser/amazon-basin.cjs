const {mapProgress,withMapAccess}=require('./progression-fixture.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{const f=path.resolve(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1))||'index.html');if(path.relative(root,f).startsWith('..'))return res.writeHead(403).end();res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(progress=>{if(!localStorage.getItem('fisher-realm-save-slots-v1'))localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[],storage:{version:1,quests:{version:1,mainCompleted:0,counts:[0,0],side1Done:false,shop:progress},coins:100,boxes:[{unlocked:true,items:[]}]}}));},mapProgress);
 const state=()=>page.evaluate(()=>window.lakeside.getState()),shots=path.join(root,'.qa/amazon-basin');fs.mkdirSync(shots,{recursive:true});
 async function enter(id='amazon-confluence'){const selector=id==='amazon-confluence'?'#world-amazon-point':'#world-lake-point';if(await page.evaluate(id=>window.worldMap.getState().selectedMap!==id,id))await page.locator(selector).click();await page.locator(selector).click();await require('./finish-workbench.cjs')(page);await page.waitForFunction(()=>window.lakeside?.getState().screen==='lake');const s=await state();await page.waitForFunction(f=>window.lakeside.getState().frames>f,s.frames);assert.equal((await state()).mapSession.liveMaps,1);assert.equal(await page.locator('canvas').count(),1);}
 async function leave(){await page.locator('#warehouse-toggle').click();await page.locator('#warehouse-dialog').waitFor({state:'visible'});const s=await state();assert.equal(s.mapSession.liveMaps,0);assert.equal(s.mapSession.liveFishing,0);await page.locator('#warehouse-close').click();return s.gpu;}
 // Keep weather assets identical across release and reload measurements.
 await page.route('**/weather-rules.js*',route=>route.fulfill({contentType:'text/javascript',
  body:fs.readFileSync(path.join(root,'weather-rules.js'),'utf8').replace(/export function weatherUnit\(\)\{[^}]+\}/,'export function weatherUnit(){return .2;}')}));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.waitForFunction(()=>window.worldMap?.getState().ready);

 await enter();let s=await state();assert.equal(s.targetFps,25);assert.equal(s.map.basin.width,203);assert.equal(s.map.waterMeshCount,1);assert.equal(s.map.reflectionTargetCount,1);assert.deepEqual(s.map.reflectionSize,[896,504]);assert.ok(Math.abs(s.yaw+.6844)<.002);assert.ok(Math.abs(s.pitch-.0447)<.002);assert.equal(s.storage.coins,72);await page.screenshot({path:path.join(shots,'front.png')});
 await page.mouse.move(300,540);await page.mouse.down({button:'right'});await page.mouse.move(300+(s.targetYaw+2.8)/.003,540,{steps:12});await page.mouse.up({button:'right'});await page.waitForFunction(()=>Math.abs(window.lakeside.getState().yaw+2.8)<.002);await page.screenshot({path:path.join(shots,'right.png')});
 for(const [tier,size] of [['low',[448,280]],['medium',[640,360]],['high',[896,504]],['low',[448,280]]]){
  if(await page.locator('#settings-panel').isHidden())await page.locator('#settings-toggle').click();
  await page.locator('#quality').click();
  await page.waitForFunction(tier=>!window.lakeside.getState().renderBusy&&window.lakeside.getState().quality===tier,tier);
  assert.deepEqual((await state()).map.reflectionSize,size);
  assert.equal((await state()).map.presentation.quality,tier);
 }
 if(await page.locator('#settings-panel').isVisible())await page.locator('#settings-toggle').click();
 await page.waitForFunction(()=>!window.lakeside.getState().paused);
 await page.locator('#scene').focus();await page.keyboard.press('Space');s=await state();assert.equal(s.fishing.state,'casting');assert.ok(s.fishing.fishPosition.z>48);assert.equal(await page.evaluate(async()=>{const {getMapContext}=await import('./map-registry.js'),s=window.lakeside.getState();return getMapContext(s.scene).isWater(s.fishing.fishPosition.x,s.fishing.fishPosition.z,.98);}),true);
 const memory=[await leave()];for(let i=0;i<2;i++){await enter();memory.push(await leave());}assert.ok(memory.every(m=>m.geometries===memory[0].geometries&&m.textures===memory[0].textures),JSON.stringify(memory));const coins=(await state()).storage.coins;await enter('summer-pond');assert.equal((await state()).storage.coins,coins);
 // The lake warms additional shared resources. Compare like-for-like releases.
 const lake=await leave();await enter('summer-pond');assert.deepEqual(await leave(),lake);
 assert.ok(lake.geometries<=25&&lake.textures<=3,JSON.stringify(lake));
 await page.reload();await page.waitForFunction(()=>window.worldMap?.getState().ready);assert.match(await page.locator('#world-coins').textContent(),new RegExp('^'+coins+' 金币$'));assert.deepEqual(errors,[]);
 const report={result:'passed',basinWidth:203,rightCastBeyondOldEnd:true,originalSpawn:true,oneWaterMesh:true,oneReflectionTarget:true,qualitySwitch:true,oneMap:true,repeatedReleaseStable:memory,freeOldLake:true,refreshSaved:true,pageErrors:errors};fs.writeFileSync(path.join(shots,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
