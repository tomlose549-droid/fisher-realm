const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/shore-collision'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
const server=http.createServer((q,r)=>{try{const f=path.resolve(root,decodeURIComponent(new URL(q.url,'http://localhost').pathname.slice(1))||'index.html');if(path.relative(root,f).startsWith('..'))return r.writeHead(403).end();let body=fs.readFileSync(f);if(path.basename(f)==='index.html')body=Buffer.from(body.toString().replace(/<p id="help-resource-rules">[\s\S]*?<\/p>/,'<p>旧版在10米外上岸会失败。</p>'));r.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}).end(body);}catch{r.writeHead(404).end();}});
(async()=>{let b;try{fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>{window.shoreTime=100;window.shoreUnit=null;const random=Math.random;Math.random=()=>window.shoreUnit===null?random():window.shoreUnit;localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality:'low',automatic:false}));if(!localStorage.getItem('fisher-realm-save-slots-v1'))localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[],storage:{version:1,coins:67,equipment:{line:{id:'1',name:'1号鱼线',lineWear:20},reel:null}}}));});
await p.route('**/game-time.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'game-time.js'),'utf8').replace('performance.now()/1000','globalThis.shoreTime').replace('now(raw=this.raw()){','now(raw=this.raw()){raw=this.raw();')}));
// Expose the real selected session only in this isolated browser fixture. No
// production data or geometry changes: deterministic planes isolate contact UI.
await p.route('**/fishing.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'fishing.js'),'utf8').replace('round.advance(t);session=round.session;','round.advance(t);session=round.session;window.shoreSession=session;')}));
const state=()=>p.evaluate(()=>window.lakeside.getState());async function tick(dt){const n=await p.evaluate(dt=>{window.shoreTime+=dt;return lakeside.getState().frames;},dt);await p.waitForFunction(n=>lakeside.getState().frames>n,n);}
await p.goto('http://127.0.0.1:'+server.address().port+'/');await require('./enter-lake.cjs')(p);await p.locator('#settings-toggle').click();await p.locator('#realm-command').fill('realm owner');await p.locator('#owner-fish').selectOption({label:'罗非鱼'});await p.locator('#owner-fish-form .primary').click();await p.waitForFunction(()=>!lakeside.getState().paused);await p.evaluate(()=>window.shoreUnit=0);await p.locator('#scene').focus();await p.keyboard.press('Space');await tick(15.01);await p.evaluate(()=>window.shoreUnit=.99);await p.locator('[data-rod-slot="0"]').click();await p.mouse.up();await p.evaluate(()=>{window.shoreUnit=0;const s=shoreSession;s.isWater=(x,z)=>x>s.player.x-.1;s.fishX=s.player.x;s.fishZ=s.player.z-23;s.phaseSide=1;s.struggleYaw=Math.PI/2;s.roundYaw=0;s.phaseEndsAt=s.lastTime+1.5;});const before=await state(),ends=await p.evaluate(()=>shoreSession.phaseEndsAt);await tick(.03);let s=await state();assert.equal(s.fishing.state,'fighting');assert.equal(before.fishing.durability-s.fishing.durability,15);assert.equal(s.fishing.phaseIndex,before.fishing.phaseIndex);assert.equal(s.fishing.fishPhase,before.fishing.fishPhase);assert.equal(s.fishing.phaseSide,-1);assert.equal(await p.evaluate(()=>shoreSession.phaseEndsAt),ends);assert.equal(s.storage.pendingCast.id,before.storage.pendingCast.id);assert.equal(s.storage.equipment.line.lineWear,20);assert.equal(s.fishing.ownerMode.remaining,10);assert.match(await p.locator('#toast').textContent(),/撞岸.*15/);await p.screenshot({path:path.join(out,'collision-continues.png')});
// Force a bank that both ordinary turn directions continue to push against.
await p.evaluate(()=>{const a=shoreSession;a.isWater=(x,z)=>z>a.player.z-23.01;a.fishX=a.player.x;a.fishZ=a.player.z-23;a.struggleYaw=0;a.rodYaw=Math.PI;});
await p.mouse.move(720,450);await p.mouse.down();await p.evaluate(()=>shoreSession.rodYaw=Math.PI);await tick(.04);assert.equal((await state()).fishing.durability,s.fishing.durability);await tick(.065);let retry=await state();assert.equal(retry.fishing.durability,s.fishing.durability-15);assert.equal(retry.fishing.phaseSide,1);assert.equal(retry.fishing.fishStamina,before.fishing.fishStamina);assert.ok(retry.fishing.staminaBlockedUntil>retry.fishing.time+.48);await p.mouse.up();
await p.locator('#backpack-toggle').click();const paused=(await state()).fishing;await p.evaluate(()=>window.shoreTime+=20);await p.waitForTimeout(150);assert.deepEqual((await state()).fishing,paused);await p.locator('#inventory-close').click();await p.waitForFunction(()=>!lakeside.getState().paused);
// Pause holds both deadlines. After release into open water, stamina resumes
// only after the refreshed .5-second grace plus its normal drain interval.
await p.mouse.move(720,450);await p.mouse.down();await p.evaluate(()=>{shoreSession.isWater=()=>true;shoreSession.rodYaw=shoreSession.struggleYaw;});const grace=await state();await tick(grace.fishing.staminaBlockedUntil-grace.fishing.time-.001);assert.equal((await state()).fishing.fishStamina,grace.fishing.fishStamina);await tick(.252);assert.equal((await state()).fishing.fishStamina,grace.fishing.fishStamina-3);await p.mouse.up();
await p.evaluate(()=>{const s=shoreSession;s.durability=10;s.nextRegenAt=Infinity;s.isWater=(x,z)=>x>s.player.x-.1;s.shoreContact=false;s.fishX=s.player.x;s.fishZ=s.player.z-23;s.phaseSide=1;s.struggleYaw=Math.PI/2;});await tick(.03);s=await state();assert.equal(s.fishing.state,'idle');assert.equal(s.fishing.outcome,'line-broken');assert.equal(s.storage.pendingCast,null);assert.equal(s.storage.equipment.line.lineWear,17);assert.equal(s.inventory.items.length,0);assert.equal(s.fishing.catches,0);assert.equal(s.storage.coins,67);
// A second selected rod hits a headland after exhaustion. Keep the real
// reeling input, game clock, net transition and wear transaction.
await p.evaluate(()=>window.shoreUnit=0);
await p.locator('#scene').focus();await p.keyboard.press('Space');await tick(15.01);
await p.locator('[data-rod-slot="0"]').click();await p.mouse.up();
await p.mouse.move(720,450);await p.mouse.down();
await p.evaluate(()=>{
 const a=shoreSession;
 a.isWater=(x,z)=>z<a.player.z-22||z>a.player.z-15||Math.abs(x-a.player.x)>2;
 a.fishX=a.player.x;a.fishZ=a.player.z-23;a.rodYaw=0;
 a.fishStamina=0;a.fishPhase='exhausted';a.phaseEndsAt=Infinity;
});
await tick(.65);
const around=await state();
assert.equal(around.fishing.durability,around.fishing.durabilityMaximum-15);
assert.equal(around.fishing.fishStamina,0);
assert.ok(await p.evaluate(()=>shoreSession.isWater(shoreSession.fishX,shoreSession.fishZ)));
await tick(.4);
assert.equal((await state()).fishing.durability,around.fishing.durability);
await tick(6);await p.mouse.up();
const net=await state();
assert.equal(net.fishing.state,'net-ready');
assert.equal(net.fishing.catches,0);
assert.equal(net.storage.equipment.line.lineWear,17);
assert.equal(net.storage.pendingCast.id,around.storage.pendingCast.id);
await p.locator('#help').click();assert.match(await p.locator('#help-resource-rules').textContent(),/大于10米.*扣15点/);assert.match(await p.locator('#help-resource-rules').textContent(),/保留当前段剩余时间/);assert.match(await p.locator('#help-resource-rules').textContent(),/每0.1秒/);assert.match(await p.locator('#help-resource-rules').textContent(),/0.5秒内收线不削减鱼耐力/);assert.doesNotMatch(await p.locator('#help-resource-rules').textContent(),/上岸会失败/);assert.match(await p.locator('#help-resource-rules').textContent(),/耐力耗尽后.*只扣一次/);assert.deepEqual(errors,[]);const report={result:'passed',exhaustedDetourToNet:true,retryEveryPointOne:true,refreshedHalfSecondStaminaGrace:true,gracePausesWithGame:true,hitCosts15WithoutHoldingLeft:true,fightContinues:true,immediateNormalTurn:true,phaseAndDeadlinePreserved:true,wearPendingAfterContact:true,pausedClockPreserved:true,breakSettlesSavedWearOnce:true,noPrematureCatch:true,cachedHelpUpdated:true,pageErrors:errors};fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{if(b)await b.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
