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
  const reef=['slate','branch','fanCoral','plates'].map((type,i)=>({
    id:i+1,type,tier:'medium',scale:1,x:(i-1.5)*.8,z:0,yaw:0
  }));
  await start([tank(1,-2.7,reef)]);
  const pick=i=>page.mouse.click(x+k*reef[i].x,y);
  await pick(0);await action('cap');await place('shell');
  assert.equal((await items()).length,4,'equal diameter rejected');
  await click('[data-tier=small]');await place('shell');
  assert.equal((await items()).at(-1).support,1);
  await action('host');await action('remove');assert.equal((await items()).length,5);
  await stack('jade');assert.equal((await items()).length,5);
  await action('child');await action('detach');assert.ok(!(await items()).at(-1).support);
  await action('undo');assert.equal((await items()).at(-1).support,1);
  await click('[data-tier=titan]');await pick(1);await action('nest');
  assert.equal(await page.locator('[data-tier]:visible').count(),2);
  assert.equal(await page.locator('[data-add]:visible').count(),3);
  await place('bubbleTip');
  const a=(await items()).at(-1);
  assert.equal(a.support,2);assert.equal(a.nest,true);assert.equal(a.tier,'small');
  await action('micro');assert.equal((await items()).at(-1).tier,'micro');
  await action('small');await action('seat');assert.ok(!(await items()).at(-1).nest);
  await action('seat');await action('host');await scale.fill('40');
  assert.equal((await items())[1].scale,1,'shrinking the coral into the animal is blocked');
  await pick(2);await action('cap');await place('violetTip');
  assert.equal((await items()).at(-1).support,3);
  await place('mintCarpet');const carpet=(await items()).at(-1);
  await page.mouse.move(x+carpet.x*k,y+carpet.z*k);await page.mouse.down();
  await page.mouse.move(x+k*reef[3].x,y,{steps:7});await page.mouse.up();
  assert.equal((await items()).at(-1).support,4);assert.equal((await items()).at(-1).nest,true);
  await action('host');await page.keyboard.press('ArrowUp');
  const moved=await items();assert.notEqual(moved[3].z,0);assert.equal(moved.at(-1).z,moved[3].z);
  await action('undo');
  const living=await items();
  await action('child');await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
  await page.locator('.aq-scroll').evaluate(el=>el.scrollTop=0);await snap('reef-editor123');
  await action('preview');await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
  // Sample the actual animated transform uploaded for the first small animal.
  // Front view preserves the local X axis of the unrotated display.
  const dx=await page.evaluate(async()=>{
    const gl=WebGL2RenderingContext.prototype,upload=gl.uniformMatrix4fv,xs=[];
    gl.uniformMatrix4fv=function(location,transpose,m,...args){
      if(this.canvas.closest?.('#aquarium')&&Math.abs(m[0]-.475)<1e-5&&Math.abs(m[12]+.4)<.008)xs.push(m[12]);
      return upload.call(this,location,transpose,m,...args);
    };
    try{
      for(let i=0;i<120&&new Set(xs).size<5;i++)await new Promise(requestAnimationFrame);
    }finally{gl.uniformMatrix4fv=upload;}
    return Math.max(...xs)-Math.min(...xs);
  });
  assert.ok(dx>0&&dx<.016,'living anemone moves near its anchor');
  await snap('reef123');assert.deepEqual(await items(),living);
  await action('save');await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual(await items(),living);
  await action('exit');await left();
  console.log('PASS stone sizing, occupied surfaces, detach, coral crown and pocket, drag, size cap, undo and reload');
  const garden=[];
  function piece(type,x,z,tier='medium',scale=1,extra={}){
    garden.push({id:garden.length+1,type,x,z,tier,scale,yaw:0,...extra});
  }
  piece('sandstone',-.32,0,'large',.5);
  piece('slate',-.32,0,'large',.41);
  piece('branch',-.32,0,'medium',1,{support:2,yaw:-.21});
  piece('bubbleTip',-.32,0,'small',1,{support:3,nest:true});
  piece('plates',.34,.1,'medium',1,{yaw:.2});
  piece('violetTip',.34,.1,'small',1,{support:5});
  piece('fanCoral',.07,-.49);
  piece('mintCarpet',.07,-.49,'small',1,{support:7,nest:true});
  piece('corkscrew',-.56,-.43,'large',.56);
  piece('rotala',.54,-.39,'large',.52);
  piece('pennywort',.62,.43,'small');piece('moss',-.34,.46,'small');
  piece('jade',-.12,.46,'small');piece('cabomba',-.61,.42,'medium',.7);
  await start([{...tank(1,-2.7,garden),type:'cube',bed:'coral'}]);
  assert.deepEqual(await items(),garden);
  await action('preview');await snap('reef-garden123');
  await action('cancel');await action('exit');await left();
  console.log('PASS animated WebGL transform and coral on a two-layer stone support');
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
  await action('exit');await left();
  console.log('PASS all eight partition finishes, extension, copy, hall following, undo, reload and cancel');
};
