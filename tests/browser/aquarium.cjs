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
    await page.addInitScript(quality=>{
      localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality,maxFps:25}));
      window.roomContexts=[];
      const getContext=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        const gl=getContext.call(this,type,...args);
        if(type==='webgl2'&&this.closest('#aquarium')&&gl&&!roomContexts.includes(gl))roomContexts.push(gl);
        return gl;
      };
    },process.env.AQUARIUM_QUALITY||'low');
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
    const add=type=>click('[data-add="'+type+'"]');
    const point=async(x,z)=>{
      const {scale}=await room(),b=await page.locator('#aquarium canvas').boundingBox();
      return [b.x+b.width/2+x*scale,b.y+b.height/2+z*scale];
    };
    const at=async(x,z)=>page.mouse.click(...await point(x,z));
    const drag=async(o,x,z,invalid)=>{
      await page.mouse.move(...await point(o.x,o.z));await page.mouse.down();
      await page.mouse.move(...await point(x,z),{steps:3});
      if(invalid){
        assert.match(await page.innerText('.aq-tip'),invalid);
        if(invalid.source==='边界')await snap('boundary');
      }
      await page.mouse.up();
    };
    async function item(){
      const {selectedId,tankId,layout}=await room();
      return (tankId?layout.objects.find(o=>o.id===tankId).items:layout.objects).find(o=>o.id===selectedId);
    }
    const turn=async(n)=>page.locator('.aq-angle input').evaluate((el,n)=>{
      el.value=n;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));
    },n);
    await page.mouse.click(640,322);assert.equal((await item()).type,'wide');
    await action('remove');assert.equal((await room()).layout.objects.length,2);
    await page.keyboard.press('Escape');assert.equal((await room()).layout.objects.length,3);
    assert.deepEqual(await save(),before);
    await page.keyboard.down('w');
    await page.waitForFunction(()=>worldMap.getState().aquarium.position.z<2.1);
    await page.keyboard.up('w');
    await page.mouse.move(380,400);await page.mouse.down();await page.mouse.move(460,450);await page.mouse.up();
    assert.ok((await room()).position.yaw<-.2);
    await action('edit');await add('bench');
    await drag(await item(),-2.33,.35);await action('left');
    const bench=await item();assert.ok(Math.abs(bench.x+2.33)<.02&&bench.yaw>0);
    await drag(bench,4.7,.9,/边界/);assert.deepEqual(await item(),bench);
    await drag(bench,0,4,/门口/);assert.deepEqual(await item(),bench);
    await drag(bench,0,-4,/重叠/);assert.deepEqual(await item(),bench);
    await action('copy');assert.notEqual((await item()).id,bench.id);
    await action('remove');await action('undo');assert.equal((await room()).layout.objects.length,5);
    await action('redo');assert.equal((await room()).layout.objects.length,4);
    await click('[name=snap]');await add('pot');await drag(await item(),-2.92,-.53);
    assert.ok(Math.abs((await item()).x+2.9)<1e-7);await click('[name=snap]');
    await add('lantern');await drag(await item(),2.24,-2.69);
    await add('cube');await drag(await item(),2.9,.48);await turn(-28);
    await page.selectOption('.aq-type select','round');assert.equal((await item()).type,'round');
    await page.selectOption('.aq-type select','cube');
    await action('inside');await choice('basalt');await add('wood');
    await drag(await item(),.144,-.22);await turn(22);
    const wood=await item();assert.ok(Math.abs(wood.x-.144)<.01&&Math.abs(wood.yaw-.384)<.001);
    await drag(wood,.75,.3,/边缘/);assert.deepEqual(await item(),wood);
    await add('ruby');await drag(await item(),-.49,-.26);await action('copy');
    await drag(await item(),.48,.28);await page.locator('.aq-size input').press('Home');
    assert.equal((await item()).scale,.4);
    await add('rock');await drag(await item(),-.42,.36);
    await add('meadow');await drag(await item(),.071,.36);
    await page.locator('.aq-size input').press('Home');
    await add('moss');await drag(await item(),.617,-.06);
    await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
    await at(wood.x,wood.z);assert.deepEqual(await item(),wood);await snap('scaping');
    await action('preview');await snap('aquascape');await action('preview');await action('up');
    const custom=await item();assert.equal(custom.items.length,6);
    await action('copy');assert.deepEqual((await item()).items,custom.items);
    await action('inside');await at(wood.x,wood.z);await action('remove');await action('up');
    assert.equal((await item()).items.length,5);
    await action('remove');assert.deepEqual((await room()).layout.objects.find(o=>o.id===custom.id),custom);
    await at(custom.x,custom.z);await page.keyboard.press('KeyE');await page.keyboard.press('ArrowRight');
    assert.ok((await item()).yaw<custom.yaw&&(await item()).x>custom.x);
    await snap('arrangement');await action('preview');await snap('trial');await action('preview');
    await page.setViewportSize({width:720,height:840});
    await at(custom.x,custom.z);await action('inside');await at(wood.x,wood.z);
    assert.deepEqual(await item(),wood);await snap('narrow-editor');
    await page.setViewportSize({width:1280,height:720});await action('up');
    await choice('wood');await choice('warm');
    const draft=(await room()).layout;
    await page.evaluate(key=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k===key){Storage.prototype.setItem=set;throw Error('quota');}
        return set.call(this,k,v);
      };
    },saveKey);
    await action('save');assert.equal((await room()).mode,'edit');assert.deepEqual(await save(),before);
    assert.match(await page.innerText('#aquarium [role=status]'),/保存失败/);
    await action('save');assert.equal((await room()).mode,'walk');
    assert.deepEqual((await save()).slots[0].data.aquarium,draft);
    await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,draft);await snap('restored');
    await action('edit');await choice('sea');await choice('blue');await add('pot');await action('cancel');
    assert.deepEqual((await room()).layout,draft);
    await page.keyboard.press('Escape');await left();
    await enter();
    await action('edit');await add('cube');await drag(await item(),0,2.45);
    await action('preview');assert.ok((await room()).position.z>4);
    await page.keyboard.down('w');
    await page.waitForFunction(()=>worldMap.getState().aquarium.position.z<3.46);
    await page.keyboard.up('w');
    assert.ok((await room()).position.z>3.33);
    await action('preview');await action('cancel');assert.deepEqual((await room()).layout,draft);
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
    await enter();await action('edit');await choice('sea');await action('save');
    const after=(await save()).slots[0].data;
    assert.deepEqual(after.inventory,data.inventory);assert.deepEqual(after.discoveries,data.discoveries);
    assert.equal(after.aquarium.wall,'sea');
    assert.equal(await page.evaluate(()=>lakeside.getState().frames),frames);
    await action('exit');await left();
    await click('#world-warehouse');await click('#warehouse-close');
    await require('./enter-lake.cjs')(page);
    await click('#warehouse-toggle');await click('#warehouse-close');await left();
    assert.equal((await save()).slots[0].data.aquarium.wall,'sea');
    console.log('PASS fishing, cast, warehouse, reentry, inventory and discovery isolation');
    const legacy=await save();
    legacy.slots[0].data.aquarium={wall:'wood',light:'blue',displays:[{tank:'empty'},{tank:'wide',plants:'none',bed:'gravel'},{tank:'round',plants:'ruby'}]};
    await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,legacy]);
    await page.reload();await ready();await enter();
    const migrated=(await room()).layout;
    assert.deepEqual(migrated.objects.map(o=>o.type),['wide','round']);
    assert.equal(migrated.objects[0].bed,'gravel');assert.deepEqual(await save(),legacy);
    await action('edit');await choice('white');await action('save');
    await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,{...migrated,wall:'white'});
    await action('exit');await left();
    assert.deepEqual(errors,[]);console.log('PASS legacy layout migration and refresh, no page or shader errors');
  }finally{await browser?.close();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
