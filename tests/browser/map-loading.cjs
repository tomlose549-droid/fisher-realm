// Loopback only. Isolated player, real map activation, no cloud login or live API.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/loading');
const mime={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav'};
const requests=[],errors=[],staticMap=name=>/^(map-assets\/(?!weather\/)|vendor\/addons\/libs\/basis\/)/.test(name);
const baseline=process.env.LOADING_BASELINE;
const previous=new Map();
if(baseline){
  const git=(...args)=>require('node:child_process').execFileSync('git',args,{cwd:root});
  for(const file of git('diff','--name-only','--diff-filter=M',baseline).toString().trim().split('\n')){
    if(/\.(js|css|json)$/.test(file))previous.set(file,git('show',baseline+':'+file));
  }
}
const rounds=Number(process.env.LOADING_ROUNDS||1);
let delay=160,failures=0,failPath='';
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(!url.pathname.startsWith('/game/'))return res.writeHead(404).end();
  const name=url.pathname.slice(6)||'index.html',file=path.resolve(root,name);
  if(path.relative(root,file).startsWith('..')||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
  const data=previous.get(name)??fs.readFileSync(file);
  const failed=name===failPath&&failures>0;
  if(failed)failures--;
  requests.push({name,bytes:failed?0:data.length,failed});
  setTimeout(()=>{
    if(res.destroyed)return;
    if(failed)return res.writeHead(503).end();
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
  },staticMap(name)?delay:0);
});
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/game/';
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  try{
    for(let round=1;round<=rounds;round++){
    const p=await browser.newPage({viewport:{width:1366,height:768}});
    p.setDefaultTimeout(65000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(/Shader Error|GL_INVALID/.test(m.text()))errors.push(m.text());});
    await p.addInitScript(progress=>{
      if(!localStorage.getItem('fisher-realm-save-slots-v1'))localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[{id:'1',name:'罗非鱼',x:0,y:0}],storage:{version:1,coins:1000,quests:{version:1,mainCompleted:0,counts:[0,0],side1Done:false,shop:progress}}}));
      localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality:'high',automatic:false}));
    },require('./progression-fixture.cjs').mapProgress);
    const marker=id=>p.locator('[data-map-id="'+id+'"]');
    const state=()=>p.evaluate(()=>lakeside.getState());
    const ready=async()=>{
      await p.goto(url);
      await p.waitForFunction(()=>window.worldMap?.getState().ready&&!document.querySelector('#world-lake-point').disabled);
      if(!baseline)await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
      await p.waitForTimeout(950);
      assert.equal(await p.evaluate(()=>!!window.lakeside),false);
    };
    const results=[];requests.length=0;
    const enter=async(id,label,coins)=>{
      const start=Date.now();
      await marker(id).click();
      assert.equal(await p.evaluate(()=>worldMap.getState().busy),false);
      await marker(id).click();
      await p.waitForFunction(()=>window.lakeside?.getState().screen==='lake'||!worldMap.getState().busy);
      const ms=Date.now()-start,s=await state();
      assert.equal(s.scene,id);
      assert.equal(s.storage.coins,coins);
      if(id!=='amazon-flooded-forest')assert.equal(s.map.presentation.backend,'realistic');
      const list=requests.filter(r=>staticMap(r.name));
      const stats={label,id,ms,requests:list.length,bytes:list.reduce((n,r)=>n+r.bytes,0),renderLibs:requests.filter(r=>r.name.startsWith('vendor/three.')).length};
      if(!baseline){
        assert.equal(await p.locator('#arrival-meter').getAttribute('value'),'100');
        assert.equal(list.length,new Set(list.map(r=>r.name)).size+list.filter(r=>r.failed).length);
        stats.reuse=await p.locator('#arrival-reuse').textContent();
      }
      if(label==='switch-retry')assert.equal(list.filter(r=>r.name===failPath).length,2);
      console.log(stats);results.push(stats);requests.length=0;
    };
    const back=async()=>{
      await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-close').click();
      await p.waitForFunction(()=>worldMap.getState().screen==='world');
    };
    await ready();
    assert.equal(requests.filter(r=>r.name.startsWith('map-assets/')).length,0);
    await enter('bynoe-harbour','cold',1000);
    await ready();
    await enter('bynoe-harbour','reload',1000);
    if(!baseline){
      assert.equal(results[1].requests,0);
      assert.equal(results[1].renderLibs,0);
    }
    if(!baseline&&round===rounds){
      await back();
      delay=850;
      const point=marker('sac-actun');
      await point.hover();await p.waitForTimeout(650);
      assert.ok(requests.some(r=>r.name==='map-assets/sac-actun/manifest.json'));
      await point.click();await point.click();
      await p.locator('#arrival-back').waitFor();
      assert.ok(Number(await p.locator('#arrival-meter').getAttribute('value'))<100);
      await p.waitForTimeout(320);
      await p.screenshot({path:path.join(out,'arrival.png')});
      await p.locator('#arrival-back').click();
      await p.waitForFunction(()=>!worldMap.getState().busy);
      assert.equal((await state()).storage.coins,1000);
      assert.equal((await state()).mapSession.liveMaps,0);
      assert.equal((await state()).quality,'high');
      requests.length=0;delay=160;failPath='map-assets/amazon-confluence/manifest.json';failures=1;
      await enter('amazon-confluence','switch-retry',972);
      assert.ok(results.at(-1).requests<20);
      assert.equal(failures,0);
      await back();
      await enter('summer-pond','switch',972);
      await back();
      await enter('sac-actun','retry-after-cancel',885);
      await back();
      await enter('amazon-flooded-forest','classic',842);
      assert.equal(results.at(-1).requests,0);
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,(baseline?'baseline':'results')+round+'.json'),JSON.stringify({results,errors},null,2));
    await p.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
