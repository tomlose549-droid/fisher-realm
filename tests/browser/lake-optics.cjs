const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/lake',process.env.LAKE_REVIEW_DIR||'trees');
fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.jpg':'image/jpeg','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{
 try{
  const file=path.resolve(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1))||'index.html');
  if(path.relative(root,file).startsWith('..'))return res.writeHead(403).end();
  const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(data);
 }catch{res.writeHead(404).end();}
});
// Observe the game's WebGL allocations without querying the driver on every draw.
// Estimates payload bytes only. Driver overhead, canvas front/back buffers, browser
// compositor, program binaries and CPU-side caches are outside these estimates.
function traceStorage(){
 const gl=WebGL2RenderingContext.prototype;
 const allocations=new Map(),textures=new Map(),buffers=new Map(),formats=new Set();
 let unit=gl.TEXTURE0,rb=null,bytes=0,peak=0;
 const estimate=(kind,obj,size)=>{
   if(!obj)return;
   bytes+=size-(allocations.get(obj)?.size??0);
   peak=Math.max(peak,bytes);
   if(size)allocations.set(obj,{kind,size});else allocations.delete(obj);
 };
 const watch=(name,fn)=>{
   const old=gl[name];
   gl[name]=function(...args){const result=old.apply(this,args);fn(...args);return result;};
 };
 watch('activeTexture',n=>unit=n);
 watch('bindTexture',(target,obj)=>textures.set(unit+':'+target,obj));
 watch('bindBuffer',(target,obj)=>buffers.set(target,obj));
 watch('bindRenderbuffer',(_,obj)=>rb=obj);
 for(const key of ['Texture','Renderbuffer','Buffer'])watch('delete'+key,obj=>estimate(key,obj,0));
 watch('bufferData',(target,data)=>estimate('geometry',buffers.get(target),data?.byteLength??data));
 function pixelBytes(fmt){
   if([gl.RGBA16F,gl.RG32F].includes(fmt))return 8;
   if([gl.RGBA32F].includes(fmt))return 16;
   if([gl.RGBA8,gl.SRGB8_ALPHA8,gl.RG16F,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT32F,gl.DEPTH24_STENCIL8,gl.R32F,gl.RGBA].includes(fmt))return 4;
   if([gl.DEPTH_COMPONENT16,gl.RG8,gl.R16F].includes(fmt))return 2;
   if([gl.R8,0x83f3,0x83f2,0x8c4f,0x8c4e,0x8e8c,0x8e8d,0x8dbd].includes(fmt))return 1;
   if([0x83f0,0x83f1,0x8c4c,0x8c4d,0x8dbb].includes(fmt))return .5;
   formats.add(fmt.toString(16));return 4;
 }
 watch('texImage2D',(target,level,fmt,w,h)=>{
   if(level!==0||typeof w!=='number'||typeof h!=='number')return;
   const cube=target>=gl.TEXTURE_CUBE_MAP_POSITIVE_X&&target<=gl.TEXTURE_CUBE_MAP_NEGATIVE_Z;
   const binding=cube?gl.TEXTURE_CUBE_MAP:target;
   estimate(cube?'cube':'images',textures.get(unit+':'+binding),w*h*pixelBytes(fmt)*(cube?6:1));
 });
 watch('texStorage2D',(target,levels,fmt,w,h)=>{
   const cube=target===gl.TEXTURE_CUBE_MAP,bpp=pixelBytes(fmt);
   let size=0;
   for(let i=0;i<levels;i++)size+=Math.max(1,w>>i)*Math.max(1,h>>i)*bpp;
   estimate(cube?'cube':levels>1?'mipmapped':'otherTextures',textures.get(unit+':'+target),size*(cube?6:1));
 });
 watch('renderbufferStorage',(_,fmt,w,h)=>estimate('renderbuffers',rb,w*h*pixelBytes(fmt)));
 watch('renderbufferStorageMultisample',(_,n,fmt,w,h)=>estimate('renderbuffers',rb,n*w*h*pixelBytes(fmt)));
 window.glBudget=()=>{
   const row={};
   for(const {kind,size} of allocations.values())row[kind]=(row[kind]??0)+size/1048576;
   return {...row,totalMiB:bytes/1048576,peakMiB:peak/1048576,unknownFormats:[...formats]};
 };
 window.resetPeak=()=>{peak=bytes;};
}

