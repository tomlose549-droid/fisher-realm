'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

async function run(){
  const {PlayerStorage}=await import('../../storage-rules.js');
  const model=new PlayerStorage();
  assert.ok(model.redeemCode('67电竞不成').ok);
  for(const name of ['桶装乐事','袋装乐事'])assert.ok(model.addFish(name).ok);
  const port=15747;
  const server=spawn(process.execPath,['server.cjs'],{cwd:require('node:path').resolve(__dirname,'../..'),env:{...process.env,PORT:String(port)},windowsHide:true});
  let browser,page;
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Could not start test server');})]);
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
    page=await browser.newPage({viewport:{width:1280,height:800}});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('console',m=>{if(m.type()==='error'&&/WebGL|GLSL|shader/i.test(m.text()))errors.push(m.text());});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
    await page.addInitScript(saved=>{
      localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify(saved));
      localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality:'low'}));
    },model.serialize());
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.worldMap?.getState().ready);
    assert.equal(await page.locator('[data-map-id="snack-room"]').count(),0);
    await page.click('#world-warehouse');
    const hold=async(selector,move=false)=>{
      await page.locator(selector+' [data-item-kind="token"]').hover();
      await page.mouse.down();
      if(move)await page.mouse.move(700,450);
      await page.waitForTimeout(1050);
      await page.mouse.up();
    };
    const opened=()=>page.waitForFunction(()=>window.lakeside?.getState().scene==='snack-room');
    await page.click('#warehouse-sale');
    await hold('#warehouse-grid');
    assert.ok(await page.isVisible('#warehouse-dialog'));
    await page.click('#warehouse-sale');
    await hold('#warehouse-grid',true);
    assert.ok(await page.isVisible('#warehouse-dialog'));
    await hold('#warehouse-grid');
    await opened();
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    const stateOf=()=>page.evaluate(()=>window.lakeside.getState());
    async function tier(quality){
      await page.evaluate(q=>window.lakeside.setQuality(q),quality);
      const state=await stateOf();
      assert.equal(state.quality,quality,'no silent quality fallback');
      assert.equal(state.map.backend,quality==='low'?'classic':'realistic');
      assert.equal(state.map.waterMeshCount,0);
      assert.equal(state.map.reflectionTargetCount,0);
      assert.equal(state.map.decorationColliders,0);
      assert.equal(state.map.ambientFish,0,'only snacks belong in the hidden pool');
      assert.ok(state.map.pouches>=100&&state.map.tubes>=100);
      if(quality!=='low')assert.ok(state.map.lakeFilm);
      if(process.env.SNACK_PREVIEW)await page.screenshot({path:'.qa/snack-'+quality+'.jpg',quality:92});
    }
    await tier('low');
    await page.mouse.move(350,430);
    await page.mouse.down({button:'right'});
    await page.mouse.move(940,430,{steps:4});
    await page.mouse.up({button:'right'});
    await page.waitForFunction(()=>Math.abs(window.lakeside.getState().yaw)>1.48);
    await page.keyboard.press('Space');
    assert.equal((await stateOf()).fishing.rods.length,0,'cannot cast outside the opening');
    await page.keyboard.press('r');
    await page.waitForFunction(()=>Math.abs(window.lakeside.getState().yaw)<.01);
    await tier('medium');
    await tier('high');
    await page.click('#backpack-toggle');
    await page.waitForFunction(()=>document.querySelectorAll('#inventory-grid [data-item-kind="collectible"][data-image-state="ready"]').length===2);
    assert.ok(await page.locator('#inventory-grid [data-item-kind="collectible"]').evaluateAll(items=>items.every(el=>getComputedStyle(el).backgroundImage.includes('gradient')&&getComputedStyle(el.querySelector('img')).opacity==='1')));
    if(process.env.SNACK_PREVIEW)await page.screenshot({path:'.qa/room-bag.png'});
    await page.click('#inventory-close');
    await page.waitForFunction(()=>document.activeElement.id==='scene'&&!window.lakeside.getState().paused);
    for(let i=1;i<=3;i++){
      await page.keyboard.press('Space');
      await page.waitForFunction(n=>{
        const f=window.lakeside.getState().fishing;
        return f.rods.length===n&&f.state==='waiting';
      },i);
    }
    if(process.env.SNACK_PREVIEW)await page.screenshot({path:'.qa/room.png'});
    const state=await page.evaluate(()=>window.lakeside.getState());
    assert.equal(state.fishing.rods.length,3);
    assert.equal(state.fishing.visuals.waves.poolSize,0);
    assert.equal(state.fishing.visuals.bubblesVisible,false);
    assert.equal(state.mapSession.liveMaps,1);
    assert.equal(state.storage.coins,67);
    await page.evaluate(()=>window.lakeside.setQuality('low'));
    assert.equal((await stateOf()).fishing.rods.length,3);
    await page.click('#warehouse-toggle');
    await page.waitForSelector('#warehouse-dialog[open]');
    assert.equal(await page.evaluate(()=>window.lakeside.getState().mapSession.liveMaps),0);
    await page.click('#warehouse-bag [data-item-name="袋装乐事"]');
    await page.click('#warehouse-grid [data-x="5"][data-y="0"]');
    await page.click('#warehouse-grid [data-item-kind="token"]');
    await page.click('#warehouse-bag [data-x="2"][data-y="0"]');
    await page.waitForSelector('#warehouse-bag [data-item-kind="token"]');
    await page.click('#warehouse-close');
    await page.click('[data-map-id="summer-pond"]');
    await page.click('[data-map-id="summer-pond"]');
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    await page.click('#backpack-toggle');
    await hold('#inventory-grid');
    await opened();
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    assert.equal(await page.evaluate(()=>window.lakeside.getState().mapSession.liveMaps),1);
    await page.click('#warehouse-toggle');
    await page.waitForSelector('#warehouse-bag [data-item-kind="token"]');
    await hold('#warehouse-bag');
    await opened();
    await page.waitForFunction(()=>window.lakeside.getState().screen==='lake');
    const baseline=(await stateOf()).gpu;
    for(const q of ['high','medium','low','high','low']){
      await page.evaluate(q=>window.lakeside.setQuality(q),q);
      const current=await stateOf();
      assert.equal(current.quality,q);
      if(q==='low')assert.deepEqual(current.gpu,baseline);
    }
    await page.click('#warehouse-toggle');
    await page.waitForSelector('#warehouse-dialog[open]');
    assert.equal((await stateOf()).mapSession.liveMaps,0);
    assert.deepEqual(errors,[]);
    console.log('Token entry, collectible thumbnails, 3 rods, outside rejection, all tiers, GPU counts and free entry passed');
  }catch(error){
    if(page)console.log(await page.evaluate(()=>[document.querySelector('#world-status')?.textContent,window.lakeside?.getState().scene,document.querySelector('dialog[open]')?.id,document.activeElement.id,window.lakeside?.getState().fishing?.state,window.lakeside?.getState().fishing?.rods?.length]));
    throw error;
  }finally{await browser?.close();server.kill();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
