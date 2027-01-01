// Local HTTP frontend + real PostgreSQL functions, intercepted only at the HTTP transport.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),sessionKey='fisher-realm-account-session-v1',canonical='fisher-realm-save-slots-v1';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.wav':'audio/wav','.glb':'model/gltf-binary','.ktx2':'application/octet-stream','.wasm':'application/wasm','.hdr':'application/octet-stream'};
const server=http.createServer((req,res)=>{try{
  const file=path.resolve(root,'.'+(new URL(req.url,'http://local').pathname==='/'?'/index.html':decodeURIComponent(new URL(req.url,'http://local').pathname))),relative=path.relative(root,file);
  if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(path.sep).some(p=>p.startsWith('.'))||!mime[path.extname(file)])return res.writeHead(403).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}).end(fs.readFileSync(file));
}catch{res.writeHead(404).end();}});

(async()=>{
  const {cloudDatabase}=await import('../helpers/cloud-db.js'),{db,call}=await cloudDatabase();let browser;
  const output=path.join(root,'.qa/cloud-accounts');fs.mkdirSync(output,{recursive:true});
  try{
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
    const errors=[],contexts=[];
    async function context({cloud=true,legacy=false}={}){
      const c=await browser.newContext({viewport:{width:1440,height:1000}});contexts.push(c);c.networkDown=false;
      if(cloud){
        await c.route('**/cloud-config.js*',route=>route.fulfill({contentType:'text/javascript',body:"export const CLOUD_CONFIG={url:'https://cloud.test',publicKey:'sb_publishable_test'};"}));
        await c.route('https://cloud.test/**',async route=>{
          if(c.networkDown)return route.abort('failed');
          const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};
          if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
          const {action,p}=route.request().postDataJSON();if(action==='save'&&c.failNextSave){c.failNextSave=false;return route.abort('failed');}const result=await call(action,p);
          return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});
        });
      }else await c.route('**/cloud-config.js*',route=>route.fulfill({contentType:'text/javascript',body:"export const CLOUD_CONFIG={url:'',publicKey:''};"}));
      await c.addInitScript(({legacy})=>{
        localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({version:1,quality:'low',maxFps:25,auto:false}));
        if(legacy&&!localStorage.getItem('seeded')){
          localStorage.setItem('seeded','yes');localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[],storage:{version:1,coins:2345,boxes:[{unlocked:true,items:[]}]}}));
          localStorage.setItem('fisher-realm-discoveries-v1',JSON.stringify({version:1,fishIds:['TILAPIA']}));
        }
      },{legacy});
      const page=await c.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
      await page.goto(url);await page.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);return {c,page};
    }
    const open=p=>p.locator('#world-account').click();
    async function login(p,name,{importLegacy=false,password='001234'}={}){
      if(!await p.locator('#account-dialog').isVisible())await open(p);
      if(await p.locator('#account-change').isVisible())await p.locator('#account-change').click();
      await p.locator('#account-login-name').fill(name);await p.locator('#account-login-password').fill(password);
      const field=p.locator('#account-login-password'),toggle=p.locator('#account-show-input');
      assert.equal(await field.getAttribute('type'),'password');
      await toggle.click();assert.equal(await field.getAttribute('type'),'text');
      await toggle.click();assert.equal(await field.getAttribute('type'),'password');
      if(importLegacy)await p.locator('#account-import').check();
      await p.locator('#account-login-submit').click();
    }
    async function reloadAfter(p,action){await Promise.all([p.waitForEvent('domcontentloaded'),action()]);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);}
    const a=await context({legacy:true});assert.equal(await a.page.evaluate(()=>window.worldMap.getState().gameLoaded),false);
    await reloadAfter(a.page,()=>login(a.page,'小鱼',{importLegacy:true}));
    await a.page.waitForFunction(()=>document.querySelector('#cloud-status').textContent.includes('已同步'));
    assert.match(await a.page.locator('#world-coins').textContent(),/2345/);
    await open(a.page);assert.equal(await a.page.locator('#account-name').textContent(),'小鱼');assert.equal(await a.page.locator('.account-slot').count(),1);
    assert.equal(await a.page.locator('.account-secret').isVisible(),true);
    assert.equal(await a.page.locator('#account-login-password').inputValue(),'');
    assert.equal(await a.page.locator('#account-dialog').evaluate(d=>d.textContent.includes('001234')),false);
    await a.page.screenshot({path:path.join(output,'account-saves.png')});
    await a.page.locator('#account-change').click();
    assert.equal(await a.page.locator('.account-secret').isVisible(),false);
    await a.page.locator('#account-login-password').fill('888888');
    await a.page.locator('#account-show-input').click();
    await a.page.locator('[data-close]').click();await open(a.page);
    assert.equal(await a.page.locator('#account-login-password').inputValue(),'');
    assert.equal(await a.page.locator('#account-login-password').getAttribute('type'),'password');
    await reloadAfter(a.page,()=>a.page.locator('#account-new-save').click());assert.match(await a.page.locator('#world-coins').textContent(),/^0 /);
    const aSession=await a.page.evaluate(k=>JSON.parse(localStorage.getItem(k)),sessionKey);
    const b=await context();await reloadAfter(b.page,()=>login(b.page,'小鱼'));
    assert.match(await b.page.locator('#cloud-status').textContent(),/暂停/);await open(b.page);
    assert.equal(await b.page.locator('#account-takeover').isVisible(),true);await reloadAfter(b.page,()=>b.page.locator('#account-takeover').click());
    await open(b.page);await reloadAfter(b.page,()=>b.page.locator('#account-new-save').click());
    await open(b.page);assert.equal(await b.page.locator('.account-slot').count(),3);assert.equal(await b.page.locator('#account-new-save').isDisabled(),true);
    await reloadAfter(b.page,()=>b.page.locator('.account-slot').first().getByRole('button',{name:'切换'}).click());assert.match(await b.page.locator('#world-coins').textContent(),/2345/);
    await open(b.page);await reloadAfter(b.page,()=>b.page.locator('.account-slot').nth(1).getByRole('button',{name:'删除'}).click());
    await open(b.page);assert.equal(await b.page.locator('.account-slot').count(),2);assert.equal(await b.page.locator('.account-slot').first().getByRole('button',{name:'删除'}).isDisabled(),true);
    await b.page.locator('[data-close]').click();
    await open(a.page);await a.page.locator('#account-retry').click();await a.page.waitForFunction(()=>document.querySelector('#account-error').textContent.includes('其他窗口'));
    const after=await call('state',{token:aSession.token,client:require('node:crypto').randomUUID()});assert.equal(after.writable,false);
    await a.page.locator('#account-change').click();await a.page.locator('#account-login-name').fill('小鱼');await a.page.locator('#account-login-password').fill('999999');await a.page.locator('#account-login-submit').click();
    await a.page.waitForFunction(()=>document.querySelector('#account-error').textContent.includes('密码不正确'));
    await a.page.locator('#account-login-name').fill('另一个测试');await a.page.locator('#account-login-password').fill('001234');
    await reloadAfter(a.page,()=>a.page.locator('#account-login-submit').click());await open(a.page);assert.equal(await a.page.locator('#account-name').textContent(),'另一个测试');
    // Original game inputs and public commands continue to work with an account-scoped save.
    await require('./enter-lake.cjs')(b.page);await b.page.waitForFunction(()=>window.lakeside);await b.page.locator('#loading').waitFor({state:'hidden'});
    assert.equal((await b.page.evaluate(()=>window.lakeside.getState())).storage.coins,2345);
    await b.page.locator('#settings-toggle').click();await b.page.locator('#realm-command').fill('rich');await b.page.locator('#realm-command').press('Enter');await b.page.locator('#rich-amount').fill('111');await b.page.locator('#rich-form .primary').click();
    await b.page.waitForFunction(()=>document.querySelector('#cloud-status').textContent.includes('已同步'));
    // The existing settings dialog must retry a failed cloud confirmation without creating twice.
    await b.page.locator('#settings-toggle').click();await b.page.locator('#save-new').click();b.c.failNextSave=true;
    await b.page.locator('#save-confirm-apply').click();await b.page.waitForFunction(()=>document.querySelector('#save-confirm-message').textContent.includes('云端尚未确认'));
    await b.page.locator('#save-confirm-cancel').click();assert.equal(await b.page.locator('#save-confirm-dialog').isVisible(),true);
    await reloadAfter(b.page,()=>b.page.locator('#save-confirm-apply').click());await open(b.page);assert.equal(await b.page.locator('.account-slot').count(),3);
    await reloadAfter(b.page,()=>b.page.locator('.account-slot').first().getByRole('button',{name:'切换'}).click());assert.match(await b.page.locator('#world-coins').textContent(),/111/);
    await require('./enter-lake.cjs')(b.page);await b.page.waitForFunction(()=>window.lakeside);
    await b.page.locator('#friends-toggle').click();assert.equal((await b.page.evaluate(()=>window.lakeside.getState())).paused,true);await b.page.locator('[data-close]').click();
    await b.page.waitForFunction(()=>!window.lakeside.getState().paused);await b.page.locator('#scene').focus();await b.page.keyboard.press('Space');
    b.c.networkDown=true;await b.c.setOffline(true);await b.page.waitForFunction(()=>window.lakeside.getState().paused);
    await b.page.locator('#friends-toggle').click();await b.page.locator('[data-close]').click();assert.equal((await b.page.evaluate(()=>window.lakeside.getState())).paused,true);
    b.c.networkDown=false;await b.c.setOffline(false);
    try{await b.page.waitForFunction(()=>!window.lakeside.getState().paused);}catch(error){
      console.log('Reconnect diagnostics',await b.page.evaluate(async()=>({cloud:(await import('./account-session.js')).cloudAccount.status(),paused:window.lakeside.getState().paused,openDialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id),hidden:document.hidden})));
      throw error;
    }
    // Another browser resumes the same cloud state after explicit takeover.
    const third=await context();await reloadAfter(third.page,()=>login(third.page,'小鱼'));await open(third.page);await reloadAfter(third.page,()=>third.page.locator('#account-takeover').click());assert.match(await third.page.locator('#world-coins').textContent(),/111/);
    await open(third.page);await reloadAfter(third.page,()=>third.page.locator('#account-logout').click());
    await open(third.page);assert.ok(await third.page.locator('.account-secret').isHidden());
    assert.equal(await third.page.locator('#account-name').textContent(),'');
    const g=await context({cloud:false});await open(g.page);assert.equal(await g.page.locator('#account-login-submit').isDisabled(),true);assert.match(await g.page.locator('#account-error').textContent(),/尚未配置/);await g.page.screenshot({path:path.join(output,'guest-unconfigured.png')});await g.page.locator('[data-close]').click();
    // A missing cloud service never blocks the existing guest game.
    await require('./enter-lake.cjs')(g.page);assert.equal((await g.page.evaluate(()=>window.lakeside.getState())).storage.coins,0);
    assert.deepEqual(errors,[]);
    const report={result:'passed',realPostgresRPC:true,legacy2345CoinsPreserved:true,threeIndependentCloudSlots:true,deleteCurrentDenied:true,
      crossBrowserTakeover:true,oldWriterBlocked:true,cleanLockedAccountCanSwitch:true,wrongPasswordShownOverLeaseStatus:true,cloudCommandsPreserved:true,settingsCreateRetryNoDuplicate:true,offlinePausesGame:true,reconnectResumes:true,crossDevice111Coins:true,guestWithoutCloudWorks:true,pageErrors:errors};
    fs.writeFileSync(path.join(output,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
  }finally{if(browser)await browser.close();if(server.listening)await new Promise(r=>server.close(r));await db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
