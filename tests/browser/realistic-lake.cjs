const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),out=path.join(root,process.env.REALISTIC_MAP_ID==='indian-island'?'.qa/realistic-island':process.env.REALISTIC_MAP_ID==='amazon-flooded-forest'?'.qa/realistic-forest':process.env.REALISTIC_MAP_ID==='bynoe-harbour'?'.qa/realistic-bynoe':process.env.REALISTIC_MAP_ID==='sac-actun'?'.qa/realistic-cave':process.env.REALISTIC_MAP_ID==='amazon-confluence'?'.qa/realistic-amazon':'.qa/realistic-lake'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
const server=http.createServer((q,r)=>{try{const f=path.resolve(root,decodeURIComponent(new URL(q.url,'http://localhost').pathname.slice(1))||'index.html');if(path.relative(root,f).startsWith('..'))return r.writeHead(403).end();r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f));}catch{r.writeHead(404).end();}});
(async()=>{let b;try{await new Promise(r=>server.listen(0,'127.0.0.1',r));b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await p.addInitScript(progress=>{window.rodTime=100;window.rodUnit=null;const random=Math.random;window.renderUuidRandom=random;Math.random=()=>window.rodUnit===null?random():window.rodUnit;if(!localStorage.getItem('fisher-realm-save-slots-v1'))localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[{id:'1',name:'2号亮片',quantity:10,x:0,y:0}],storage:{version:1,coins:1000,quests:{version:1,mainCompleted:0,counts:[0,0],side1Done:false,shop:progress},equipment:{line:{id:'2',name:'1号鱼线',lineWear:20},reel:null}}}));},require('./progression-fixture.cjs').mapProgress);
 await require('./render-rng-fixture.cjs')(p);
 // Keep the renderer's shared sky and shadow caches consistent across runs.
 if(['sac-actun','indian-island','bynoe-harbour'].includes(process.env.REALISTIC_MAP_ID)){
   await p.route('**/weather-rules.js*',r=>r.fulfill({contentType:'text/javascript',
     body:fs.readFileSync(path.join(root,'weather-rules.js'),'utf8').replace(/export function weatherUnit\(\)\{[^}]+\}/,'export function weatherUnit(){return .2;}')}));
 }
 await p.route('**/game-time.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'game-time.js'),'utf8').replace('performance.now()/1000','globalThis.rodTime').replace('now(raw=this.raw()){','now(raw=this.raw()){raw=this.raw();')}));
 const bynoe=process.env.REALISTIC_MAP_ID==='bynoe-harbour';
 const island=process.env.REALISTIC_MAP_ID==='indian-island';
 const firstFish=island?'短鳍蝙蝠鱼':bynoe?'黑棘鲷':'罗非鱼';
 // Only isolate two fight targets for input/net acceptance. Production fish metadata remains unchanged.
 await p.route('**/fish-data.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'fish-data.js'),'utf8').split('\n').map(line=>{if(!line.includes(island?'"id":"SHORTFIN_BATFISH"':bynoe?'"id":"BLACK_BREAM"':'"id":"TILAPIA"')&&!line.includes('"id":"GOLDEN_AROWANA"'))return line;const f=JSON.parse(line.trim().replace(/,$/,''));Object.assign(f,{strength:{amount:.001,interval:10},speed:.01,stamina:.01});return JSON.stringify(f)+',';}).join('\n')}));
 const state=()=>p.evaluate(()=>window.lakeside.getState()),disk=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('fisher-realm-save-slots-v1')));
 async function tick(s){const frame=await p.evaluate(s=>{window.rodTime+=s;return window.lakeside.getState().frames;},s);await p.waitForFunction(f=>window.lakeside.getState().frames>f,frame);}
 async function cast(){await p.locator('#scene').focus();await p.keyboard.press('Space');await tick(.9);}
 async function waitBite(slot){const s=await state(),r=s.fishing.rods.find(r=>r.slot===slot);const now=(await state()).fishing.time;await tick(Math.max(0,r.biteAt-now)+.01);await p.locator('[data-rod-slot="'+slot+'"]').waitFor({state:'visible'});}
 async function choose(slot){const box=await p.locator('[data-rod-slot="'+slot+'"]').boundingBox();assert.ok(box);await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.waitForFunction(()=>window.lakeside.getState().fishing.state==='fighting');assert.equal((await state()).fishing.reeling,true);await p.mouse.up();assert.equal((await state()).fishing.reeling,false);}
 async function reelToNet(closeup=false){await p.mouse.move(720,500);const aim=await state();const dx=Math.atan2(Math.sin(aim.fishing.rodYaw-aim.fishing.fishYaw),Math.cos(aim.fishing.rodYaw-aim.fishing.fishYaw))/.006;await p.mouse.move(720+dx,500);await p.mouse.down();if(closeup){await tick(2.6);for(let i=0;i<6;i++)await tick(.2);await tick(.1);await capture('close-trail');await tick(2.1);}else await tick(6);await p.mouse.up();const after=await state();console.log(JSON.stringify({checkpoint:'after-reel',paused:after.paused,time:after.fishing.time,state:after.fishing.state,distance:after.fishing.distance,phase:after.fishing.fishPhase,reeling:after.fishing.reeling,fish:after.fishing.fishName,net:after.fishing.net,reason:after.fishing.failure}));await p.waitForFunction(()=>window.lakeside.getState().fishing.state==='net-ready');await p.locator('#net-spot').waitFor({state:'visible'});}
 async function owner(name){await p.locator('#scene').focus();if(await p.locator('#settings-panel').isHidden())await p.locator('#settings-toggle').click();await p.locator('#realm-command').fill('realm owner');await p.locator('#owner-fish').selectOption({label:name});await p.locator('#owner-fish-form .primary').click();await p.waitForFunction(()=>!window.lakeside.getState().paused);}
 async function capture(name){
   const frames=(await state()).frames;
   await p.waitForFunction(f=>window.lakeside.getState().frames>=f+3,frames);
   await p.screenshot({path:path.join(out,name+'.png')});
 }
 const preserved=[];
 async function keepFishing(label,tiers){const before=await state(),saved=JSON.stringify(await disk()),session=before.mapSession;for(const tier of tiers){await p.evaluate(tier=>{window.renderTask=window.lakeside.setQuality(tier);window.rodTime+=31;},tier);await p.evaluate(()=>window.renderTask);const after=await state();assert.equal(after.quality,tier);assert.equal(after.renderBusy,false);await capture(label+'-'+tier);const visuals=(await state()).fishing.visuals;assert.equal(visuals.detailedNet,tier!=='low');assert.equal(visuals.waves.detailed,tier!=='low');assert.equal(after.fishing.state,before.fishing.state);assert.deepEqual(after.fishing.rods.map(r=>({slot:r.slot,id:r.id,castAt:r.castAt,biteAt:r.biteAt})),before.fishing.rods.map(r=>({slot:r.slot,id:r.id,castAt:r.castAt,biteAt:r.biteAt})));for(const field of ['distance','fishStamina','durability','rodYaw','fishYaw'])assert.ok(Math.abs(after.fishing[field]-before.fishing[field])<1e-6,field);assert.deepEqual(after.fishing.net,before.fishing.net);assert.deepEqual(after.fishing.ownerMode,before.fishing.ownerMode);assert.equal(JSON.stringify(await disk()),saved);assert.equal(after.mapSession.created,session.created);assert.equal(after.mapSession.released,session.released);assert.equal(after.mapSession.liveFishing,1);assert.equal(after.mapSession.liveMaps,1);assert.equal(after.rodFollowsCamera,true);if(process.env.REALISTIC_MAP_ID==='sac-actun'&&tier!=='low'){assert.equal(after.map.centralTree,true);assert.equal(after.map.treeForm,'banyan');assert.equal(after.map.landmarks.includes('submerged-wood'),false);assert.equal(after.map.treeHeight,42);assert.equal(after.map.leafLayers,5);assert.equal(after.map.aerialRoots,12);assert.equal(after.map.skylightBeams,3);assert.equal(after.map.treeCount,1);assert.deepEqual(after.map.treePosition,[4,0,-25]);assert.equal(after.map.rootCount,15);assert.equal(after.map.hangingRoots,10);assert.equal(after.map.submergedBoulders,56);assert.ok(after.map.submergedGrassTop<0);assert.equal(after.map.decorationColliders,0);}}preserved.push(label);}
 fs.mkdirSync(out,{recursive:true});await p.goto('http://127.0.0.1:'+server.address().port+'/');if(process.env.REALISTIC_MAP_ID&&process.env.REALISTIC_MAP_ID!=='summer-pond'){await p.waitForFunction(()=>window.worldMap?.getState().ready);await p.locator('[data-map-id="'+process.env.REALISTIC_MAP_ID+'"]').click();await p.locator('[data-map-id="'+process.env.REALISTIC_MAP_ID+'"]').click();await require('./finish-workbench.cjs')(p);await p.waitForFunction(()=>window.lakeside?.getState().screen==='lake');}else await require('./enter-lake.cjs')(p);await p.evaluate(()=>window.rodUnit=0);assert.equal((await state()).fishing.state,'idle');
 if(process.env.REALISTIC_MAP_ID==='indian-island'){
   await p.locator('#shop-toggle').click();
   await p.locator('#shop-refit-tab').click();
   assert.equal(await p.locator('.refit-waters [aria-pressed="true"]').textContent(),'海水');
   await p.locator('.refit-waters [data-water="fresh"]').click();
   await p.locator('#shop-close').click();
   await p.waitForFunction(()=>!window.lakeside.getState().paused);
   // Look down both sightlines from the original station at a fixed yaw.
   for(const tier of ['low','medium','high']){
     await p.evaluate(tier=>lakeside.setQuality(tier),tier);
     for(const [dx,yaw,name] of [[-240,.72,'west'],[480,-.72,'east'],[-240,0,'front']]){
       await p.mouse.move(720,480);await p.mouse.down({button:'right'});
       await p.mouse.move(720+dx,480);await p.mouse.up({button:'right'});
       await p.waitForFunction(yaw=>Math.abs(lakeside.getState().yaw-yaw)<.001,yaw);
       if(yaw)await capture('coast-'+name+'-'+tier);
     }
   }
 }
 await capture('shore');
 await cast();await capture('landing');
 for(let i=1;i<3;i++)await cast();let s=await state();assert.equal(s.fishing.rods.length,3);assert.equal(s.fishing.visuals.groundRodCount,3);assert.equal(s.storage.equipment.line.lineWear,20);assert.equal(s.storage.pendingCast,null);assert.equal(s.inventory.items[0].quantity,9);assert.ok(s.fishing.rods.every(r=>Math.abs(r.distance-23)<1e-8));
 await p.keyboard.press('Space');assert.equal((await state()).fishing.rods.length,3);await p.screenshot({path:path.join(out,'three-waiting-rods.png')});
 await keepFishing('three-waiting-rods',['low','medium','high']);await p.locator('#backpack-toggle').click();const before=(await state()).fishing.rods.map(r=>r.hookDeadline);await p.evaluate(()=>window.rodTime+=30);await new Promise(r=>setTimeout(r,100));assert.deepEqual((await state()).fishing.rods.map(r=>r.hookDeadline),before);assert.equal((await state()).fishing.state,'waiting');await p.locator('#inventory-close').click();await p.waitForFunction(()=>!window.lakeside.getState().paused);
 // GameTime removes paused raw time, so wait using the first rod's visible remaining logical schedule.
 s=await state();const logicalNow=s.fishing.time;await tick(s.fishing.rods[0].hookDeadline-logicalNow+.01);s=await state();assert.equal(s.fishing.rods.length,2);assert.equal(s.inventory.items[0].quantity,9);assert.equal(s.storage.equipment.line.lineWear,20);const otherTimes=s.fishing.rods.map(r=>r.biteAt);await p.locator('#scene').focus();await p.keyboard.press('Space');await tick(.81);s=await state();assert.equal(s.inventory.items[0].quantity,8);assert.equal(s.fishing.rods.length,3);assert.deepEqual(s.fishing.rods.filter(r=>r.slot!==0).map(r=>r.biteAt),otherTimes);
 // The second rod is still within its independent 3.7-second window after the replacement flight.
 await p.keyboard.press('KeyH');assert.equal((await state()).fishing.state,'bite');await choose(1);await tick(.18);await capture('hook');s=await state();assert.equal(s.fishing.rods.length,0);assert.equal(s.fishing.visuals.groundRodCount,0);assert.ok(s.storage.pendingCast);assert.equal(s.storage.equipment.line.lineWear,20);
 await p.mouse.move(720,500);await p.mouse.down({button:'right'});await p.mouse.down({button:'left'});assert.equal((await state()).fishing.reeling,true);await p.mouse.up({button:'left'});assert.equal((await state()).fishing.reeling,false);await p.mouse.down({button:'left'});await p.mouse.move(725,500);assert.equal((await state()).fishing.reeling,true);await p.mouse.up({button:'left'});await p.mouse.up({button:'right'});
 await keepFishing('fighting',['medium','low','high']);await reelToNet(true);s=await state();assert.equal(s.inventory.items.filter(i=>i.name===firstFish).length,0);assert.equal(s.fishing.catches,0);assert.equal(s.fishing.visuals.netVisible,true);assert.equal(s.fishing.visuals.bubblesVisible,true);assert.equal(s.fishing.visuals.lineVisible,false);assert.equal(s.fishing.visuals.fishModelCount,0);assert.equal(await p.locator('#catch-notice').isVisible(),false);
 await keepFishing('net-ready',['low','medium','high']);await p.locator('#backpack-toggle').click();await p.evaluate(()=>window.rodTime+=20);await new Promise(r=>setTimeout(r,100));assert.equal((await state()).fishing.state,'net-ready');await p.locator('#inventory-close').click();await p.waitForFunction(()=>!window.lakeside.getState().paused);await p.evaluate(()=>window.rodUnit=.8);await p.locator('#net-spot').click();await tick(.3);assert.ok(Math.abs((await state()).fishing.visuals.netRoll)>.5);await p.screenshot({path:path.join(out,'right-side-net-scoop.png')});await tick(.41);s=await state();assert.equal(s.fishing.state,'caught');assert.equal(s.fishing.catches,1);assert.equal(s.inventory.items.filter(i=>i.name===firstFish).length,1);assert.equal(s.storage.equipment.line.lineWear,19);await tick(1);
 await owner('金龙鱼');await p.evaluate(()=>window.rodUnit=0);await cast();s=await state();const delay=s.fishing.rods[0].biteAt-s.fishing.rods[0].castAt;await tick(delay-.9+.01);await choose(0);await reelToNet();await p.evaluate(()=>window.rodUnit=1);await p.locator('#net-spot').click();await tick(.71);assert.equal((await state()).fishing.state,'net-struggling');assert.equal((await state()).fishing.ownerMode.remaining,10);await tick(.16);await keepFishing('net-struggling',['medium','high']);await tick(2.61);s=await state();assert.equal(s.fishing.state,'idle');assert.equal(s.inventory.items.some(i=>i.name==='金龙鱼'),false);assert.equal(s.fishing.ownerMode.remaining,10);assert.equal(s.storage.equipment.line.lineWear,18);
 await p.evaluate(()=>window.rodUnit=0);await cast();await tick(14.11);await choose(0);await reelToNet();await p.evaluate(()=>window.rodUnit=1);await p.locator('#net-spot').click();await tick(.71);assert.equal((await state()).fishing.state,'net-struggling');await p.mouse.click(720,500);s=await state();assert.equal(s.fishing.state,'caught');assert.equal(s.inventory.items.filter(i=>i.name==='金龙鱼').length,1);assert.equal(s.fishing.ownerMode.remaining,9);assert.equal(s.storage.equipment.line.lineWear,17);assert.equal(s.inventory.items.find(i=>i.name==='2号亮片').quantity,8);await tick(1);const raw=await disk();assert.ok(raw.slots.find(slot=>slot.id===raw.activeId).data.discoveries.fishIds.includes('GOLDEN_AROWANA'));assert.deepEqual(errors,[]);
 if(['sac-actun','bynoe-harbour','indian-island'].includes(process.env.REALISTIC_MAP_ID)){const saved=JSON.stringify(await disk());
  // Switching DPR releases both refraction attachments until the first resized frame.
  async function warmHigh(){
   await p.evaluate(()=>lakeside.setQuality('high'));
   const frames=(await state()).frames;
   await p.waitForFunction(f=>lakeside.getState().frames>=f+2,frames);
   return (await state()).gpu;
  }
  // The held rod now belongs to the film view. Upload the shared classic
  // rod in an idle frame before comparing repeated low -> high cycles.
  if(['sac-actun','indian-island','bynoe-harbour'].includes(process.env.REALISTIC_MAP_ID)){
    await p.evaluate(()=>lakeside.setQuality('low'));
    const frames=(await state()).frames;
    await p.waitForFunction(f=>lakeside.getState().frames>=f+2,frames);
  }
  const warm=await warmHigh();for(let i=0;i<2;i++){await p.evaluate(()=>lakeside.setQuality('low'));assert.deepEqual(await warmHigh(),warm);assert.equal(JSON.stringify(await disk()),saved);}await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-dialog').waitFor();const released=await state();assert.equal(released.mapSession.liveMaps,0);assert.equal(released.mapSession.liveFishing,0);
   // The renderer can still own the idle rod depending on its last visible frame.
   {
     // Compare the same map against itself after another visit. The classic rod
     // remains uploaded on the world screen when it was visible before exit.
     assert.ok(released.gpu.geometries<=25,JSON.stringify(released.gpu));
     await p.locator('#warehouse-close').click();
     const marker=p.locator('[data-map-id="'+process.env.REALISTIC_MAP_ID+'"]');
     if(await p.evaluate(id=>worldMap.getState().selectedMap!==id,process.env.REALISTIC_MAP_ID))await marker.click();
     await marker.click();await require('./finish-workbench.cjs')(p);
     await p.waitForFunction(()=>lakeside.getState().screen==='lake');
     await warmHigh();
     await p.locator('#warehouse-toggle').click();await p.locator('#warehouse-dialog').waitFor();
     const again=await state();
     assert.equal(again.mapSession.liveMaps,0);assert.equal(again.mapSession.liveFishing,0);
     assert.deepEqual(again.gpu,released.gpu);
     console.log(JSON.stringify({map:process.env.REALISTIC_MAP_ID,released:released.gpu,again:again.gpu}));
   }
   assert.ok(released.gpu.textures<=3,'only renderer-shared textures may remain after release');assert.deepEqual(errors,[]);}
 const report={result:'passed',renderingStagesPreserved:preserved,islandRepeatedReleaseChecked:process.env.REALISTIC_MAP_ID==='indian-island',bynoeRepeatedReleaseChecked:process.env.REALISTIC_MAP_ID==='bynoe-harbour',caveRepeatedReleaseChecked:process.env.REALISTIC_MAP_ID==='sac-actun',threePhysicalRods:true,original23mTargets:true,maxThree:true,firstBatchOneLure:true,missReplacementOneLure:true,independentTimeouts:true,otherRodsNoWear:true,oneSelectedWear:true,chordReeling:true,modalPauseAllTimers:true,noPrematureAward:true,noFishModel:true,bubblesAndNet:true,rightSideScoop:true,netFailureNoAward:true,redGuaranteedStruggle:true,secondClickSuccess:true,ownerOnlyCountsFinalCatch:true,pageErrors:errors};fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{if(b)await b.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