// Optional Windows driver counter for the isolated Chromium GPU process.
// It includes Chromium caches and the compositor, so keep it separate from GL counts.
async function driverSample(cdp){
 const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
 const pid=processInfo.find(row=>row.type==='GPU')?.id;
 assert.ok(Number.isInteger(pid));
 const query="(Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage' -ErrorAction SilentlyContinue).CounterSamples | Where-Object { $_.InstanceName -like 'pid_"+pid+"_*' -and $_.Status -eq 0 } | Select-Object -ExpandProperty CookedValue";
 const result=require('node:child_process').execFileSync('powershell.exe',['-NoProfile','-Command',query],{encoding:'utf8',windowsHide:true}).trim();
 assert.ok(result,'Windows did not report dedicated usage');
 return result.split(/\s+/).reduce((sum,n)=>sum+Number(n),0)/1048576;
}

async function film(p,out){
  await p.locator('#settings-toggle').click();
  await p.locator('#realm-command').fill('realm owner');
  await p.locator('#owner-fish').selectOption({label:'孔雀鱼'});
  await p.locator('#owner-fish-form .primary').click();
  await p.waitForFunction(()=>!lakeside.getState().paused);
  await p.evaluate(async()=>{
    await probe.weather('dusk');
    probe.view(0,-.065);
    const stream=document.querySelector('#scene').captureStream(25);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:8000000});
    const data=[];
    recorder.ondataavailable=e=>data.push(e.data);
    window.finishFilm=()=>new Promise(resolve=>{
      recorder.onstop=async()=>{
        stream.getTracks().forEach(track=>track.stop());
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(new Blob(data));
      };
      recorder.stop();
    });
    recorder.start();
  });
  await p.waitForTimeout(1800);
  await p.keyboard.down('ArrowDown');await p.waitForTimeout(420);await p.keyboard.up('ArrowDown');
  await p.waitForTimeout(2200);
  await p.keyboard.down('ArrowUp');await p.waitForTimeout(420);await p.keyboard.up('ArrowUp');
  await p.waitForTimeout(700);
  await p.locator('#scene').focus();await p.keyboard.press('Space');await p.waitForTimeout(1450);
  // Skip only the wait to bite. Reel and scoop use the game's normal frame clock.
  await p.evaluate(()=>{
    const f=lakeside.getState().fishing;
    window.skip=f.rods[0].biteAt-f.time+.01;
  });
  const button=p.locator('[data-rod-slot="0"]');
  await button.waitFor({state:'visible'});await p.waitForTimeout(420);await button.click();
  await p.mouse.move(720,405);
  const aim=await p.evaluate(()=>lakeside.getState().fishing);
  await p.mouse.move(720+Math.atan2(Math.sin(aim.rodYaw-aim.fishYaw),Math.cos(aim.rodYaw-aim.fishYaw))/.006,405);
  await p.mouse.down();
  await p.waitForTimeout(1150);
  await p.screenshot({path:path.join(out,'reeling.png')});
  for(let i=0;i<250;i++){
    const f=await p.evaluate(()=>lakeside.getState().fishing);
    if(f.state!=='fighting')break;
    const diff=f.rodYaw-f.fishYaw;
    const dx=Math.atan2(Math.sin(diff),Math.cos(diff))/.006;
    if(Math.abs(dx)>1)await p.locator('#scene').dispatchEvent('pointermove',{pointerType:'mouse',movementX:dx,buttons:1});
    await p.waitForTimeout(70);
  }
  await p.mouse.up();
  console.log(await p.evaluate(()=>{const f=lakeside.getState().fishing;return [f.state,f.failure,f.distance,f.fishName]}));
  await p.locator('#net-spot').click({timeout:4000});await p.waitForTimeout(950);
  if(await p.evaluate(()=>lakeside.getState().fishing.state==='net-struggling'))await p.mouse.click(720,405);
  await p.waitForTimeout(900);
  const bytes=await p.evaluate(()=>window.finishFilm());
  fs.writeFileSync(path.join(out,'lake.webm'),Buffer.from(bytes,'base64'));
}

