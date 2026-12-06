// Browser UI against real local PostgreSQL SQL, never a player's production account.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/bans');fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{try{const file=path.resolve(root,'.'+(new URL(req.url,'http://local').pathname==='/'?'/index.html':decodeURIComponent(new URL(req.url,'http://local').pathname)));if(path.relative(root,file).startsWith('..')||!types[path.extname(file)])return res.writeHead(403).end();res.writeHead(200,{'Content-Type':types[path.extname(file)]}).end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{let db,browser;try{
 const setup=await(await import('../helpers/cloud-db.js')).cloudDatabase();db=setup.db;const {call}=setup;
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const errors=[],password='001234',players=[];let drop=false,slowList=false;
 async function page(){const c=await browser.newContext({viewport:{width:1440,height:1000}});
  await c.route('**/cloud-config.js*',r=>r.fulfill({contentType:'text/javascript',body:"export const CLOUD_CONFIG={url:'https://ban.test',publicKey:'sb_publishable_test'};"}));
  await c.route('https://ban.test/**',async r=>{const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});const {action,p}=r.request().postDataJSON(),result=await call(action,p);if(slowList&&action==='directory')await new Promise(resolve=>setTimeout(resolve,700));if(action==='auth'&&result.ok&&!players.some(x=>x.id===result.profile.id))players.push({id:result.profile.id,name:result.profile.name,device:p.device});if(drop&&action==='moderation'&&p.op==='ban'){drop=false;return r.abort('failed');}return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);return p;
 }
 const game=await page(),b=await page();
 async function login(p,name){await p.locator('#world-account').click();await p.locator('#account-login-name').fill(name);await p.locator('#account-login-password').fill(password);await Promise.all([p.waitForEvent('domcontentloaded'),p.locator('#account-login-submit').click()]);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);}
 await login(game,'封号操作人');await login(b,'测试目标');
 const bData=players.find(p=>p.name==='测试目标');const sibling=await call('auth',{name:'关联账号',password,device:bData.device});assert.equal(sibling.ok,true);
 const before=(await db.query('select * from fr_private.documents order by account_id')).rows;
 assert.equal(await game.locator('#account-searcher').count(),0);assert.equal(await game.locator('#searcher-dialog').count(),0);
 const gameSession=await game.evaluate(()=>localStorage.getItem('fisher-realm-account-session-v1'));
 const a=await game.context().newPage(),websiteActions=[],websiteAssets=[];a.on('pageerror',e=>errors.push(e.message));a.on('dialog',d=>d.accept());a.on('request',r=>{websiteAssets.push(r.url());if(r.method()==='POST'&&r.url().includes('/rpc/fr_account'))websiteActions.push(r.postDataJSON().action);});
 await a.goto(url+'searcher.html');await a.waitForFunction(()=>document.body.dataset.ready==='true');
 await a.locator('.searcher-person').filter({hasText:'测试目标'}).waitFor();assert.equal(await a.locator('#searcher-total').textContent(),'3');
 assert.equal(await a.locator('#searcher-login-dialog').isVisible(),false);
 await a.locator('.searcher-person button',{hasText:'测试目标'}).click();assert.equal(await a.locator('#searcher-locked').isVisible(),true);assert.equal(await a.locator('#searcher-actions').isHidden(),true);
 assert.equal(await a.locator('.searcher-person button',{hasText:'测试目标'}).evaluate(button=>button===document.activeElement),true);
 await a.locator('#searcher-detail-login').click();
 async function websiteLogin(name){if(await a.locator('#searcher-login-dialog').isHidden())await a.locator('#searcher-auth-open').click();await a.locator('#searcher-login-name').fill(name);await a.locator('#searcher-login-password').fill(password);await a.locator('#searcher-login-submit').click();await a.locator('#searcher-login-dialog').waitFor({state:'hidden'});}
 await a.locator('#searcher-login-name').fill('不存在');await a.locator('#searcher-login-password').fill(password);await a.locator('#searcher-login-submit').click();await a.locator('#searcher-page-error').filter({hasText:'账号不存在'}).waitFor();
 await websiteLogin('关联账号');await a.locator('#searcher-logout').click();await a.locator('#searcher-auth-open').waitFor({state:'visible'});
 await websiteLogin('封号操作人');await a.locator('#searcher-query').fill('测试目标');await a.locator('#searcher-search button').click();
 await a.locator('.searcher-person button',{hasText:'测试目标'}).click();await a.locator('#searcher-detail').waitFor({state:'visible'});
 await a.locator('#searcher-duration').fill('9');await a.locator('#searcher-temporary button').click();await a.locator('#searcher-error').filter({hasText:'最短10分钟'}).waitFor();
 await a.locator('#searcher-duration').fill('10');drop=true;await a.locator('#searcher-temporary button').click();await a.locator('#searcher-error').filter({hasText:'暂时连接不到'}).waitFor();
 await a.locator('#searcher-temporary button').click();await a.locator('#searcher-state').filter({hasText:'临时封号至'}).waitFor();assert.equal(await a.locator('.searcher-ban').count(),1);
 await b.locator('#world-account').click();await b.locator('#account-retry').click();await b.locator('#account-error').filter({hasText:'已被封禁'}).waitFor();
 await a.locator('.searcher-ban button',{hasText:'解封'}).click();await a.locator('#searcher-state').filter({hasText:'正常'}).waitFor();await b.locator('#account-retry').click();await b.locator('#account-sync-status').filter({hasText:'已同步'}).waitFor();
 await a.locator('#searcher-permanent').click();await a.locator('#searcher-state').filter({hasText:'已永久封禁'}).waitFor();await a.locator('.searcher-ban').filter({hasText:'关联 2 个账号'}).waitFor();
 assert.equal((await call('auth',{name:'关联账号',password,device:require('node:crypto').randomUUID()})).error,'ACCOUNT_BLOCKED');
 await a.screenshot({path:path.join(out,'permanent.png')});await a.locator('.searcher-ban').filter({hasText:'永久封禁'}).getByRole('button',{name:'解封',exact:true}).click();await a.locator('#searcher-state').filter({hasText:'正常'}).waitFor();
 slowList=true;await a.reload();await a.waitForFunction(()=>document.body.dataset.ready==='true');await a.locator('#searcher-dialog').waitFor({state:'visible'});assert.equal(await a.locator('#searcher-query').inputValue(),'');assert.equal(await a.locator('#searcher-detail').isHidden(),true);
 assert.equal(await a.locator('#searcher-logout').isDisabled(),true);
 await a.locator('#searcher-logout').click();await a.locator('#searcher-auth-open').waitFor({state:'visible'});assert.equal(await a.locator('#searcher-dialog').isVisible(),true);
 assert.equal(await game.evaluate(()=>localStorage.getItem('fisher-realm-account-session-v1')),gameSession);
 const ownerId=players.find(p=>p.name==='封号操作人').id,ownerBefore=before.find(d=>d.account_id===ownerId),ownerAfter=(await db.query('select * from fr_private.documents where account_id=$1',[ownerId])).rows[0];assert.equal(ownerAfter.writer,ownerBefore.writer);assert.equal(ownerAfter.epoch,ownerBefore.epoch);
 assert.ok(!websiteActions.some(action=>['auth','state','save','logout','social'].includes(action)));
 assert.ok(!websiteAssets.some(asset=>/\/(vendor|map-assets)\/|\/(main|world-map|cloud-account)\.js/.test(asset)));
 assert.deepEqual((await db.query('select account_id,data,revision from fr_private.documents order by account_id')).rows,before.map(({account_id,data,revision})=>({account_id,data,revision})));
 const seed=(await db.query('select password_hash,registered_device from fr_private.accounts where id=$1',[ownerId])).rows[0];
 const demo=['林间拾光','ZeroByte','夜航船','河岸巡游','青苔','D4RK','微光','猫鱼','弧光','流域观测','Byte','雾中来客','镜面湖','ELI','404','藤影','月光鳍','枯木逢春'];
 for(let i=0;i<52;i++){const name=demo[i%demo.length]+String(i).padStart(2,'0');await db.query('insert into fr_private.accounts(name,name_key,password_hash,registered_device) values($1,$2,$3,$4)',[name,name.toLowerCase(),seed.password_hash,seed.registered_device]);}
 await db.query('insert into fr_private.accounts(name,name_key,password_hash,registered_device) values($1,$1,$2,$3)',['<b>鱼</b>',seed.password_hash,seed.registered_device]);
 slowList=false;await a.locator('#searcher-refresh').click();await a.locator('#searcher-total').filter({hasText:'56'}).waitFor();assert.equal(await a.locator('.searcher-person').count(),50);await a.locator('#searcher-more').click();await a.waitForFunction(()=>document.querySelectorAll('.searcher-person').length===56);assert.equal(await a.locator('#searcher-more').isHidden(),true);
 assert.equal(await a.locator('.searcher-person b').count(),0);await a.screenshot({path:path.join(out,'cyber-desktop.png')});
 await a.locator('#searcher-query').fill('不存在');await a.locator('#searcher-search button').click();await a.locator('.directory-empty').waitFor();await a.screenshot({path:path.join(out,'cyber-empty.png')});
 await a.locator('#searcher-query').fill('林间');await a.locator('#searcher-search button').click();await a.waitForFunction(()=>document.querySelectorAll('.searcher-person').length===3);
 await a.setViewportSize({width:390,height:844});await a.emulateMedia({reducedMotion:'reduce'});await a.evaluate(()=>scrollTo(0,0));assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await a.screenshot({path:path.join(out,'cyber-mobile.png')});
 await a.locator('.searcher-person button').first().click();await a.locator('#searcher-detail-login').click();await a.locator('#searcher-login-dialog').waitFor({state:'visible'});assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await a.screenshot({path:path.join(out,'cyber-login.png')});
 const stale=await game.context().newPage();let refreshed=false;await stale.route('**/searcher.html*',route=>{if(!new URL(route.request().url()).searchParams.has('searcher-ui'))return route.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'searcher.html'),'utf8').replace('data-searcher-ui="2"','')});refreshed=true;return route.continue();});await stale.goto(url+'searcher.html');await stale.waitForFunction(()=>document.body.dataset.ready==='true');assert.equal(refreshed,true);await stale.locator('.searcher-person').first().waitFor();await stale.close();
 assert.deepEqual(errors,[]);const report={result:'passed',standaloneURL:'searcher.html',publicNamesWithoutLogin:true,anonymousOperationsLocked:true,allNamesPagination:true,safeNameText:true,responsive390px:true,reducedMotion:true,separateLogin:true,noRegistrationOnUnknownName:true,noGameModulesOrAssets:true,gameAccountAndLeasePreserved:true,temporaryBanAndUnban:true,permanentAssociatedAccounts:2,lostAcknowledgementIdempotent:true,blockedCloudWrites:true,savesPreserved:true,searchReset:true,pageErrors:errors};fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{if(browser)await browser.close();if(db)await db.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
