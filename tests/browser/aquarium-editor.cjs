const assert=require('node:assert/strict');

module.exports=async function editor({page,room,enter,left,click,action,save}){
  const before=await save();
  await enter();await action('edit');
  const layout=async()=>(await room()).layout;
  const original=await layout();
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const checkTab=async name=>assert.ok(await page.locator('[data-tab="'+name+'"]').isVisible(),name);
  await page.mouse.click(480,110);
  assert.equal((await room()).selectedId,1);
  const angle=page.locator('.aq-angle input'),b=await angle.boundingBox();
  // Real range drag. Chrome sends input twice but can omit change on release.
  const x=b.x+b.width/2,y=b.y+b.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+10,y);
  assert.notEqual((await layout()).objects[0].yaw,0);
  await page.mouse.move(x,y);await page.mouse.up();
  await action('walls');await checkTab('walls');
  assert.deepEqual(await layout(),original);
  assert.ok(await page.locator('[data-action=undo]').isDisabled());

  // Explicitly omit change to cover the same edge case in every browser.
  async function interrupt(selector,end,back=true){
    const old=await layout();
    await page.locator(selector).evaluate((input,{end,back})=>{
      const initial=+input.value;
      const set=value=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));};
      input.focus();set(initial===+input.max?initial-1:initial+1);
      if(back)set(initial);
      if(end==='blur')input.blur();
      else input.dispatchEvent(new PointerEvent(end,{bubbles:true}));
    },{end,back});
    assert.deepEqual(await layout(),old);
  }
  await interrupt('.aq-angle input','pointercancel',false);
  await interrupt('.aq-water input','lostpointercapture');
  await action('styles');await checkTab('styles');await settle();
  const stats=await page.evaluate(async()=>{
    const proto=WebGL2RenderingContext.prototype,originals=new Map();
    let draws=0;
    try{
      for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
        const fn=proto[name];originals.set(name,fn);
        proto[name]=function(...args){if(this.canvas.closest?.('#aquarium'))draws++;return fn.apply(this,args);};
      }
      const tick=()=>new Promise(done=>requestAnimationFrame(done));
      const start=performance.now();
      for(let i=0;i<60;i++)document.querySelector('[data-action='+(i%2?'furniture':'styles')+']').click();
      const ms=Math.round(performance.now()-start);
      await tick();await tick();
      return {ms,draws};
    }finally{for(const [name,fn] of originals)proto[name]=fn;}
  });
  assert.equal(stats.draws,0);await checkTab('furniture');
  await action('inside');await click('[data-tier=micro]');await click('[data-add=moss]');
  await interrupt('.aq-size input','blur');
  await action('sand');await checkTab('sand');await action('ornaments');await checkTab('ornaments');
  await action('undo');assert.deepEqual(await layout(),original);
  await action('up');await action('walls');await click('[data-add=clock]');
  await interrupt('.aq-mount input','pointerup');
  await action('undo');assert.deepEqual(await layout(),original);
  await action('cancel');await action('exit');await left();assert.deepEqual(await save(),before);
  console.log('PASS range release, cancel, capture loss, blur, undo and 60 catalogue changes',stats);
};
