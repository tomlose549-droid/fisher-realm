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
  const reef=[{id:1,type:'branch',tier:'medium',scale:1,x:0,z:0,yaw:0}];
  await start([tank(1,-2.7,reef)]);
  await page.mouse.click(x,y);
  assert.equal(await page.locator('[data-action=cap]').isVisible(),false);
  assert.equal(await page.locator('[data-action=nest]').isVisible(),false);
  await place('bubbleTip');
  assert.equal((await items()).at(-1).tier,'small');
  await action('preview');await snap('coral-no-platform');
  await action('save');await action('exit');await left();
  await page.reload();await ready();await enter();
  assert.equal((await items()).length,2);
  await action('exit');await left();
  console.log('PASS natural coral, disabled unsupported attachment and animal save');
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
  const colors=['white','wood','sea','linen','slate','blush','lagoon','bamboo'];
  const slot=await save();
  slot.slots[0].data.aquarium={version:2,mask:'1'.repeat(100),wall:'white',light:'day',
    objects:[{id:1,type:'partition',x:-3.5,z:-2.6,yaw:0}]};
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,slot]);
  await page.reload();await ready();await enter();await action('edit');
  async function selectFirst(){
    const canvas=await page.locator('#aquarium canvas').boundingBox(),factor=(await room()).scale;
    await page.mouse.click(canvas.x+canvas.width/2-3.5*factor,canvas.y+canvas.height/2-2.6*factor);
  }
  await selectFirst();
  const paint=c=>click('[data-paint="'+c+'"]'),pieces=async()=>(await room()).layout.objects;
  assert.equal(await page.locator('[data-paint=auto]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.aq-finishes fieldset button').count(),colors.length);
  for(const [i,key] of colors.entries()){
    if(i){await action('extendRight');assert.equal((await pieces()).at(-1).finish,colors[i-1]);}
    await paint(key);assert.equal((await pieces()).at(-1).finish,key);
  }
  await action('copy');assert.equal((await pieces()).at(-1).finish,'bamboo');await action('undo');
  await paint('auto');assert.equal((await pieces()).at(-1).finish,undefined);
  await action('styles');await click('[data-choice=sea]');
  assert.match(await page.innerText('[data-paint=auto]'),/青碧/);
  assert.equal((await pieces())[0].finish,'white');
  await action('undo');await action('undo');
  assert.deepEqual((await pieces()).map(o=>o.finish),colors);
  await page.locator('.aq-scroll').evaluate(el=>el.scrollTop=0);await snap('palette1201');
  await action('save');await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});await snap('walls1201');
  await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual((await pieces()).map(o=>o.finish),colors);
  await action('edit');await selectFirst();await paint('wood');await action('cancel');
  assert.deepEqual((await pieces()).map(o=>o.finish),colors);
  await action('edit');await selectFirst();
  await action('extendRight');assert.equal((await pieces()).length,8);
  assert.match(await page.innerText('#aquarium [role=status]'),/边界/);
  await action('cancel');
  await action('exit');await left();
  console.log('PASS all eight partition finishes, extension, copy, hall following, undo, reload and cancel');
  const panels=Array.from({length:6},(_,i)=>({type:'partition',x:i-3,z:-2,yaw:i===3?Math.PI:0,id:i+1,finish:'lagoon'}));
  panels.push({type:'partition',x:2,z:0,yaw:0,id:7,finish:'lagoon'});
  slot.slots[0].data.aquarium={version:2,objects:panels};
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,slot]);
  await page.reload();await ready();await enter();await action('edit');
  const factor=(await room()).scale;
  await page.mouse.click(x,y-2*factor);await action('extendRight');
  assert.equal((await pieces()).at(-1).x,-4);
  await action('undo');
  async function dragWall(){
    await page.mouse.move(x+2*factor,y);await page.mouse.down();
    await page.mouse.move(x+3.1*factor,y-1.95*factor,{steps:5});await page.mouse.up();
  }
  await dragWall();assert.equal((await pieces()).at(-1).x,3);
  await page.locator('[name=joinWalls]').uncheck();await action('undo');
  await dragWall();assert.ok((await pieces()).at(-1).x>3.04);
  await action('undo');await page.mouse.click(x+2*factor,y);
  await page.locator('[name=joinWalls]').check();await dragWall();
  const joined=await pieces();
  assert.equal(joined[6].x,3);assert.equal(joined[6].z,-2);
  await action('save');await snap('seamless-wall');
  await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual(await pieces(),joined);
  console.log('PASS seamless wall extension, drag snapping, opt out and reload');
  await action('edit');await action('walls');
  const art=['mistPeaks','tideTower','moonJellies','lilyRain','starHarbor'];
  const choosePanel=i=>page.mouse.click(x+i*factor,y-2*factor);
  for(const [i,type] of art.entries()){
    await choosePanel(i-2);await place(type);
    const piece=(await pieces()).at(-1);
    assert.equal(piece.type,type);assert.equal(piece.x,i-2);assert.equal(piece.z,-1.876);
    await page.locator('.aq-mount input').fill('165');
  }
  await action('flipArt');assert.ok(Math.abs((await pieces()).at(-1).z+2.124)<1e-7);
  await action('flipArt');
  await choosePanel(0);await place('clock');
  assert.ok(Math.abs((await pieces()).at(-1).z+2.124)<1e-7);
  await action('flipArt');assert.match(await page.innerText('#aquarium [role=status]'),/重叠/);
  await choosePanel(2);await action('remove');assert.equal((await pieces()).length,13);
  assert.match(await page.innerText('#aquarium [role=status]'),/移走/);
  const decorated=await pieces();
  await page.mouse.move(x+2*factor,y-2*factor);await page.mouse.down();
  await page.mouse.move(x+2*factor,y,{steps:4});await page.mouse.up();
  await action('left');
  const moved=await pieces();
  assert.ok(moved[11].z>0&&moved[11].yaw>0);
  await action('undo');await action('undo');assert.deepEqual(await pieces(),decorated);
  await action('save');assert.equal((await room()).mode,'walk');
  await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual(await pieces(),decorated);
  await page.waitForFunction(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/paintings/')).length>=5);
  await page.mouse.move(640,360);await page.mouse.down();await page.mouse.move(640,318);await page.mouse.up();
  await page.waitForFunction(()=>worldMap.getState().aquarium.position.pitch>0);
  await snap('wall-paintings');
  await action('exit');await left();
  console.log('PASS five framed paintings, both wall faces, move, rotate, delete guard, undo and reload');
};
