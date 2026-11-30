// Local PostgreSQL UI regression by default; opt-in real Supabase gateway/CORS check.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const live=process.env.FISHER_REALM_LIVE_SOCIAL==='1',root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa',live?'social-live':'social');fs.mkdirSync(out,{recursive:true});
const tag=Date.now().toString(36).slice(-6),names=['QA'+tag+'A','QA'+tag+'B'],password='0'+require('node:crypto').randomInt(1000000,9999999);
const records={createdAt:new Date().toISOString(),accounts:[],devices:[],names};
const saveRecords=()=>fs.writeFileSync(path.join(out,'test-records.json'),JSON.stringify(records,null,2));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.wav':'audio/wav','.glb':'model/gltf-binary','.ktx2':'application/octet-stream','.wasm':'application/wasm','.hdr':'application/octet-stream'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://local').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name)),relative=path.relative(root,file);if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(path.sep).some(p=>p.startsWith('.'))||!mime[path.extname(file)])return res.writeHead(403).end();res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}).end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{
 let db,call,browser;const errors=[];
 try{
  if(!live)({db,call}=await(await import('../helpers/cloud-db.js')).cloudDatabase());
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const record=async response=>{try{if(!response.url().endsWith('/rest/v1/rpc/fr_account')||response.request().method()!=='POST')return;const body=response.request().postDataJSON();if(body.action!=='auth'||!records.names.includes(body.p.name))return;const result=await response.json();if(result.ok){if(!records.accounts.some(a=>a.id===result.profile.id))records.accounts.push({id:result.profile.id,name:result.profile.name});if(!records.devices.includes(body.p.device))records.devices.push(body.p.device);saveRecords();}}catch{}};
  async function pageIn(c){const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);return p;}
  async function context(){const c=await browser.newContext({viewport:{width:1440,height:1000}});c.on('response',record);
   if(!live){await c.route('**/cloud-config.js*',r=>r.fulfill({contentType:'text/javascript',body:"export const CLOUD_CONFIG={url:'https://social.test',publicKey:'sb_publishable_test'};"}));
    await c.route('https://social.test/**',async r=>{const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});const {action,p}=r.request().postDataJSON(),result=await call(action,p);if(c.dropSend&&action==='social'&&p.op==='send'){c.dropSend=false;return r.abort('failed');}return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});});}
   return {c,p:await pageIn(c)};
  }
  const open=p=>p.locator('#world-account').click();
  async function login(p,name){await open(p);await p.locator('#account-login-name').fill(name);await p.locator('#account-login-password').fill(password);await Promise.all([p.waitForEvent('domcontentloaded'),p.locator('#account-login-submit').click()]);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);}
  const a=await context(),b=await context();
  await login(a.p,names[0]);await login(b.p,names[1]);
  await open(a.p);await a.p.locator('#social-search').click();await a.p.locator('#social-query').fill(names[1]);await a.p.locator('#social-search-form button').click();
  await a.p.locator('.social-person').getByRole('button',{name:'加好友',exact:true}).click();await a.p.getByRole('button',{name:'已申请',exact:true}).waitFor();
  await open(b.p);await b.p.locator('#social-requests').click();const request=b.p.locator('.social-person').filter({hasText:names[0]});await request.waitFor();
  assert.equal(await b.p.locator('#social-requests').evaluate(n=>n.classList.contains('has-request')),true);
  await request.getByRole('button',{name:'同意',exact:true}).click();await b.p.locator('#social-friends').click();await b.p.locator('.social-person').getByRole('button',{name:'聊天',exact:true}).waitFor();
  await a.p.locator('#social-friends').click();await a.p.locator('.social-person').getByRole('button',{name:'聊天',exact:true}).click();
  const text='<img src=x onerror=alert(1)> 你好';await a.p.locator('#social-text').fill(text);await a.p.locator('#social-send').click();await a.p.locator('.social-message p').filter({hasText:text}).waitFor();
  await b.p.locator('.social-person').getByRole('button',{name:/聊天/}).click();await b.p.locator('.social-message p').filter({hasText:text}).waitFor();assert.equal(await b.p.locator('#social-messages img').count(),0);
  if(!live){a.c.dropSend=true;await a.p.locator('#social-text').fill('响应丢失重试');await a.p.locator('#social-send').click();await a.p.locator('#social-error').filter({hasText:'连接不到'}).waitFor();assert.equal(await a.p.locator('#social-text').inputValue(),'响应丢失重试');await a.p.locator('#social-send').click();await a.p.locator('.social-message p').filter({hasText:'响应丢失重试'}).waitFor();assert.equal((await db.query("select count(*)::int n from fr_private.messages where body='响应丢失重试'")).rows[0].n,1);}
  await b.p.close();await a.p.locator('#social-text').fill('离线消息');await a.p.locator('#social-send').click();await a.p.locator('.social-message p').filter({hasText:'离线消息'}).waitFor();
  b.p=await pageIn(b.c);await open(b.p);await b.p.locator('.social-person').getByRole('button',{name:/聊天/}).click();await b.p.locator('.social-message p').filter({hasText:'离线消息'}).waitFor();
  await a.p.locator('#social-profile').click();await a.p.locator('#social-default-avatar').waitFor();await a.p.locator('#social-new-name').fill(names[1]);await a.p.locator('#social-rename').click();await a.p.locator('#social-error').filter({hasText:'同名字'}).waitFor();
  const renamed='QA'+tag+'R';await a.p.locator('#social-new-name').fill(renamed);await a.p.locator('#social-rename').click();await a.p.waitForFunction(name=>document.querySelector('#account-name').textContent===name,renamed);assert.equal(await a.p.locator('#social-rename').isDisabled(),true);
  await b.p.locator('#social-friends').click();await b.p.locator('.social-person strong').filter({hasText:renamed}).waitFor();
  assert.equal(await a.p.locator('.account-slot').count(),1);assert.deepEqual(errors,[]);
  await a.p.screenshot({path:path.join(out,'profile.png')});await b.p.screenshot({path:path.join(out,'friends.png')});
  const report={result:'passed',realCloud:live,apiInterception:!live,friendRequestAndAccept:true,goldRequestBadge:true,friendOnlyTextChat:true,literalHTMLSafe:true,offlineHistoryPreserved:true,renameUniqueAndCooldown:true,stableAccountSave:true,retryWithoutDuplicate:!live?'passed':'covered by local SQL browser test',pageErrors:errors};fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{saveRecords();if(browser)await browser.close();if(db)await db.close();if(server.listening)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
