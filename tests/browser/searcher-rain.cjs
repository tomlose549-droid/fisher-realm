// Standalone terminal only. Mock directory requests and block external traffic.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa','rain');
const site='http://127.0.0.1:4455/';
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'};
async function check(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:960}}),errors=[],calls=[];
    p.on('pageerror',e=>errors.push(e.message));
    const people=['碧海','北岸钓手','小鱼','晚风','River','海盐'].map((name,i)=>({name,id:String(i+1)}));
    await p.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.origin+'/'!==site)return r.abort();
      if(url.pathname==='/cloud-config.js')return r.fulfill({contentType:types['.js'],
        body:"export const CLOUD_CONFIG={url:'https://test.invalid',publicKey:'sb_publishable_test'};"});
      const file=path.resolve(root,'.'+url.pathname),type=types[path.extname(file)];
      if(!type||path.relative(root,file).startsWith('..'))return r.abort();
      return r.fulfill({path:file,contentType:type});
    });
    await p.route('https://test.invalid/**',r=>{
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};
      if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
      const {action,p}=r.request().postDataJSON();calls.push(action);
      const matches=people.filter(row=>row.name.includes(p.query));
      return r.fulfill({headers,json:{ok:true,total:matches.length,people:matches,hasMore:false,serverTime:new Date().toISOString()}});
    });
    await p.goto(site+'searcher.html');
    await p.locator('.person-select').first().waitFor({timeout:8000});
    const column=p.locator('.console-hero .digit-rain span').first(),button=p.locator('#digit-toggle');
    const transform=()=>column.evaluate(el=>getComputedStyle(el).transform);
    const moving=initial=>p.waitForFunction(t=>getComputedStyle(document.querySelector('.console-hero .digit-rain span')).transform!==t,initial,{timeout:4000});
    await moving(await transform());
    await p.screenshot({path:path.join(out,'terminal.png')});
    await button.click();await p.waitForTimeout(100);
    const paused=await transform();await p.waitForTimeout(200);assert.equal(await transform(),paused);
    await button.press('Enter');await moving(paused);
    await p.locator('#searcher-query').fill('小鱼');await p.locator('#searcher-query').press('Enter');
    await p.waitForFunction(()=>document.querySelectorAll('.person-select').length===1);
    assert.match(await p.locator('.person-select').textContent(),/小鱼/);
    await p.setViewportSize({width:390,height:844});
    await p.screenshot({path:path.join(out,'narrow.png')});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await p.emulateMedia({reducedMotion:'reduce'});
    assert.ok(await button.isHidden());
    assert.equal(await column.evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.deepEqual(calls,['directory','directory']);
    assert.deepEqual(errors,[]);
    console.log('PASS animated, paused, keyboard resume, search, narrow screen and reduced motion');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
