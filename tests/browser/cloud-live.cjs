// Opt-in end-to-end test against the configured Supabase project. No API interception.
if(process.env.FISHER_REALM_LIVE_CLOUD!=='1')throw Error('Set FISHER_REALM_LIVE_CLOUD=1 to create disposable QA accounts in the configured project.');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {pathToFileURL}=require('node:url'),{randomInt,randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/cloud-live');fs.mkdirSync(out,{recursive:true});
const sessionKey='fisher-realm-account-session-v1',deviceKey='fisher-realm-browser-id-v1',cachePrefix='fisher-realm-cloud-cache-v1:';
const tag=Date.now().toString(36).slice(-7),name='QA'+tag,secondName=name+'B',password='0'+randomInt(1000000,9999999);
const records={version:1,createdAt:new Date().toISOString(),accounts:[],devices:[],names:[name,secondName,name+'C']};
function saveRecords(){fs.writeFileSync(path.join(out,'test-records.json'),JSON.stringify(records,null,2));}
function recordAuth(p,result){
  if(!records.names.includes(p.name))return;
  if(p.device&&!records.devices.includes(p.device))records.devices.push(p.device);
  if(result?.ok&&result.profile&&!records.accounts.some(a=>a.id===result.profile.id))records.accounts.push({id:result.profile.id,name:result.profile.name});
  saveRecords();
}
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.wav':'audio/wav','.glb':'model/gltf-binary','.ktx2':'application/octet-stream','.wasm':'application/wasm','.hdr':'application/octet-stream'};
const server=http.createServer((req,res)=>{try{
  const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname)),relative=path.relative(root,file);
  if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(path.sep).some(p=>p.startsWith('.'))||!mime[path.extname(file)])return res.writeHead(403).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}).end(fs.readFileSync(file));
}catch{res.writeHead(404).end();}});

