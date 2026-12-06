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
 const errors=[],password='001234',players=[];let drop=false;
 async function page(){const c=await browser.newContext({viewport:{width:1440,height:1000}});
  await c.route('**/cloud-config.js*',r=>r.fulfill({contentType:'text/javascript',body:"export const CLOUD_CONFIG={url:'https://ban.test',publicKey:'sb_publishable_test'};"}));
  await c.route('https://ban.test/**',async r=>{const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});const {action,p}=r.request().postDataJSON(),result=await call(action,p);if(action==='auth'&&result.ok&&!players.some(x=>x.id===result.profile.id))players.push({id:result.profile.id,name:result.profile.name,device:p.device});if(drop&&action==='moderation'&&p.op==='ban'){drop=false;return r.abort('failed');}return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);return p;
 }
 const a=await page(),b=await page();
 async function login(p,name){await p.locator('#world-account').click();await p.locator('#account-login-name').fill(name);await p.locator('#account-login-password').fill(password);await Promise.all([p.waitForEvent('domcontentloaded'),p.locator('#account-login-submit').click()]);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);}
 await login(a,'封号操作人');await login(b,'测试目标');
 const bData=players.find(p=>p.name==='测试目标');const sibling=await call('auth',{name:'关联账号',password,device:bData.device});assert.equal(sibling.ok,true);
 const before=(await db.query('select * from fr_private.documents order by account_id')).rows;
 await a.locator('#world-account').click();await a.locator('#account-searcher').click();await a.locator('#searcher-query').fill('测试目标');await a.locator('#searcher-search button').click();
 await a.locator('.searcher-person button',{hasText:'测试目标'}).click();await a.locator('#searcher-detail').waitFor({state:'visible'});
 await a.locator('#searcher-duration').fill('9');await a.locator('#searcher-temporary button').click();await a.locator('#searcher-error').filter({hasText:'最短10分钟'}).waitFor();
 await a.locator('#searcher-duration').fill('10');drop=true;await a.locator('#searcher-temporary button').click();await a.locator('#searcher-error').filter({hasText:'暂时连接不到'}).waitFor();
 await a.locator('#searcher-temporary button').click();await a.locator('#searcher-state').filter({hasText:'临时封号至'}).waitFor();assert.equal(await a.locator('.searcher-ban').count(),1);
 await b.locator('#world-account').click();await b.locator('#account-retry').click();await b.locator('#account-error').filter({hasText:'已被封禁'}).waitFor();
 await a.locator('.searcher-ban button',{hasText:'解封'}).click();await a.locator('#searcher-state').filter({hasText:'正常'}).waitFor();await b.locator('#account-retry').click();await b.locator('#account-sync-status').filter({hasText:'已同步'}).waitFor();
 await a.locator('#searcher-permanent').click();await a.locator('#searcher-state').filter({hasText:'已永久封禁'}).waitFor();await a.locator('.searcher-ban').filter({hasText:'关联 2 个账号'}).waitFor();
 assert.equal((await call('auth',{name:'关联账号',password,device:require('node:crypto').randomUUID()})).error,'ACCOUNT_BLOCKED');
 await a.screenshot({path:path.join(out,'permanent.png')});await a.locator('.searcher-ban').filter({hasText:'永久封禁'}).getByRole('button',{name:'解封',exact:true}).click();await a.locator('#searcher-state').filter({hasText:'正常'}).waitFor();
 await a.locator('#searcher-close').click();await a.locator('#account-searcher').click();assert.equal(await a.locator('#searcher-query').inputValue(),'');assert.equal(await a.locator('#searcher-detail').isHidden(),true);
 assert.deepEqual((await db.query('select account_id,data,revision from fr_private.documents order by account_id')).rows,before.map(({account_id,data,revision})=>({account_id,data,revision})));
 assert.deepEqual(errors,[]);const report={result:'passed',temporaryBanAndUnban:true,permanentAssociatedAccounts:2,lostAcknowledgementIdempotent:true,blockedCloudWrites:true,savesPreserved:true,searchReset:true,pageErrors:errors};fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{if(browser)await browser.close();if(db)await db.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
