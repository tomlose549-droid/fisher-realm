const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {readSavedSection}=require('./save-fixture.cjs');
const root=path.resolve(__dirname,'../..'),key='fisher-realm-save-slots-v1',legacy={version:1,items:[{id:'1',name:'罗非鱼',x:0,y:0},{id:'2',name:'长吻雀鳝',x:null,y:null}],storage:{version:1,quests:{version:1,mainCompleted:1,counts:[0,0],side1Done:false},coins:1000,activeBox:0,boxes:Array.from({length:10},(_,i)=>({unlocked:i===0,items:[]}))}};
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
async function main(){
 const server=http.createServer((req,res)=>{try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname)),relative=path.relative(root,file);
  if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(path.sep).some(p=>p.startsWith('.'))||!types[path.extname(file)])return res.writeHead(403).end();
  res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'}).end(fs.readFileSync(file));
 }catch{res.writeHead(404).end();}});let browser;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1440,height:1050}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const {PlayerStorage}=await import(require('node:url').pathToFileURL(path.join(root,'storage-rules.js')).href);
  const model=new PlayerStorage();model.quests.mainCompleted=1;model.coins=1000;model.addFish('罗非鱼');const loose=model.addFish('草鱼').item;model.movePile(loose.id);model.buy('1号鱼线',1);model.equip(model.boxes[0].items[0].id,0,'line');const initial=model.serialize();
  await context.addInitScript(data=>{window.worldTime=100;if(!localStorage.getItem('fisher-realm-save-slots-v1')&&!localStorage.getItem('fisher-realm-inventory-v1'))localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify(data));Math.random=()=>.2;},initial);
  await page.route('**/game-time.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'game-time.js'),'utf8').replace('performance.now()/1000','globalThis.worldTime').replace('now(raw=this.raw()){','now(raw=this.raw()){raw=this.raw();')}));
  const requests=[];page.on('request',r=>requests.push(r.url()));const state=()=>page.evaluate(()=>window.lakeside.getState()),world=()=>page.evaluate(()=>window.worldMap.getState());
  async function worldReady(){await page.waitForFunction(()=>window.worldMap?.getState().ready);assert.equal(await page.locator('#world-map').isVisible(),true);}
  const marker=page.locator('#world-lake-point');async function enter(){if(await page.locator('#world-preview').isHidden())await marker.click();await marker.click();await page.waitForFunction(()=>window.lakeside?.getState().screen==='lake');await page.locator('#world-map').waitFor({state:'hidden'});}
  const shots=path.join(root,'.qa/world-map');fs.mkdirSync(shots,{recursive:true});await page.goto(url);await worldReady();assert.equal(await page.evaluate(()=>!!window.lakeside),false);assert.equal(requests.some(r=>r.includes('/main.js')||r.includes('/pond-scene.js')),false);await page.keyboard.press('Space');assert.equal(await page.evaluate(()=>!!window.lakeside),false);
  await marker.click();assert.equal((await world()).selected,true);assert.equal((await world()).gameLoaded,false);assert.match(await page.locator('#world-location-name').textContent(),/美国奥基乔比湖/);await page.waitForFunction(()=>document.querySelector('#world-preview-image').complete&&document.querySelector('#world-preview-image').naturalWidth>0);await page.screenshot({path:path.join(shots,'preview-desktop.png')});
  await page.locator('#world-preview-close').click();assert.equal((await world()).selected,false);await page.locator('#world-zoom-in').click();assert.ok((await world()).zoom>1);await page.mouse.move(100,180);await page.mouse.down();await page.mouse.move(145,210,{steps:5});await page.mouse.up();assert.notEqual((await world()).panX,0);await page.locator('#world-reset').click();assert.equal((await world()).zoom,1);assert.equal((await world()).panX,0);
  await enter();assert.equal((await state()).scene,'summer-pond');assert.equal((await state()).paused,false);assert.deepEqual((await state()).inventory.items,initial.items);await page.locator('#scene').focus();await page.keyboard.press('Space');assert.equal((await state()).fishing.state,'casting');
  // Multi-rod fishing reserves line wear on hook, not when casting a waiting rod.
  assert.equal((await state()).storage.pendingCast,null);
  const tick=async seconds=>{
    const frame=await page.evaluate(delta=>{window.worldTime+=delta;return lakeside.getState().frames;},seconds);
    await page.waitForFunction(f=>lakeside.getState().frames>f,frame);
  };
  await tick(.9);
  const waiting=(await state()).fishing;
  await tick(waiting.rods[0].biteAt-waiting.time+.01);
  await page.locator('[data-rod-slot="0"]').click();
  await page.waitForFunction(()=>lakeside.getState().fishing.state==='fighting');
  assert.ok((await state()).storage.pendingCast);const pending=(await state()).storage.pendingCast;assert.equal(pending.normalLoss,1);
  // Failed interruption writes must not clear pile or open warehouse; retry commits wear once.
  await page.evaluate(()=>{window.worldOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='fisher-realm-save-slots-v1')throw Error('quota');return window.worldOriginalSet.call(this,k,v);};});await page.locator('#warehouse-toggle').click();assert.equal(await page.locator('#warehouse-dialog').isVisible(),false);assert.equal((await state()).screen,'lake');assert.equal((await state()).inventory.items.filter(i=>i.x===null).length,1);await page.evaluate(()=>Storage.prototype.setItem=window.worldOriginalSet);
  await page.locator('#warehouse-toggle').click();assert.equal(await page.locator('#warehouse-dialog').isVisible(),true);assert.equal(await page.locator('#world-map').isVisible(),true);assert.equal((await state()).screen,'world');assert.equal((await state()).paused,true);assert.equal((await state()).storage.pendingCast,null);assert.equal((await state()).storage.equipment.line.lineWear,19);assert.equal((await state()).inventory.items.filter(i=>i.x===null).length,0);
  await page.locator('#warehouse-close').click();const frames=(await state()).frames;await page.waitForTimeout(250);assert.equal((await state()).frames,frames);assert.equal((await state()).paused,true);await page.keyboard.press('Space');assert.equal((await state()).fishing.state,'idle');
  for(let i=0;i<3;i++){await enter();assert.equal((await state()).storage.equipment.line.lineWear,19);assert.equal(await page.locator('canvas').count(),1);await page.locator('#warehouse-toggle').click();await page.locator('#warehouse-close').click();}assert.equal((await state()).frames>0,true);
  await page.setViewportSize({width:390,height:844});await page.locator('#world-reset').click();await marker.click();assert.equal(await page.locator('#world-map').evaluate(e=>e.scrollWidth>e.clientWidth),false);await page.screenshot({path:path.join(shots,'preview-mobile.png')});await page.locator('#world-preview-close').click();
  // Native two-finger pinch changes zoom while retaining the same normalized destination anchor.
  const touchContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),touchPage=await touchContext.newPage();await touchPage.goto(url);await touchPage.waitForFunction(()=>window.worldMap?.getState().ready);const cdp=await touchContext.newCDPSession(touchPage);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:120,y:350},{id:2,x:230,y:350}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:80,y:350},{id:2,x:270,y:350}]});assert.ok(await touchPage.evaluate(()=>window.worldMap.getState().zoom>1));await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touchContext.close();
  await page.reload();await worldReady();assert.equal(await page.evaluate(()=>!!window.lakeside),false);await page.locator('#world-warehouse').click();await page.locator('#warehouse-dialog').waitFor({state:'visible'});assert.equal((await state()).storage.equipment.line.lineWear,19);assert.equal((await state()).screen,'world');await page.locator('#warehouse-close').click();assert.equal((await state()).paused,true);assert.deepEqual(errors,[]);
  const report={result:'passed',worldFirstAndAfterRefresh:true,lazy3DNoPreviewRenderer:true,firstClickPreviewSecondEnters:true,existingSceneAndInventory:true,panZoomAndPinch:true,warehouseReturnsAndOpens:true,closeStaysWorld:true,interruptWearOnce:true,quotaFailureProtectsPile:true,worldStopsRendering:true,noDuplicateCanvas:true,warehouseFromFreshWorld:true,mobileFits:true,pageErrors:errors};fs.writeFileSync(path.join(shots,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{if(browser)await browser.close();if(server.listening)await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
