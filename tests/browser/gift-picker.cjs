// Local PostgreSQL UI regression by default; opt-in real Supabase gateway/CORS check.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const live=process.env.FISHER_REALM_LIVE_SOCIAL==='1',root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa',live?'social-live':'social');fs.mkdirSync(out,{recursive:true});
const tag=Date.now().toString(36).slice(-6),names=['QA'+tag+'A','QA'+tag+'B'],password='0'+require('node:crypto').randomInt(1000000,9999999);
const records={createdAt:new Date().toISOString(),accounts:[],devices:[],names};
const saveRecords=()=>fs.writeFileSync(path.join(out,'test-records.json'),JSON.stringify(records,null,2));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.wav':'audio/wav','.glb':'model/gltf-binary','.ktx2':'application/octet-stream','.wasm':'application/wasm','.hdr':'application/octet-stream','.jpg':'image/jpeg'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://local').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name)),relative=path.relative(root,file);if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(path.sep).some(p=>p.startsWith('.'))||!mime[path.extname(file)])return res.writeHead(403).end();res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}).end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{
 let db,call,browser;const errors=[];
 try{
  if(!live)({db,call}=await(await import('../helpers/cloud-db.js')).cloudDatabase());
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const record=async response=>{try{if(!response.url().endsWith('/rest/v1/rpc/fr_account')||response.request().method()!=='POST')return;const body=response.request().postDataJSON();if(body.action!=='auth'||!records.names.includes(body.p.name))return;const result=await response.json();if(result.ok){if(!records.accounts.some(a=>a.id===result.profile.id))records.accounts.push({id:result.profile.id,name:result.profile.name});if(!records.devices.includes(body.p.device))records.devices.push(body.p.device);saveRecords();}}catch{}};
  async function pageIn(c){const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);return p;}
  async function context(){const c=await browser.newContext({viewport:process.env.GIFTS_MOBILE?{width:390,height:844}:{width:1440,height:1000},isMobile:!!process.env.GIFTS_MOBILE,hasTouch:!!process.env.GIFTS_MOBILE});c.on('response',record);
   if(!live){await c.route('**/cloud-config.js*',r=>r.fulfill({contentType:'text/javascript',body:"export const CLOUD_CONFIG={url:'https://social.test',publicKey:'sb_publishable_test'};"}));
    await c.route('https://social.test/**',async r=>{const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});const {action,p}=r.request().postDataJSON(),result=await call(action,p);if(c.dropSend&&action==='social'&&p.op==='send'){c.dropSend=false;return r.abort('failed');}return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});});}
   return {c,p:await pageIn(c)};
  }
  const open=p=>p.locator('#world-account').click();
  async function login(p,name){await open(p);await p.locator('#account-login-name').fill(name);await p.locator('#account-login-password').fill(password);await Promise.all([p.waitForEvent('domcontentloaded'),p.locator('#account-login-submit').click()]);await p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);}

  const a=await context();
  await a.p.evaluate(async()=>{const {chooseGift}=await import(fisherRelease.assetUrl('gift-panel.js'));const {PlayerStorage}=await import(fisherRelease.assetUrl('storage-rules.js'));const m=new PlayerStorage();m.boxes[1].unlocked=true;m.activeBox=1;m.giveFish('罗非鱼');let first=true;const account={backup:()=>({data:{activeId:'1',slots:[{id:'1',data:{inventory:m.serialize()}}]}}),flush:()=>first?new Promise(r=>window.finishGiftSync=()=>{first=false;r(false);}):Promise.resolve(true),status:()=>({error:'离线测试'})};chooseGift({account,peer:{id:'peer',name:'好友'},settle:async()=>{throw Error('打开界面不应结束钓鱼');}});});
  await a.p.locator('#gift-picker').waitFor({timeout:1000});await a.p.evaluate(()=>finishGiftSync());await a.p.locator('#gift-picker [role=status]').filter({hasText:'离线测试'}).waitFor();await a.p.locator('#gift-picker [data-retry]').click();await a.p.locator('#gift-picker [role=status]').filter({hasText:'点击物品选中'}).waitFor();assert.equal(await a.p.locator('#gift-picker [data-fish-id]').count(),1);assert.equal(await a.p.locator('#gift-picker .gift-boxes [aria-pressed=true]').textContent(),'箱子 2');assert.deepEqual(errors,[]);console.log('Gift picker opens before sync, retains errors and retries in the active box');
 }finally{saveRecords();if(browser)await browser.close();if(db)await db.close();if(server.listening)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
