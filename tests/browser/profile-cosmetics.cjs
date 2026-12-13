// Isolated desktop + public Searcher integration, always using local PostgreSQL.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/profile');
fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.png':'image/png','.mp3':'audio/mpeg','.json':'application/json','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+(req.url==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));
 if(path.relative(root,file).startsWith('..')||!mime[path.extname(file)]||!fs.existsSync(file))return res.writeHead(404).end();
 res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'});
 if(file.endsWith('cloud-config.js'))return res.end("export const CLOUD_CONFIG={url:'https://social.test',publicKey:'sb_publishable_test'};");
 res.end(fs.readFileSync(file));
});
(async()=>{
 const {db,call}=await(await import('../helpers/cloud-db.js')).cloudDatabase();
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const errors=[],issues=[],pictures=[],accounts={};
  async function page(searcher=false){
   const p=await browser.newPage({viewport:{width:1440,height:1024}});
   p.setDefaultTimeout(10000);
   p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(r.url().includes('/profile-images/'))pictures.push(r.url());});
   await p.route('https://social.test/**',async r=>{
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    const body=r.request().postDataJSON(),result=await call(body.action,body.p);
    if(body.action==='auth')accounts[body.p.name]=result;
    if(body.action==='public_searcher'&&body.p.domain==='issue')issues.push(body.p.payload);
    return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});
   });
   await p.goto(url+(searcher?'searcher.html':''));
   return p;
  }
  const ready=p=>p.waitForFunction(()=>window.worldMap&&document.querySelector('#loading').hidden);
  async function login(name){
   const p=await page();await ready(p);await p.click('#world-account');
   await p.fill('#account-login-name',name);await p.fill('#account-login-password','001234');
   await Promise.all([p.waitForEvent('domcontentloaded'),p.click('#account-login-submit')]);await ready(p);
   return p;
  }
  const a=await login('澄海'),b=await login('听潮');
  const owner=accounts['澄海'],friend=accounts['听潮'];
  await call('social',{op:'request',token:owner.token,peer:friend.profile.id});
  await call('social',{op:'accept',token:friend.token,peer:owner.profile.id});
  async function profile(){
   await a.click('#world-account');await a.click('#social-profile');
   await a.locator('#social-profile-name').filter({hasText:'澄海'}).waitFor();
  }
  const count=async n=>a.waitForFunction(n=>document.querySelectorAll('#social-style-choices button').length===n,n);
  const pick=async(type,id)=>{
   await a.locator('#social-style-choices button').filter({hasText:id}).click();
   await a.locator('#social-style-status').filter({hasText:type+'已保存'}).waitFor();
  };
  await profile();await a.click('#social-default-avatar');await count(1);
  assert.equal(await a.locator('#social-profile-view img').count(),0);
  await a.locator('#social-profile-view').screenshot({path:path.join(out,'initial.png')});
  assert.deepEqual(pictures,[]);
  const s=await page(true);await s.click('[data-player="'+owner.profile.id+'"]');
  const form=s.locator('.reward-form');
  async function grant(command,repeat=false){
   await form.locator('[name=command]').selectOption(command);
   assert.equal(await form.locator('[name=slot]').isVisible(),false);
   if(command==='special fisher')await form.screenshot({path:path.join(out,'searcher.png')});
   await form.locator('button').click();
   await form.locator('[role=status]').filter({hasText:repeat?'已拥有':'已发放'}).waitFor();
   assert.deepEqual(issues.at(-1),{command});
  }
  await grant('creator');
  await a.click('#social-friends');await a.click('#social-profile');
  await a.click('#social-default-avatar');await count(2);
  assert.equal(await a.locator('#social-style-choices').getByText('Special Fisher').count(),0);
  assert.equal(await a.locator('#social-preview-avatar img').count(),0);
  await pick('头像','Creator');
  assert.equal(pictures.some(src=>src.includes('special-fisher')),false);
  await grant('special fisher');await grant('creator',true);
  await a.reload();await ready(a);await profile();await a.click('#social-default-card');await count(3);
  await pick('名片','Special Fisher');
  const checkArt=async (p,selector)=>{
   await p.waitForFunction(selector=>{
    const imgs=Array.from(document.querySelectorAll(selector+' img'));
    return imgs.length===2&&imgs.every(img=>img.complete&&img.naturalWidth>0);
   },selector);
   const names=await p.locator(selector+' img').evaluateAll(list=>list.map(img=>new URL(img.src).pathname).sort());
   assert.deepEqual(names,['/profile-images/creator.jpg','/profile-images/special-fisher-card.jpg']);
  };
  await checkArt(a,'.social-card-preview');
  await a.click('#social-default-avatar');await count(3);
  async function decoded(p,selector){
   await p.waitForFunction(selector=>{
    const imgs=[...document.querySelectorAll(selector+' img')];
    return imgs.length>=2&&imgs.every(img=>img.naturalWidth>0&&!img.parentElement.dataset.imageState);
   },selector);
  }
  await decoded(a,'#social-style-choices');
  await a.locator('#social-profile-view').screenshot({path:path.join(out,'avatar.png')});
  await a.click('#social-default-card');await count(3);
  await decoded(a,'#social-style-choices');
  await a.locator('#social-profile-view').screenshot({path:path.join(out,'card.png')});
  await a.setViewportSize({width:390,height:844});
  await a.locator('#social-style-choices').scrollIntoViewIfNeeded();
  assert.ok(await a.locator('.account-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await a.screenshot({path:path.join(out,'narrow.png')});
  await b.click('#world-account');await checkArt(b,'.social-namecard');
  await decoded(b,'.social-namecard');
  await b.locator('#social-root').screenshot({path:path.join(out,'friend.png')});
  await b.click('#social-profile');await b.click('#social-default-avatar');
  assert.equal(await b.locator('#social-style-choices button').count(),1);
  await a.reload();await ready(a);await profile();await checkArt(a,'.social-card-preview');
  await a.click('#social-default-card');await pick('名片','空白名片');
  assert.equal(await a.locator('#social-preview-card img').count(),0);
  assert.equal(await a.locator('#social-preview-avatar img').count(),1);
  await form.locator('[name=command]').selectOption('rich');
  assert.equal(await form.locator('[name=slot]').isVisible(),true);
  await a.close();
  const again=await login('澄海');
  await again.click('#world-account');await again.click('#social-profile');
  await again.locator('#social-preview-avatar img[alt="Creator 头像"]').waitFor();
  assert.equal(await again.locator('#social-preview-card img').count(),0);
  await again.click('#social-default-card');
  await again.locator('#social-style-choices').getByText('Special Fisher').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Passed: blank profile, hidden sets, public issue, duplicate, mixed choices, reload, friend view, narrow viewport, reset.');
 }finally{await browser?.close();await db.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