(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  const mode=process.argv[2]||'proof';
  const classic=['classic','classic-day','classic-sample','classic-release'].includes(mode);
  const release=mode==='release'||mode==='classic-release';
  const sample=mode==='sample'||mode==='classic-sample',perf=sample||mode==='perf';
  const quick=mode==='preview'||mode==='survey'||mode==='shore'||mode==='crown-day';
  const p=await browser.newPage({viewport:perf||mode==='budget'?{width:1920,height:1080}:release?{width:960,height:540}:{width:1440,height:810}});
  const errors=[];
  p.on('pageerror',e=>{if(errors.length<4)console.error(e);errors.push(e.message);});
  p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon')){if(errors.length<4)console.error(m.text());errors.push(m.text());}else if(m.type()==='warning'&&/Error|INVALID|WebGL:/.test(m.text())&&errors.length<3)console.log(m.text());});
  p.on('dialog',d=>d.accept());
  const heavy=[];
  if(classic)p.on('request',r=>{if(/\.(?:glb|ktx2|hdr)(?:\?|$)/.test(r.url()))heavy.push(r.url());});
  await p.addInitScript(quality=>localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({version:1,quality,maxFps:25,automatic:false})),classic?'low':'high');
  await p.route('**/main.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'main.js'),'utf8').replace('frame++;sampleFrames++;','frame++;sampleFrames++;window.probe.samples?.push(now);').replace('window.lakeside={',`window.rendererCodes=()=>renderer.info.programs.map(p=>[p.name,p.usedTimes,p.cacheKey.slice(0,110)]);window.probe={
    view(a,b){yaw=targetYaw=a;pitch=targetPitch=b;},
    async weather(id){await map.setWeather(id);showWeather();dismissWelcome();},
    pass(){return renderMetrics.last;},
    gpu(){return {...window.counts,...renderer.info.memory,programs:renderer.info.programs.length,roots:scene.children.length,rigs:scene.getObjectsByProperty('name','lake-tackle').length};},
    device(){const gl=renderer.getContext();return [gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),gl.drawingBufferWidth,gl.drawingBufferHeight];}
  };window.lakeside={`)}));
  if(mode==='budget')await p.addInitScript(traceStorage);
  if(release)await p.addInitScript(()=>{
   window.counts={};
   const proto=WebGL2RenderingContext.prototype;
   for(const kind of ['Texture','Framebuffer','Renderbuffer','Program','Buffer','VertexArray']){
     const active=new Set();
     for(const action of ['create','delete']){
       const key=action+kind,fn=proto[key];
       proto[key]=function(...args){
         const obj=fn.apply(this,args);
         if(action==='create')active.add(obj);else active.delete(args[0]);
         counts[kind]=active.size;return obj;
       };
     }
   }
  });
  if(mode==='film'){
   await p.addInitScript(()=>window.skip=0);
   await p.route('**/game-time.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'game-time.js'),'utf8').replace('performance.now()/1000','performance.now()/1000+window.skip').replace('now(raw=this.raw()){','now(raw=this.raw()){raw=this.raw();')}));
  }
  if(process.env.LAKE_WEATHER)await p.route('**/weather-rules.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'weather-rules.js'),'utf8').replace(/export function weatherUnit\(\)\{[^}]+\}/,'export function weatherUnit(){return '+Number(process.env.LAKE_WEATHER)+';}')}));
  const mapId=process.env.REALISTIC_MAP_ID,amazon=mapId?.startsWith('amazon-'),cave=mapId==='sac-actun',island=mapId==='indian-island',port=mapId==='bynoe-harbour',targeted=amazon||cave||island||port;
  if(amazon||cave)await p.addInitScript(progress=>localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({
    version:1,items:[],storage:{version:1,coins:3000,quests:{version:1,mainCompleted:0,counts:[0,0],side1Done:false,shop:progress}}
  })),require('./progression-fixture.cjs').mapProgress);
  await p.goto('http://127.0.0.1:'+server.address().port+'/');
  if(island&&mode==='proof'){
    await p.waitForFunction(()=>window.worldMap?.getState().ready);
    const port=p.locator('#world-bynoe-point'),point=p.locator('#world-indian-island-point');
    for(const width of [960,1440]){
      await p.setViewportSize({width,height:width*9/16});
      for(const button of ['#world-zoom-in','#world-zoom-out']){
        await p.locator(button).click();
        const a=await port.boundingBox(),b=await point.boundingBox();
        assert.ok(b.x+b.width<=a.x||b.y+b.height<=a.y);
        for(const marker of [port,point]){
          await marker.click();
          assert.equal(await p.evaluate(()=>worldMap.getState().selectedMap),await marker.getAttribute('data-map-id'));
          assert.equal(await p.locator('#world-entry-fee').textContent(),'免费入场');
          await p.waitForFunction(()=>document.querySelector('#world-preview-image').naturalWidth>0);
          assert.equal(await p.evaluate(()=>worldMap.getState().gameLoaded),false);
          if(width===1440&&marker===point)await p.screenshot({path:path.join(out,'map.png')});
          await p.locator('#world-preview-close').click();
        }
      }
    }
  }
  const enter=async(id=mapId)=>{
    if(!targeted)return require('./enter-lake.cjs')(p);
    await p.waitForFunction(()=>window.worldMap?.getState().ready);
    const marker=p.locator('[data-map-id="'+id+'"]');
    if(await p.evaluate(id=>worldMap.getState().selectedMap!==id,id))await marker.click();
    await marker.click();
    await require('./finish-workbench.cjs')(p);
    await p.waitForFunction(id=>window.lakeside?.getState().scene===id&&lakeside.getState().screen==='lake',id);
  };
  await enter();
  const state=()=>p.evaluate(()=>lakeside.getState());
  if(island||port)assert.equal((await state()).storage.coins,0);
  const gpu=()=>p.evaluate(()=>probe.gpu());
  const weather=id=>p.evaluate(id=>probe.weather(id),id);
  const quality=q=>p.evaluate(q=>lakeside.setQuality(q),q);
  const device=await p.evaluate(()=>probe.device());
  console.log(browser.version(),device,(await state()).quality,await gpu());
  if(classic)assert.equal((await state()).map.presentation.backend,'classic');
  else assert.equal((await state()).map.lakeFilm,true);
  const report={device,chrome:browser.version(),rows:[]};
  const save=()=>fs.writeFileSync(path.join(out,mode+'.json'),JSON.stringify(report,null,2));
  if(mode==='switch'){
    console.log('initial',(await state()).map.weather.id);
    for(const id of ['day','rain','day','night','day','dusk','day']){
      await weather(id);await p.waitForTimeout(450);
      const name=process.env.LAKE_WEATHER+'-'+report.rows.length+'-'+id;
      const error=await p.evaluate(()=>document.querySelector('#scene').getContext('webgl2').getError());
      console.log(name,error);assert.equal(error,0,name);
      report.rows.push({name,error});save();
      await p.screenshot({path:path.join(out,name+'.png')});
    }
  }else if(mode==='budget'){
   for(const tier of ['high','medium']){
     await quality(tier);
     if(tier==='medium')await p.evaluate(()=>resetPeak());
     for(const id of ['day','night','rain','dusk']){
       await weather(id);await p.waitForTimeout(500);
       const row=await p.evaluate(()=>glBudget());
       report.rows.push({tier,id,...row});save();
       console.log(tier,id,row.totalMiB,row.peakMiB,row.unknownFormats);
     }
   }
   await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-dialog').waitFor();
   report.shared=await p.evaluate(()=>glBudget());save();
  }else if(mode==='film')await film(p,out);
  else if(release){
   // Weather can finish loading before the renderer has drawn the shared rod
   // with that lighting. Include a reflection interval in the warm-up.
   const drawWeather=async id=>{
     await weather(id);
     const start=(await state()).frames;
     await p.waitForFunction(start=>lakeside.getState().frames>=start+8,start);
   };
   for(const q of classic?['low']:['medium','high']){
     await quality(q);
     for(const id of ['day','night','rain','dusk'])await drawWeather(id);
   }
   const cdp=process.env.LAKE_GPU_COUNTER==='1'?await browser.newBrowserCDPSession():null;
   if(cdp)report.dedicatedMiB=[];
   let baseline;
   for(let i=0;i<11;i++){
     if(i)await enter();
     await drawWeather(['rain','night','day','dusk'][i%4]);
     if(!classic&&i%3===1)await quality('medium');
     assert.equal((await gpu()).rigs,classic?0:1);
     await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-dialog').waitFor();
     await p.locator('#warehouse-close').click();
     if(cdp){
       await p.waitForTimeout(1500);
       report.dedicatedMiB.push(await driverSample(cdp));
     }
     const row=await gpu();report.rows.push(row);save();console.log(i,row);
     assert.equal(row.rigs,0);assert.equal((await state()).mapSession.liveMaps,0);
     report.keys=await p.evaluate(()=>rendererCodes());
     (report.exitPrograms??=[]).push(report.keys);
     save();
     if(i===0)baseline=row;
   }
   for(const row of report.rows.slice(1))assert.deepEqual(row,baseline);
  }else{
   for(const tier of classic?['low']:quick?['high']:(island||port)&&!perf&&mode!=='crowns'?['high','medium','low']:['high','medium']){
    await quality(tier);
    for(const id of mode==='classic-day'||mode==='survey'||mode==='shore'||mode==='crown-day'?['day']:quick?['day','dusk']:['day','dusk','night','rain']){
     await weather(id);
     assert.equal((await state()).map.weather.id,id);
     if(perf){
      await p.waitForTimeout(sample?3000:15000);
      await p.evaluate(()=>probe.samples=[]);
      const before=await state(),start=Date.now();
      await p.waitForTimeout(sample?10000:60000);const after=await state();
      const fps=(after.frames-before.frames)*1000/(Date.now()-start);
      const stats=async cap=>{
       const times=await p.evaluate(()=>probe.samples);
       const durations=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>b-a);
       const tail=durations.slice(0,Math.ceil(durations.length*.01));
       const fps=1000*durations.length/(times.at(-1)-times[0]);
       const low=1000*tail.length/tail.reduce((a,b)=>a+b,0);
       const current=await state();assert.equal(current.targetFps,cap);
       report.rows.push({tier,id,cap,fps,low,p95:durations[Math.floor(durations.length*.05)],metrics:current.renderMetrics,scale:current.adaptiveScale});
       console.log(tier,id,cap,fps,low);save();
      };
      assert.ok(fps>0);
      await stats(25);
      if(id==='day')for(const cap of [50,100,25]){
       await p.evaluate(cap=>{const f=document.querySelector('#max-fps');f.value=cap;f.dispatchEvent(new Event('change'));},cap);
       if(cap===25)break;
       await p.waitForTimeout(2500);await p.evaluate(()=>probe.samples=[]);await p.waitForTimeout(10000);await stats(cap);
      }
      continue;
     }
     const views=[['horizon',0,-.065],['shallows',0,-.285],['bank',-.64,-.19],['inlet',1.26,-.06],['grove',2.72,.13]];
     if(mode==='survey'||mode==='grass')views.push(['foot',0,-.94],['right',-1.34,-.29],
       ['left',.88,-.44],['west',1.98,-.4],['rear',3.14,-.32],['east',-2.16,-.38]);
     if(!targeted&&(mode==='crown-day'||mode==='crowns'))views.splice(0,views.length,
       ['horizon',0,-.065],['inlet',1.26,-.06],['grove',2.72,.13],['oak',2.04,.47],
       ['cypress',-2.15,.49],['willow',2.83,.61],['bush',-2.71,-.09],['east',-1.38,.035],
       ['canopy',-2.39,.94],['bank',-.64,-.19]);
     if(island){
       views[0]=['horizon',0,-.002];
       if(classic)views.push(['rear',3.14,-.19]);
       if(classic||mode==='shore'||mode==='proof'||mode==='crowns'){
         for(const side of [-1,1]){
           const label=side===1?'left':'right';
           views.push([label+'-trees',side*.84,.29]);
           if(classic||mode==='shore'||mode==='crowns')views.push([label+'-crown',side*1.02,.62],[label+'-roots',side*.96,-.17]);
         }
       }
     }
     if(port)views.splice(0,views.length,['horizon',.68,-.18],['spawn',.68,-.38],['bend',.63,.012],['roots',.06,-.29],['crown',-.34,.46],['rear',-2.57,.09],['upstream',2.18,-.04],['shallows',1.17,-.61]);
     if(amazon){
       const forest=mapId==='amazon-flooded-forest';
       views.splice(0,views.length,['horizon',forest?-.30:-.6844,forest?-.14:.0447],
         ['shallows',-1.18,-.43],['bank',-.065,-.24],['inlet',-2.49,-.04],['grove',.94,.15],
         ['foot',-1.03,-1.16],['right',-1.67,-.09],['left',.49,-.47],['west',1.66,-.51],
         ['rear',3.14,-.32],['east',-2.05,-.49]);
       if(mode==='crowns'||mode==='crown-day')views.push(
         ['canopy',1.61,.81],['palms',forest?.21:2.7,.09],['vines',.84,.39],['treeline',-1.09,.25]);
     }
     if(cave)views.splice(0,views.length,['horizon',-.45,.015],['shallows',-.84,-.39],
       ['foot',-1.23,-1.06],['ledge',-.16,-.51],['lamp',.65,-.18],['roots',-.59,-.08],
       ['opening',-.64,.32],['vault',-.48,.99],['left',.19,.06],['right',-1.57,.03],['rear',2.78,.04]);
     for(const [label,a,b] of views){
       await p.evaluate(([a,b])=>probe.view(a,b),[a,b]);
       await p.waitForTimeout(targeted?300:650);
       if(targeted&&tier==='high'&&id==='day'&&label==='horizon'){
         if(island){
           const hide=await p.addStyleTag({content:'body *:not(#scene){visibility:hidden!important} #scene{visibility:visible!important}'});
           const session=await p.context().newCDPSession(p);
           const capture=await session.send('Page.captureScreenshot',{format:'webp',quality:89});
           fs.writeFileSync(path.join(out,'island.webp'),Buffer.from(capture.data,'base64'));
           await session.detach();await hide.evaluate(e=>e.remove());
         }
         await p.screenshot({path:path.join(out,'world-preview.png'),style:'body *:not(#scene){visibility:hidden!important} #scene{visibility:visible!important}'});
       }
       const name=tier+'-'+id+'-'+label;
       await p.screenshot({path:path.join(out,name+'.png'),timeout:20000});
       assert.equal(await p.evaluate(()=>document.querySelector('#scene').getContext('webgl2').getError()),0,name);
       const s=await state();report.rows.push({name,passes:await p.evaluate(()=>probe.pass()),triangles:s.triangles,calls:s.drawCalls,metrics:s.renderMetrics,gpu:await gpu()});save();
       console.log(name,s.measuredFps,s.triangles,s.drawCalls);
     }
    }
   }
  }
  if(classic)assert.deepEqual(heavy,[]);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
