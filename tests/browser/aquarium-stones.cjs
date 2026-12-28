const assert=require('node:assert/strict');
module.exports=async function({page,save,saveKey,ready,enter,room,action,click,snap,left}){
  if(!await save()){
    await enter();await action('edit');await action('styles');await click('[data-choice=lagoon]');
    await action('save');await action('exit');await left();
  }
  const tank=(id,z,items=[])=>({id,type:'wide',x:0,z,yaw:0,fill:100,bed:'sand',items});
  const types=['basaltRock','jade','sandstone','quartz','slate'];
  async function start(objects){
    const data=await save();
    data.slots[0].data.aquarium={version:2,mask:'1'.repeat(100),objects};
    await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,data]);
    await page.reload();await ready();await enter();await action('edit');
    await page.mouse.click(480,171);await action('inside');
  }
  const items=async()=>(await room()).layout.objects[0].items;
  const place=type=>click('[data-add="'+type+'"]');
  const stack=type=>click('[data-stack="'+type+'"]');
  const scale=page.locator('.aq-size input');
  await start([tank(1,-2.7)]);
  await place(types[0]);
  for(const [i,type] of types.slice(1).entries()){
    await stack(type);await scale.fill(String(93-i*9));
  }
  const tower=await items();
  assert.deepEqual(tower.map(o=>o.type),types);
  assert.ok(tower.every(o=>o.x===0&&o.z===0));
  await action('layer');assert.equal((await room()).selectedId,tower[3].id);
  await action('remove');assert.equal((await items()).length,4);
  await action('undo');assert.deepEqual(await items(),tower);
  await page.locator('.aq-scroll').evaluate(el=>el.scrollTop=0);await snap('stones120');
  await place('slate');const o=(await items()).at(-1),k=(await room()).scale;
  await scale.press('Home');
  const box=await page.locator('#aquarium canvas').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x+o.x*k,y+o.z*k);await page.mouse.down();
  await page.mouse.move(x,y,{steps:6});await page.mouse.up();
  assert.equal((await items()).at(-1).x,0);assert.equal((await items()).at(-1).z,0);
  await action('undo');await action('remove');
  assert.deepEqual(await items(),tower);
  await click('[data-tier=small]');
  for(const type of ['sandstone','jade','slate','basaltRock','quartz'])await place(type);
  await action('preview');await snap('pile120');await action('preview');await action('up');
  await place('partition');await action('extendRight');
  const layout=(await room()).layout;
  assert.equal(layout.objects.length,3);assert.equal(layout.objects[2].x-layout.objects[1].x,1);
  await action('save');await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});await snap('wall120');
  await page.keyboard.down('w');await page.waitForFunction(()=>worldMap.getState().aquarium.position.z<.4);
  await page.keyboard.up('w');assert.ok((await room()).position.z>=.299);
  await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual((await room()).layout,layout);
  await action('exit');await left();
  console.log('PASS mixed rock pile, independent layers, drag, one-metre wall, collision and reload');
  const many=Array.from({length:120},(_,i)=>({id:i+1,type:types[i%5],tier:'micro',scale:1,
    x:(i%20-9.5)*.16,z:(Math.floor(i/20)-2.5)*.16,yaw:i*.17}));
  await start([tank(1,-2.7,many.slice(0,119)),tank(2,-1,many)]);
  await click('[data-tier=micro]');await place('jade');
  assert.equal((await items()).length,120);
  await stack('slate');assert.match(await page.innerText('#aquarium [role=status]'),/120/);
  await action('copy');assert.equal((await items()).length,120);
  await action('save');await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual((await room()).layout.objects.map(o=>o.items.length),[120,120]);
  await action('exit');await left();
  console.log('PASS independent 120-item limits, blocked 121st item, both tanks restored');
};