(async()=>{
  const {CLOUD_CONFIG}=await import(pathToFileURL(path.join(root,'cloud-config.js'))),{createCloudAPI}=await import(pathToFileURL(path.join(root,'cloud-api.js')));
  assert.ok(CLOUD_CONFIG.publicKey.startsWith('sb_publishable_'));const api=createCloudAPI(CLOUD_CONFIG);
  const timed=[];async function call(action,p){const start=Date.now();try{const result=await api.call(action,p);if(action==='auth')recordAuth(p,result);timed.push({action,ms:Date.now()-start,ok:true});return result;}catch(error){timed.push({action,ms:Date.now()-start,ok:false,code:error.code});throw error;}}
  const contexts=[],errors=[];let browser;
  try{
    await assert.rejects(call('state',{token:'invalid-qa-token',client:randomUUID()}),{code:'SESSION_EXPIRED'});
    const privateResponse=await fetch(CLOUD_CONFIG.url+'/rest/v1/accounts?select=id',{headers:{apikey:CLOUD_CONFIG.publicKey,'Accept-Profile':'fr_private'}});
    assert.equal(privateResponse.ok,false);assert.equal((await privateResponse.json()).code,'PGRST106');
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
    async function context(legacy=false){
      const c=await browser.newContext({viewport:{width:1440,height:1000}});contexts.push(c);
      c.on('response',async response=>{try{
        if(response.url()!==CLOUD_CONFIG.url+'/rest/v1/rpc/fr_account'||response.request().method()!=='POST')return;
        const body=response.request().postDataJSON();if(body.action==='auth')recordAuth(body.p,await response.json());
      }catch{}});
      await c.addInitScript(({legacy})=>{
        localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality:'low',maxFps:25,automatic:false}));
        if(legacy&&!localStorage.getItem('qa-seeded')){
          localStorage.setItem('qa-seeded','yes');localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[],storage:{version:1,coins:2345,boxes:[{unlocked:true,items:[]}]}}));
          localStorage.setItem('fisher-realm-discoveries-v1',JSON.stringify({version:1,fishIds:['TILAPIA']}));
        }
      },{legacy});
      const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
      await p.goto(url);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);return {c,p};
    }
    const loaded=p=>p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);
    const open=p=>p.locator('#world-account').click();
    async function afterReload(p,fn){await Promise.all([p.waitForEvent('domcontentloaded'),fn()]);await loaded(p);}
    async function login(p,legacy=false){await open(p);await p.locator('#account-login-name').fill(name);await p.locator('#account-login-password').fill(password);if(legacy)await p.locator('#account-import').check();await p.locator('#account-login-submit').click();}
    async function synced(p){await p.waitForFunction(()=>document.querySelector('#cloud-status').textContent.includes('已同步'));}
    const a=await context(true);await afterReload(a.p,()=>login(a.p,true));await synced(a.p);assert.match(await a.p.locator('#world-coins').textContent(),/2345/);
    const auth=await a.p.evaluate(k=>JSON.parse(localStorage.getItem(k)),sessionKey);
    const original=await a.p.evaluate(k=>JSON.parse(localStorage.getItem(k)).data,cachePrefix+auth.profile.id);
    const source=await a.p.evaluate(()=>localStorage.getItem('fisher-realm-legacy-source-v1')),firstDevice=await a.p.evaluate(k=>localStorage.getItem(k),deviceKey);
    await open(a.p);await a.p.screenshot({path:path.join(out,'account-saves.png')});
    await afterReload(a.p,()=>a.p.locator('#account-new-save').click());assert.match(await a.p.locator('#world-coins').textContent(),/^0 /);
    await open(a.p);await afterReload(a.p,()=>a.p.locator('#account-new-save').click());await open(a.p);
    assert.equal(await a.p.locator('.account-slot').count(),3);assert.equal(await a.p.locator('#account-new-save').isDisabled(),true);await a.p.locator('[data-close]').click();
    const b=await context();await afterReload(b.p,()=>login(b.p));assert.match(await b.p.locator('#cloud-status').textContent(),/暂停/);await open(b.p);
    await afterReload(b.p,()=>b.p.locator('#account-takeover').click());await open(b.p);
    await afterReload(b.p,()=>b.p.locator('.account-slot').first().getByRole('button',{name:'切换'}).click());assert.match(await b.p.locator('#world-coins').textContent(),/2345/);
    await open(b.p);assert.equal(await b.p.locator('.account-slot').first().getByRole('button',{name:'删除'}).isDisabled(),true);
    await afterReload(b.p,()=>b.p.locator('.account-slot').nth(1).getByRole('button',{name:'删除'}).click());
    await open(a.p);await a.p.locator('#account-retry').click();await a.p.waitForFunction(()=>document.querySelector('#account-error').textContent.includes('其他窗口'));
    await a.p.locator('#account-change').click();await a.p.locator('#account-login-name').fill(name);await a.p.locator('#account-login-password').fill(password==='09999999'?'08888888':'09999999');await a.p.locator('#account-login-submit').click();
    await a.p.waitForFunction(()=>document.querySelector('#account-error').textContent.includes('密码不正确'));
    await a.p.locator('#account-login-name').fill(secondName);await a.p.locator('#account-login-password').fill(password);
    await afterReload(a.p,()=>a.p.locator('#account-login-submit').click());await open(a.p);assert.equal(await a.p.locator('#account-name').textContent(),secondName);
    await require('./enter-lake.cjs')(b.p);await b.p.waitForFunction(()=>window.lakeside);await b.p.locator('#loading').waitFor({state:'hidden'});
    await b.p.locator('#settings-toggle').click();await b.p.locator('#realm-command').fill('rich');await b.p.locator('#realm-command').press('Enter');await b.p.locator('#rich-amount').fill('111');await b.p.locator('#rich-form .primary').click();await synced(b.p);
    await b.p.locator('#friends-toggle').click();assert.equal((await b.p.evaluate(()=>window.lakeside.getState())).paused,true);await b.p.locator('[data-close]').click();await b.p.waitForFunction(()=>!window.lakeside.getState().paused);
    await b.p.locator('#scene').focus();await b.p.keyboard.press('Space');await b.c.setOffline(true);await b.p.waitForFunction(()=>window.lakeside.getState().paused);await b.c.setOffline(false);await b.p.waitForFunction(()=>!window.lakeside.getState().paused);await synced(b.p);
    const c=await context();await afterReload(c.p,()=>login(c.p));await open(c.p);await afterReload(c.p,()=>c.p.locator('#account-takeover').click());assert.match(await c.p.locator('#world-coins').textContent(),/111/);await open(c.p);assert.equal(await c.p.locator('.account-slot').count(),2);
    assert.equal(await a.p.evaluate(()=>JSON.parse(localStorage.getItem('fisher-realm-inventory-v1')).storage.coins),2345);
    await assert.rejects(call('auth',{name,password:'123',device:firstDevice}),{code:'INVALID_CREDENTIALS'});
    await assert.rejects(call('auth',{name,password:password==='09999999'?'08888888':'09999999',device:firstDevice}),{code:'WRONG_PASSWORD'});
    const second=await call('auth',{name:secondName,password,device:firstDevice});assert.notEqual(second.profile.id,auth.profile.id);
    await assert.rejects(call('auth',{name:name+'C',password,device:firstDevice}),{code:'DEVICE_QUOTA'});
    await assert.rejects(call('auth',{name:secondName,password,device:firstDevice,legacy:original,source}),{code:'LEGACY_ALREADY_BOUND'});
    assert.deepEqual(errors,[]);
    const report={result:'passed',project:CLOUD_CONFIG.url,apiInterception:false,privateSchemaDenied:true,legacy2345CoinsPreserved:true,threeSlots:true,
      deleteCurrentDenied:true,crossBrowserTakeover:true,oldWriterBlocked:true,cleanLockedAccountCanSwitch:true,wrongPasswordShownOverLeaseStatus:true,guestBackupPreserved:true,originalRichCommandWorks:true,
      offlinePausesAndReconnectResumes:true,crossDevice111Coins:true,wrongPasswordDenied:true,twoAccountCreationLimit:true,duplicateLegacyDenied:true,pageErrors:errors,nodeRequests:timed};
    fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
  }finally{saveRecords();if(browser)await browser.close();if(server.listening)await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
