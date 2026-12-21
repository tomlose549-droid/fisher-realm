const {mapProgress}=require('./progression-fixture.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1))||'index.html',file=path.resolve(root,name);if(path.relative(root,file).startsWith('..'))return res.writeHead(403).end();const bytes=fs.readFileSync(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(bytes);}catch{res.writeHead(404).end();}});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--ignore-gpu-blocklist','--enable-webgl']});
 const {PlayerStorage}=await import(pathToFileURL(path.join(root,'storage-rules.js')).href);
 const m=new PlayerStorage();m.quests.mainCompleted=4;m.quests.shop=structuredClone(mapProgress);m.coins=15000;
 const out=path.join(root,'.qa/soda');fs.mkdirSync(out,{recursive:true});
 const p=await browser.newPage({viewport:{width:1440,height:980}}),errors=[],requests=[];
 p.on('request',r=>requests.push(r.url()));p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(data=>{
   if(!localStorage.getItem('fisher-realm-save-slots-v1'))localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify(data));
 },m.serialize());
 const card=id=>p.locator('[data-product-id="'+id+'"]');
 const state=()=>p.evaluate(()=>lakeside.getState());
 async function shop(island=false){
   if(island){
     await p.waitForFunction(()=>window.worldMap?.getState().ready);
     const marker=p.locator('[data-map-id="indian-island"]');
     await marker.click();await marker.click();
     await require('./finish-workbench.cjs')(p);
     await p.waitForFunction(()=>window.lakeside?.getState().scene==='indian-island');
   }else await require('./enter-lake.cjs')(p);
   await p.locator('#shop-toggle').click();
   await p.locator('#shop-soda-tab').click();
 }
 async function buy(id,n=1){
   if(id!=='ROD_2')await card(id).locator('input').fill(String(n));
   await card(id).locator('.shop-buy').click();
   assert.equal(await p.locator('#shop-status').getAttribute('data-state'),'success');
 }
 await p.goto(url);await shop();
 assert.equal(await p.locator('#shop-soda-panel .shop-product').count(),10);
 assert.equal(await p.locator('#shop-soda-panel .shop-product-locked').count(),1);
 assert.match(await card('LURE_9').textContent(),/^🔒尚未解锁$/);
 assert.equal(await card('LURE_9').locator('img,button,input,h3').count(),0);
 for(const img of await p.locator('#shop-soda-panel img').all())await img.scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.querySelectorAll('#shop-soda-panel [data-image-state=ready]').length===8);
 assert.ok(!requests.some(s=>s.includes('/tackle/lure-9.')));
 assert.match(await card('LURE_8').textContent(),/≤2.*68%.*缩短2秒/);
 assert.match(await card('LURE_10').textContent(),/≥6.*50%.*缩短2秒/);
 const panel=p.locator('#shop-soda-panel');
 assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth));
 const sizes=await panel.locator('.shop-product').evaluateAll(nodes=>nodes.map(n=>[n.offsetWidth,n.offsetHeight]));
 assert.ok(sizes.every(([w,h])=>Math.abs(w-sizes[0][0])<=1&&Math.abs(h-sizes[0][1])<=1));
 await p.setViewportSize({width:1440,height:2400});
 await panel.screenshot({path:path.join(out,'stock.png')});
 await p.setViewportSize({width:1440,height:980});
 await buy('LURE_8',101);await buy('LURE_10');await buy('LINE_9');await buy('LINE_10');await buy('REEL_3');
 const before=(await state()).storage;
 assert.deepEqual(before.boxes[0].items.filter(i=>i.name==='8号软饵-雷龙').map(i=>i.quantity),[100,1]);
 await buy('ROD_2');
 const after=(await state()).storage;
 assert.equal(after.coins,15000-1212-14-485-490-3500-3000);
 assert.deepEqual(after.boxes,before.boxes);assert.equal(after.rodUpgraded,true);
 assert.equal(await card('ROD_2').count(),0);
 await p.locator('#shop-refit-tab').click();
 assert.ok(await p.getByRole('button',{name:'装备10号鱼线',exact:true}).isDisabled());
 await p.locator('#refit-slot-reel').click();
 assert.ok(await p.getByRole('button',{name:'装备3号渔轮-进阶钓手',exact:true}).isDisabled());
 await p.reload();await shop(true);
 await p.locator('#shop-refit-tab').click();
 for(const [slot,name]of [['line','10号鱼线'],['reel','3号渔轮-进阶钓手']]){
   await p.locator('#refit-slot-'+slot).click();
   await p.getByRole('button',{name:'装备'+name,exact:true}).click();
   await require('./finish-workbench.cjs')(p);
   assert.equal((await state()).storage.equipment[slot].name,name);
 }
 assert.match(await p.locator('#refit-stats').textContent(),/213.*5\.85.*8%.*2\.0.*恢复 3/);
 await p.locator('#refit-panel').screenshot({path:path.join(out,'refit.png')});
 await p.reload();await shop(true);
 assert.equal(await card('ROD_2').count(),0);assert.equal((await state()).storage.rodUpgraded,true);
 await p.locator('#shop-close').click();
 await p.locator('#settings-toggle').click();
 await p.locator('#realm-command').fill('clear');await p.locator('#realm-command').press('Enter');
 await p.waitForFunction(()=>lakeside.getState().storage.coins===0);
 const cleared=(await state()).storage;
 assert.equal(cleared.rodUpgraded,undefined);assert.equal(cleared.equipment.line.name,'10号鱼线');
 await p.reload();
 await p.waitForFunction(()=>window.worldMap?.getState().ready);
 for(const id of ['summer-pond','amazon-confluence','amazon-flooded-forest','sac-actun','bynoe-harbour']){
   if(await p.locator('#world-preview').isVisible())await p.locator('#world-preview-close').click();
   const marker=p.locator('[data-map-id="'+id+'"]');
   await marker.click();await marker.click();
   await p.waitForFunction(()=>!worldMap.getState().busy);
   assert.match(await p.locator('#world-status').textContent(),/禁带.*10号鱼线.*3号渔轮/);
   assert.equal((await state()).mapSession.created,0);
   assert.deepEqual((await state()).storage,cleared);
 }
 await p.screenshot({path:path.join(out,'restricted.png')});
 await p.locator('#world-store-tackle').click();
 const stored=(await state()).storage;
 assert.ok(!stored.equipment?.line&&!stored.equipment?.reel);
 for(const item of Object.values(cleared.equipment))assert.ok(stored.boxes[0].items.some(i=>i.id===item.id&&i.lineWear===item.lineWear));
 await p.locator('#world-preview-close').click();
 await shop();
 assert.equal(await card('ROD_2').count(),1);
 await card('ROD_2').locator('.shop-buy').click();
 assert.match(await p.locator('#shop-status').textContent(),/金币不足/);
 assert.equal(await card('ROD_2').count(),1);assert.deepEqual(errors,[]);
 console.log('Soda shop passed: locks, assets, purchases, refit, reload, clear and insufficient coins');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
