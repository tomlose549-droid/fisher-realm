// Run against the local desktop launcher. Never connect to the live site.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const url=new URL(process.env.BYNOE_URL||'http://127.0.0.1:5173/');
assert.equal(url.hostname,'127.0.0.1');
const out=path.join(__dirname,'../../.qa/loading');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    // A plain text document on this origin isolates the cache tests from game startup.
    const blank=new URL('package.json',url).href;
    const inspect=version=>page.evaluate(async v=>{
      const {loadBytes,pruneAssets}=await import('./rendering/asset-store.js?v='+v);
      const names=['map-assets/bynoe-harbour/manifest.json','map-assets/summer-pond/environment/sky-clouds-1k.hdr'];
      const hits=[];
      for(const name of names){
        const item=await loadBytes(name,async()=> (await fetch(name+'?v='+v)).arrayBuffer());
        await item.persisted;
        hits.push(item.hit);
      }
      await pruneAssets();
      return hits;
    },version);
    await page.goto(blank);
    assert.deepEqual(await inspect('1'),[false,false]);
    await page.reload();
    assert.deepEqual(await inspect('2'),[true,true]);
    await page.evaluate(async()=>{
      const {FILES}=await import('./rendering/asset-catalog.js');
      const name='map-assets/summer-pond/environment/sky-clouds-1k.hdr';
      const cache=await caches.open('fisher-static-1:/');
      await cache.put('/__assets__/'+FILES[name][1],new Response(new Uint8Array(FILES[name][0])));
      await cache.put('/__assets__/obsolete',new Response('expired'));
      const other=await caches.open('unrelated');
      await other.put('/test',new Response('kept'));
    });
    assert.deepEqual(await inspect('3'),[true,false]);
    assert.deepEqual(await inspect('4'),[true,true]);
    assert.equal(await page.evaluate(async()=>!!await caches.match('/test')&&!await caches.match('/__assets__/obsolete')),true);
    await page.addInitScript(()=>{
      for(const key of ['indexedDB','caches'])Object.defineProperty(window,key,{get(){throw new DOMException('Denied','SecurityError');}});
    });
    await page.reload();
    assert.deepEqual(await inspect('5'),[false,false]);
    const p=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/map-assets/**',async route=>{
      await new Promise(r=>setTimeout(r,440));await route.continue();
    });
    await p.goto(url.href);
    await p.waitForFunction(()=>window.worldMap?.getState().ready);
    const marker=p.locator('#world-bynoe-point');
    await marker.click();await marker.click();
    await p.locator('#render-fallback').waitFor();
    await p.waitForTimeout(720);
    await p.screenshot({path:path.join(out,'bynoe.png')});
    await p.locator('#render-fallback').click();
    await p.waitForFunction(()=>window.lakeside?.getState().screen==='lake');
    const state=await p.evaluate(()=>lakeside.getState());
    assert.equal(state.quality,'low');
    assert.equal(state.scene,'bynoe-harbour');
    assert.equal(state.map.presentation.backend,'classic');
    assert.deepEqual(errors,[]);
    console.log('Cache reuse across versions, corruption repair, scoped cleanup, blocked storage and manual low fallback passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
