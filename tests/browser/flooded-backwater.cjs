const {mapProgress,withMapAccess}=require('./progression-fixture.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/forest-backwater');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{const f=path.resolve(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1))||'index.html');if(path.relative(root,f).startsWith('..'))return res.writeHead(403).end();res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1440,height:960}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await p.addInitScript(progress=>{if(!localStorage.getItem('fisher-realm-save-slots-v1'))localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[],storage:{version:1,quests:{version:1,mainCompleted:0,counts:[0,0],side1Done:false,shop:progress},coins:500,boxes:[{unlocked:true,items:[]}]}}));},mapProgress);
 const state=()=>p.evaluate(()=>window.lakeside.getState());
 async function enter(id='amazon-flooded-forest'){const sel=id==='summer-pond'?'#world-lake-point':'#world-flooded-forest-point';if(await p.evaluate(id=>window.worldMap.getState().selectedMap!==id,id))await p.locator(sel).click();await p.locator(sel).click();await require('./finish-workbench.cjs')(p);await p.waitForFunction(()=>window.lakeside?.getState().screen==='lake');const s=await state();await p.waitForFunction(f=>window.lakeside.getState().frames>f+6,s.frames);assert.equal((await state()).mapSession.liveMaps,1);}
 async function leave(){await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-dialog').waitFor({state:'visible'});const s=await state();assert.equal(s.mapSession.liveMaps,0);assert.equal(s.mapSession.liveFishing,0);await p.locator('#warehouse-close').click();return s.gpu;}
 // Keep weather assets identical across release and reload measurements.
 await p.route('**/weather-rules.js*',route=>route.fulfill({contentType:'text/javascript',
  body:fs.readFileSync(path.join(root,'weather-rules.js'),'utf8').replace(/export function weatherUnit\(\)\{[^}]+\}/,'export function weatherUnit(){return .2;}')}));
 await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForFunction(()=>window.worldMap?.getState().ready);

 await enter();fs.mkdirSync(out,{recursive:true});
 let s=await state();assert.equal(s.map.basin.width,146);assert.equal(s.map.backwaterLogs,5);assert.equal(s.map.submergedGrassPatches,7);assert.equal(s.map.decorationColliders,0);assert.equal(s.targetFps,25);assert.equal(s.map.waterMeshCount,1);assert.equal(s.map.reflectionTargetCount,1);
 await p.screenshot({path:path.join(out,'front.png')});
 await p.mouse.move(300,500);await p.mouse.down({button:'right'});await p.mouse.move(300+(s.targetYaw+2.2)/.003,500,{steps:10});await p.mouse.up({button:'right'});await p.waitForFunction(()=>Math.abs(window.lakeside.getState().yaw+2.2)<.002);await p.screenshot({path:path.join(out,'backwater.png')});
 assert.equal(await p.evaluate(async()=>{const {getMapContext}=await import('./map-registry.js');const c=getMapContext('amazon-flooded-forest');return c.isWater(30,70)&&c.isWater(90,110)&&!c.isWater(130,110);}),true);
 for(const [tier,size] of [['low',[448,280]],['medium',[640,360]],['high',[960,540]],['low',[448,280]]]){
  if(await p.locator('#settings-panel').isHidden())await p.locator('#settings-toggle').click();
  await p.locator('#quality').click();
  await p.waitForFunction(tier=>!window.lakeside.getState().renderBusy&&window.lakeside.getState().quality===tier,tier);
  assert.deepEqual((await state()).map.reflectionSize,size);
  assert.equal((await state()).map.presentation.quality,tier);
 }
 if(await p.locator('#settings-panel').isVisible())await p.locator('#settings-toggle').click();
 await p.waitForFunction(()=>!window.lakeside.getState().paused);await p.locator('#scene').focus();await p.keyboard.press('Space');assert.equal((await state()).fishing.state,'casting');
 const memory=[await leave()];for(let i=0;i<2;i++){await enter();memory.push(await leave());}assert.ok(memory.every(m=>m.geometries===memory[0].geometries&&m.textures===memory[0].textures),JSON.stringify(memory));
 const coins=(await state()).storage.coins;await enter('summer-pond');assert.equal((await state()).storage.coins,coins);memory.push(await leave());assert.ok(memory.every(m=>m.geometries===memory[0].geometries&&m.textures===memory[0].textures),JSON.stringify(memory));
 assert.deepEqual(errors,[]);const report={result:'passed',bayWidth:146,floatingLogs:5,faintGrassPatches:7,decorationColliders:0,waterRulesMatch:true,oneWaterMesh:true,oneReflectionTarget:true,qualitySwitch:true,castWorks:true,resourceRelease:memory,pageErrors:errors};fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{if(b)await b.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
