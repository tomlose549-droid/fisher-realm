const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/aquarium'),saveKey='fisher-realm-save-slots-v1';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary',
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
      window.aquariumReads=0;
      const drawImage=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
        if(source?.closest?.('#aquarium'))window.aquariumReads++;
        return drawImage.call(this,source,...args);
      };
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
    let before=await save();
    if(process.env.AQUARIUM_FISH_ONLY){
      await require('./aquarium-fish.cjs')({page,room,enter,left,action,save,saveKey,ready,snap});
      assert.deepEqual(errors,[]);return;
    }
    if(process.env.AQUARIUM_EDITOR_ONLY){
      await require('./aquarium-editor.cjs')({page,room,enter,left,click,action,save});
      assert.deepEqual(errors,[]);return;
    }
    if(process.env.AQUARIUM_COLLECTION_ONLY){
      if(!before){
        await enter();await action('edit');await action('styles');await choice('sea');
        await action('save');await action('exit');await left();
      }
      await require('./aquarium-collection.cjs')({page,save,saveKey,ready,enter,room,action,click,snap,left,out});
      assert.deepEqual(errors,[]);return;
    }
    if(process.env.AQUARIUM_STONES_ONLY){
      await require('./aquarium-stones.cjs')({page,save,saveKey,ready,enter,room,action,click,snap,left});
      assert.deepEqual(errors,[]);return;
    }
    if(process.env.AQUARIUM_SANDBOX_ONLY){
      await require('./aquarium-sandbox.cjs')({page,save,saveKey,ready,enter,room,action,click,snap,left});
      assert.deepEqual(errors,[]);return;
    }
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
    await enter();assert.equal((await room()).unlocked,false);await snap('start115');
    assert.ok(!requests.some(url=>url.includes('/aquarium-images/')));
    await action('exit');await left();
    await require('./aquarium-editor.cjs')({page,room,enter,left,click,action,save});
    await enter();
    await action('land');assert.equal(await page.locator('[data-land]').count(),1);
    const op=k=>click('[data-op="'+k+'"]'),land=i=>click('[data-land="'+i+'"]'),cell=i=>click('[data-cell="'+i+'"]');
    await op('back');
    await page.mouse.click(640,168);
    assert.equal((await room()).selectedId,4);
    await action('walls');
    for(const name of ['clock','print','sconce','shelf'])await click('[data-add="'+name+'"]');
    await page.locator('.aq-mount input').press('End');await snap('walls115');
    await action('styles');await choice('lagoon');await choice('ice');await snap('colors115');
    await action('preview');await snap('preview115');await action('preview');
    await page.mouse.click(480,110);await action('inside');await snap('catalog115');
    assert.equal(await page.locator('[data-tab=ornaments] img').count(),45);
    const previews=page.locator('#aquarium [data-add] img');
    await previews.evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    assert.equal(await previews.count(),78);
    assert.ok(await previews.evaluateAll(images=>images.every(img=>img.naturalWidth===150&&img.naturalHeight===104&&img.src.includes('/aquarium-images/')&&new URL(img.src).searchParams.has('v'))));
    const initialRequests=requests.filter(url=>url.includes('/aquarium-images/')).length;
    for(let i=0;i<6;i++){await action('sand');await action('ornaments');}
    assert.equal(requests.filter(url=>url.includes('/aquarium-images/')).length,initialRequests);
    assert.equal(await page.evaluate(()=>window.aquariumReads),0);
    console.log('PASS 78 offline previews, repeated category switching, no live canvas readbacks or repeat downloads');
    await action('sand');await choice('coral');
    const level=page.locator('.aq-sand input');
    await level.press('Home');
    for(const i of [0,1,8,9,16,17,24,25]){
      await click('[data-zone="'+i+'"]');await level.press('End');
    }
    await snap('sand115');await action('preview');await snap('landscape115');await action('save');
    const small=(await room()).layout;
    assert.equal(small.objects[0].levels[0],74);assert.equal(small.objects[0].levels[31],2);
    assert.equal(small.objects.length,8);assert.equal(small.objects.at(-1).y,2.4);
    await action('exit');await left();
    await require('./enter-lake.cjs')(page);await click('#settings-toggle');
    async function redeem(){
      await page.locator('#realm-command').fill('land lord');await page.locator('#realm-command').press('Enter');
      return page.innerText('#realm-command-message');
    }
    assert.match(await redeem(),/解锁水族馆/);assert.match(await redeem(),/已兑换/);
    await click('#settings-toggle');await click('#warehouse-toggle');await click('#warehouse-close');await left();
    await enter();assert.equal((await room()).unlocked,true);assert.deepEqual((await room()).layout,small);
    await action('land');await land(1);await cell(0);await op('apply');
    assert.match(await page.innerText('.aq-alert'),/连接/);await cell(0);
    const stroke=async(from,to)=>{
      const cellCentre=async i=>{
        const b=await page.locator('[data-cell="'+i+'"]').boundingBox();
        return [b.x+b.width/2,b.y+b.height/2];
      };
      await page.mouse.move(...await cellCentre(from));await page.mouse.down();
      await page.mouse.move(...await cellCentre(to));await page.mouse.up();
    };
    for(const [from,to] of [[32,30],[42,40],[52,50],[67,68],[77,78]])await stroke(from,to);
    assert.equal(await page.locator('.aq-map [aria-pressed=true]').count(),41);
    await snap('plots115');await op('apply');
    const irregular=(await room()).layout;assert.equal(irregular.mask[30],'1');
    assert.equal((await room()).count,2);await action('edit');await click('[data-add=round]');
    await action('inside');await action('sand');await choice('clay');await level.press('End');await action('ornaments');
    await click('[data-add=bridge]');await action('up');await snap('irregular115');
    await action('save');
    const second=(await room()).layout;await action('exit');await left();await page.reload();await ready();
    await enter();assert.deepEqual((await room()).layout,second);
    await action('land');await land(2);await op('apply');assert.equal((await room()).count,3);
    const water=page.locator('.aq-water input');
    const setWater=async n=>water.fill(String(n));
    const firstTank=async()=>(await room()).layout.objects[0];
    await action('edit');await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});await snap('tanks116');
    for(const type of ['vista','tower','pearl','nano']){
      await click('[data-add="'+type+'"]');
      assert.equal((await firstTank()).type,type);
      assert.equal(await water.inputValue(),'100');
      await setWater(64);await action('undo');assert.equal((await firstTank()).fill,100);
      await action('redo');assert.equal((await firstTank()).fill,64);
      await action('inside');
      if(type==='nano'){
        await click('[data-tier=titan]');await click('[data-add=beacon]');
        assert.equal((await firstTank()).items.length,0);
        assert.match(await page.innerText('#aquarium [role=status]'),/40%/);
        await click('[data-tier=small]');
      }
      await click('[data-add=meadow]');
      if(type==='vista'||type==='tower'){
        for(const kind of ['branch','rock','ruby','arch','ribbon','moss','crystal','fern','wood','jar','meadow','lotus']){
          await click('[data-add="'+kind+'"]');
        }
      }
      await action('preview');await water.press('ArrowRight');
      assert.equal((await firstTank()).fill,65);
      await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
      await snap(type+'116');
      await water.press('Home');assert.equal((await firstTank()).fill,0);
      if(type==='nano')await snap('dry116');
      await action('preview');await action('up');
      if(type!=='nano')await action('remove');
    }
    await action('copy');assert.equal(await water.inputValue(),'0');
    await action('waterView');assert.equal((await room()).mode,'front');
    await setWater(10);assert.match(await page.innerText('.aq-datum'),/底砂/);
    await setWater(38);await page.keyboard.press('Escape');
    assert.equal((await room()).selectedId,2);
    await page.selectOption('.aq-type select','pearl');
    assert.equal(await water.inputValue(),'38');
    await action('undo');assert.equal((await room()).layout.objects[1].type,'nano');
    await click('[data-add=pearl]');await setWater(91);
    await action('save');
    const tanks=(await room()).layout;
    assert.deepEqual(tanks.objects.map(o=>o.fill),[0,38,91]);
    await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,tanks);
    await action('edit');await click('[data-add=nano]');await setWater(17);await action('cancel');
    assert.deepEqual((await room()).layout,tanks);
    console.log('PASS all four tanks, live water height, zero, copy, undo, redo, save, reload and cancel');
    await action('land');assert.equal(await page.locator('[data-land]').count(),3);
    await op('delete');await op('apply');assert.equal((await room()).count,2);
    await action('land');await land(2);await op('apply');assert.equal((await room()).count,3);
    await action('edit');await click('[data-add=ocean]');
    assert.match(await page.innerText('#aquarium [role=status]'),/10.8/);
    assert.equal((await room()).layout.objects.length,0);await action('cancel');
    await action('land');
    const dimension=(name,n)=>page.locator('.aq-dimensions [name='+name+']').fill(String(n));
    await dimension('height',2.9);await op('apply');assert.match(await page.innerText('.aq-alert'),/最低/);
    await dimension('width',36);await dimension('depth',34);await dimension('height',12);
    await op('rectangle');await op('north');await op('west');await op('west');
    await cell(3);await cell(4);await cell(13);await cell(14);
    assert.match(await page.innerText('.aq-info'),/1220/);await snap('land117');await op('apply');
    assert.match(await page.innerText('#aquarium header small'),/36 × 34.*12/);
    await action('edit');
    for(const [type,x,percent] of [['ocean',-6.5,82],['abyss',8.5,76]]){
      await click('[data-add='+type+']');
      const {layout,scale,selectedId}=await room(),o=layout.objects.find(v=>v.id===selectedId);
      assert.equal(o.type,type);
      const b=await page.locator('#aquarium canvas').boundingBox();
      const toPixel=(x,z)=>[b.x+b.width/2+scale*x,b.y+b.height/2+scale*(z+12)];
      await page.mouse.move(...toPixel(o.x,o.z));await page.mouse.down();
      await page.mouse.move(...toPixel(x,-17),{steps:3});await page.mouse.up();
      assert.ok(Math.abs((await room()).layout.objects.at(-1).x-x)<.1);
      await action('waterView');await setWater(percent);
      await snap(type+'117');await action('preview');
      if(type==='ocean'){
        await action('inside');
        const ornament=async()=> (await firstTank()).items.at(-1);
        const scale=page.locator('.aq-size input');
        for(const tier of ['micro','small','medium','large','giant','titan']){
          await click('[data-tier='+tier+']');await click('[data-add=beacon]');
          assert.equal((await ornament()).tier,tier);
          assert.equal((await ornament()).scale,1);
          await scale.press('Home');assert.equal((await ornament()).scale,.4);
          await scale.press('End');await scale.press('ArrowRight');assert.equal((await ornament()).scale,1);
          await action('remove');
        }
        await click('[data-tier=medium]');
        await page.mouse.move(480,336);await page.mouse.wheel(0,-150);
        await page.waitForFunction(()=>worldMap.getState().aquarium.scale>60);
        await page.mouse.down({button:'right'});await page.mouse.move(390,336,{steps:3});await page.mouse.up({button:'right'});
        await click('[data-add=arch]');await click('[data-tier=micro]');await click('[data-add=moss]');
        const [arch,moss]=(await room()).layout.objects[0].items;
        assert.ok(arch.x>1&&arch.x===moss.x&&arch.z===moss.z);
        await page.mouse.click(480,336);assert.equal((await room()).selectedId,moss.id);
        await page.keyboard.press('Digit0');assert.ok((await room()).scale<60);
        await click('[data-tier=titan]');await click('[data-add=beacon]');
        assert.equal((await ornament()).tier,'titan');
        await page.locator('.aq-scroll').evaluate(el=>el.scrollTop=0);await snap('tiers118');
        await action('preview');await snap('titan118');await action('preview');
        console.log('PASS 6 tank-only size tiers, 40–100%, oversized rejection and 9 m lighthouse');
        await action('up');
      }
    }
    await action('save');const large=(await room()).layout;
    await page.mouse.move(640,390);await page.mouse.down();await page.mouse.move(640,305);await page.mouse.up();
    await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});await snap('giants117');
    await action('land');await dimension('height',10);await op('apply');
    assert.match(await page.innerText('.aq-alert'),/10.8/);
    await dimension('height',12);await dimension('width',5);await op('apply');
    assert.match(await page.innerText('.aq-alert'),/边界/);await op('back');
    await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,large);
    console.log('PASS expanded plot, irregular cutout, 12 m ceiling, both giant displays, resize protection and reload');
    await action('land');await land(0);await op('apply');assert.deepEqual((await room()).layout,small);
    await action('exit');await left();
    console.log('PASS land lord, 3 plots, delete/rebuild, irregular outline, wall decor, sand heights, reload');
    await require('./aquarium-collection.cjs')({page,save,saveKey,ready,enter,room,action,click,snap,left,out});
    // Re-run the previous release's free placement suite with its original 10×10 gallery.
    const old=await save();old.slots[0].data.aquarium={displays:[]};
    await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,old]);
    await page.reload();await ready();before=await save();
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
    const startLook=(await room()).position;
    await page.mouse.move(380,400);await page.mouse.down();await page.mouse.move(460,450);await page.mouse.up();
    await page.waitForFunction(yaw=>worldMap.getState().aquarium.position.yaw<yaw-.31,startLook.yaw);
    const look=(await room()).position;
    assert.ok(look.yaw>=startLook.yaw-.321&&Math.abs(look.pitch-startLook.pitch+.2)<.012);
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
    await action('inside');await action('sand');await choice('basalt');await action('ornaments');await add('wood');
    await drag(await item(),.144,-.22);await turn(22);
    const wood=await item();assert.ok(Math.abs(wood.x-.144)<.01&&Math.abs(wood.yaw-.384)<.001);
    await drag(wood,.75,.3,/边缘/);assert.deepEqual(await item(),wood);
    await add('ruby');await drag(await item(),-.49,-.26);await action('copy');
    await drag(await item(),.48,.28);await page.locator('.aq-size input').press('Home');
    assert.equal((await item()).scale,.4);
    await add('rock');await drag(await item(),-.42,.36);
    await add('meadow');await drag(await item(),.071,.36);
    await page.locator('.aq-size input').press('Home');
    await click('[data-tier=small]');await add('moss');await drag(await item(),.617,-.06);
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
    await action('styles');await choice('wood');await choice('warm');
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
    assert.deepEqual((await save()).slots[0].data.aquarium.plots[0],draft);
    await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,draft);await snap('restored');
    await action('edit');await action('styles');await choice('sea');await choice('blue');await action('furniture');await add('pot');await action('cancel');
    assert.deepEqual((await room()).layout,draft);
    await page.keyboard.press('Escape');await left();
    await enter();
    await action('edit');await action('furniture');await add('cube');await drag(await item(),0,2.45);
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
    assert.deepEqual(data.aquarium.plots[0],draft);
    const frames=await page.evaluate(()=>lakeside.getState().frames);
    await enter();await action('edit');await action('styles');await choice('sea');await action('save');
    const after=(await save()).slots[0].data;
    assert.deepEqual(after.inventory,data.inventory);assert.deepEqual(after.discoveries,data.discoveries);
    assert.equal(after.aquarium.plots[0].wall,'sea');
    assert.equal(await page.evaluate(()=>lakeside.getState().frames),frames);
    await action('exit');await left();
    await click('#world-warehouse');await click('#warehouse-close');
    await require('./enter-lake.cjs')(page);
    await click('#warehouse-toggle');await click('#warehouse-close');await left();
    assert.equal((await save()).slots[0].data.aquarium.plots[0].wall,'sea');
    console.log('PASS fishing, cast, warehouse, reentry, inventory and discovery isolation');
    const legacy=await save();
    legacy.slots[0].data.aquarium={wall:'wood',light:'blue',displays:[{tank:'empty'},{tank:'wide',plants:'none',bed:'gravel'},{tank:'round',plants:'ruby'}]};
    await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,legacy]);
    await page.reload();await ready();await enter();
    const migrated=(await room()).layout;
    assert.deepEqual(migrated.objects.map(o=>o.type),['wide','round']);
    assert.equal(migrated.objects[0].bed,'gravel');assert.deepEqual(await save(),legacy);
    await action('edit');await action('styles');await choice('white');await action('save');
    await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,{...migrated,wall:'white'});
    await action('exit');await left();
    await require('./aquarium-sandbox.cjs')({page,save,saveKey,ready,enter,room,action,click,snap,left});
    await require('./aquarium-stones.cjs')({page,save,saveKey,ready,enter,room,action,click,snap,left});
    assert.deepEqual(errors,[]);console.log('PASS legacy layout migration and refresh, no page or shader errors');
  }finally{await browser?.close();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
