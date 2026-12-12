const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const enterLake=require('./enter-lake.cjs');

async function verify(url,autoplay){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
    args:['--enable-unsafe-swiftshader','--autoplay-policy='+(autoplay?'no-user-gesture-required':'document-user-activation-required')]});
  try{
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(autoplay=>{
      localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality:'low'}));
      window.tracks=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        if(this.src.includes('/audio/lowkey-lofi.mp3')&&!tracks.includes(this)){
          tracks.push(this);
          if(!autoplay)return Promise.reject(new DOMException('Gesture required','NotAllowedError'));
        }
        return play.call(this);
      };
    },autoplay);
    await page.goto(url);
    await page.waitForFunction(()=>window.worldMap?.getState().ready);
    if(!autoplay){
      assert.equal(await page.evaluate(()=>tracks[0].paused),true);
      await page.locator('#world-lake-point').click();
      await page.locator('#world-preview').waitFor({state:'visible'});
    }
    await page.waitForFunction(()=>tracks[0]?.currentTime>0.1);
    const info=await page.evaluate(()=>{
      const music=tracks[0];
      return {loop:music.loop,duration:music.duration,volume:music.volume,src:music.src};
    });
    console.log({autoplay,...info});
    assert.ok(info.loop&&info.duration>209&&info.duration<210);
    assert.ok(info.volume>0&&info.volume<1);
    assert.equal(new URL(info.src).searchParams.get('v'),require('../../package.json').version);
    if(autoplay){
      // The local launchers serve complete files without byte ranges. Play through
      // the real end of the recording rather than relying on seeking.
      await page.evaluate(()=>{tracks[0].playbackRate=12;});
      await page.waitForFunction(()=>tracks[0].currentTime>204);
      await page.waitForFunction(()=>!tracks[0].paused&&tracks[0].currentTime>0.1&&tracks[0].currentTime<10);
    }else{
      const before=await page.evaluate(()=>tracks[0].currentTime);
      await enterLake(page);
      await page.locator('#backpack-toggle').click();
      await page.locator('#inventory-close').click();
      await page.locator('#warehouse-toggle').click();
      await page.locator('#warehouse-dialog').waitFor({state:'visible'});
      assert.equal(await page.evaluate(()=>worldMap.getState().screen),'world');
      assert.ok(await page.evaluate(t=>tracks[0].currentTime>t&&!tracks[0].paused,before));
    }
    assert.equal(await page.evaluate(()=>tracks.length),1);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}

(async()=>{
  const server=spawn(process.execPath,['server.cjs'],{cwd:path.resolve(__dirname,'../..'),env:{...process.env,PORT:'15736'},windowsHide:true});
  try{
    const [data]=await once(server.stdout,'data');
    const url=data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    await verify(url,false);
    await verify(url,true);
  }finally{server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
