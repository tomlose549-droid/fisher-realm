const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/aquarium'),saveKey='fisher-realm-save-slots-v1';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{
  try{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=path.resolve(root,'.'+(name==='/'?'/index.html':name)),rel=path.relative(root,file);
    if(path.isAbsolute(rel)||rel.split(path.sep).some(s=>s.startsWith('.'))||!types[path.extname(file)])return res.writeHead(403).end();
    const body=fs.readFileSync(file);
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'}).end(body);
  }catch{res.writeHead(404).end();}
});
async function main(){
  let browser;
  try{
    fs.mkdirSync(out,{recursive:true});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
      args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
    const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[],requests=[];
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(/Shader Error|INVALID_OPERATION|too many active WebGL/i.test(m.text()))errors.push(m.text());});
    page.on('request',r=>requests.push(r.url()));
    await page.addInitScript(()=>{
      localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality:'low',maxFps:25}));
      window.roomContexts=[];
      const getContext=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        const gl=getContext.call(this,type,...args);
        if(type==='webgl2'&&this.closest('#aquarium')&&gl&&!roomContexts.includes(gl))roomContexts.push(gl);
        return gl;
      };
    });
    const world=()=>page.evaluate(()=>worldMap.getState());
    const room=async()=>(await world()).aquarium;
    const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
    const ready=()=>page.waitForFunction(()=>window.worldMap?.getState().ready&&!worldMap.getState().busy);
    const click=selector=>page.locator(selector).click();
    const action=id=>click('#aquarium [data-action="'+id+'"]');
    const choice=id=>click('#aquarium [data-choice="'+id+'"]');
    const snap=name=>page.screenshot({path:path.join(out,name+'.jpg'),quality:90});
    async function enter(){
      await click('#world-aquarium');await page.locator('#aquarium canvas').waitFor();
      assert.equal((await world()).screen,'aquarium');
      assert.equal(await page.locator('#world-map').isVisible(),false);
    }
    async function left(){
      await ready();assert.equal((await world()).screen,'world');
      assert.equal(await page.locator('#aquarium').count(),0);
      assert.ok(await page.evaluate(()=>roomContexts.length>0&&roomContexts.every(gl=>gl.isContextLost())));
    }
    await page.goto('http://127.0.0.1:'+server.address().port+'/');await ready();
    assert.ok(!requests.some(url=>url.includes('/aquarium.js')));
    const before=await save();
    // An unavailable context must not leave an invisible room over the map.
    await page.evaluate(()=>{
      const getContext=HTMLCanvasElement.prototype.getContext;
      window.restoreCanvas=()=>{HTMLCanvasElement.prototype.getContext=getContext;};
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        if(type.startsWith('webgl')&&this.closest('#aquarium'))return null;
        return getContext.call(this,type,...args);
      };
    });
    await click('#world-aquarium');await ready();
    assert.equal((await world()).screen,'world');assert.equal(await page.locator('#aquarium').count(),0);
    assert.deepEqual(await save(),before);
    await page.evaluate(()=>window.restoreCanvas());
    await click('#world-lake-point');await enter();await snap('walk');
    assert.equal((await world()).gameLoaded,false);
    assert.ok(!requests.some(url=>url.includes('/fish-images/')));
    await page.mouse.click(640,322);assert.equal((await room()).editing,0);
    await choice('empty');assert.ok(await page.isDisabled('[data-choice=ruby]'));
    await page.keyboard.press('Escape');assert.equal((await room()).layout.displays[0].tank,'wide');
    assert.deepEqual(await save(),before);
    await page.keyboard.down('w');
    await page.waitForFunction(()=>worldMap.getState().aquarium.position.z<2.1);
    await page.keyboard.up('w');
    await page.mouse.move(380,400);await page.mouse.down();await page.mouse.move(460,450);await page.mouse.up();
    assert.ok((await room()).position.yaw<-.2);
    await action('edit');await choice('round');await choice('ruby');await choice('basalt');
    await click('[data-site="1"]');await choice('empty');
    await click('[data-site="2"]');await choice('wide');await choice('none');await choice('gravel');
    await choice('wood');await choice('warm');await snap('custom');
    const draft=(await room()).layout;
    await page.evaluate(key=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k===key){Storage.prototype.setItem=set;throw Error('quota');}
        return set.call(this,k,v);
      };
    },saveKey);
    await action('save');assert.equal((await room()).editing,2);assert.deepEqual(await save(),before);
    assert.match(await page.innerText('#aquarium [role=status]'),/保存失败/);
    await action('save');assert.equal((await room()).editing,-1);
    assert.deepEqual((await save()).slots[0].data.aquarium,draft);
    await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,draft);
    await action('edit');await choice('sea');await choice('blue');await action('cancel');
    assert.deepEqual((await room()).layout,draft);
    await page.keyboard.press('Escape');await left();
    await enter();
    await page.mouse.move(90,350);await page.mouse.down();await page.mouse.move(875,350);await page.mouse.up();
    await page.waitForFunction(()=>worldMap.getState().aquarium.position.yaw< -3);
    await page.mouse.click(640,336);await left();
    console.log('PASS walk, click, edit, cancel, quota recovery, save, reload and context release');
    await require('./enter-lake.cjs')(page);
    await page.locator('#scene').focus();await page.keyboard.press('Space');
    await page.waitForFunction(()=>lakeside.getState().fishing.rods.length===1);
    await click('#warehouse-toggle');await click('#warehouse-close');await left();
    const data=(await save()).slots[0].data;
    assert.deepEqual(data.aquarium,draft);
    const frames=await page.evaluate(()=>lakeside.getState().frames);
    await enter();await action('edit');await choice('cube');await action('save');
    const after=(await save()).slots[0].data;
    assert.deepEqual(after.inventory,data.inventory);assert.deepEqual(after.discoveries,data.discoveries);
    assert.equal(after.aquarium.displays[0].tank,'cube');
    assert.equal(await page.evaluate(()=>lakeside.getState().frames),frames);
    await action('exit');await left();
    await click('#world-warehouse');await click('#warehouse-close');
    await require('./enter-lake.cjs')(page);
    await click('#warehouse-toggle');await click('#warehouse-close');await left();
    assert.equal((await save()).slots[0].data.aquarium.displays[0].tank,'cube');
    assert.deepEqual(errors,[]);console.log('PASS fishing, cast, warehouse, reentry, inventory and discovery isolation');
  }finally{await browser?.close();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
