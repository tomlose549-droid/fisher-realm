const assert=require('node:assert/strict');
module.exports=async function({page,save,saveKey,ready,enter,room,action,click,snap,left}){
  if(!await save()){
    await enter();await action('edit');await action('styles');await click('[data-choice=lagoon]');
    await action('save');await action('exit');await left();
  }
  const tank={id:1,type:'wide',x:0,z:-2.7,yaw:0,bed:'sand',fill:100,items:[]};
  const item=(id,type,x,z,scale=1)=>({id,type,x,z,scale,yaw:0});
  tank.items=[item(1,'rock',-.99,.09),item(2,'ribbon',-1.45,-.2),item(3,'ruby',1.36,-.2),
    item(4,'branch',.9,-.21),item(5,'moss',.27,.18),item(6,'meadow',-.57,-.28,.7)];
  const fixture=async type=>{
    const data=await save(),o={id:2,type,x:0,z:0,yaw:0};
    const layout={version:2,mask:'1'.repeat(100),wall:'white',light:'day',objects:[tank,o]};
    data.slots[0].data.aquarium=layout;
    await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,data]);
    await page.reload();await ready();await enter();
  };
  const use=()=>click('#aquarium [data-use]'),dismiss=()=>click('#aquarium [data-dismiss]');
  for(const [type,y] of Object.entries({bench:552,lounge:547,lantern:345,radio:496,bookcase:458,telescope:467,tea:576,pot:630,bonsai:540,porcelain:632})){
    await fixture(type);
    const standing=await room();
    await page.mouse.click(640,y);
    if((await room()).interaction.target!==2)await snap('target119');
    const view=await room();
    assert.equal(view.interaction.target,2,type+' target '+JSON.stringify(view.interaction));
    if(type==='lounge')await snap('chair119');
    await use();
    if(['bench','lounge'].includes(type)){
      const seat=await room();
      assert.ok(seat.interaction.seated&&seat.position.eye<1.3);
      await page.mouse.move(600,350);await page.mouse.down();await page.mouse.move(660,334);await page.mouse.up();
      await page.waitForFunction(yaw=>worldMap.getState().aquarium.position.yaw<yaw-.23,seat.position.yaw);
      assert.ok(Math.abs((await room()).position.yaw-seat.position.yaw+.24)<.011);
      if(type==='bench')await snap('seat119');
      await page.keyboard.press('Escape');assert.deepEqual((await room()).position,standing.position);
    }else if(['radio','lantern'].includes(type)){
      const key=type==='radio'?'radio':'lamp';
      assert.equal((await room()).interaction[key],2);await use();assert.equal((await room()).interaction[key],null);
      await use();await dismiss();
    }else if(type==='bookcase'){
      await use();assert.match(await page.innerText('.aq-interact b'),/2 \/ 3/);await dismiss();
    }else{
      if(type==='telescope')assert.ok((await room()).position.zoom>1);
      else assert.equal((await room()).position.inspect,2);
      await page.mouse.move(620,350);await page.mouse.wheel(0,-120);
      await page.waitForFunction(()=>worldMap.getState().aquarium.position.zoom>1);
      if(type==='bonsai')await snap('bonsai119');
      await dismiss();assert.deepEqual((await room()).position,standing.position);
    }
    assert.deepEqual((await room()).layout,standing.layout);
    await action('exit');await left();
    console.log('PASS interaction',type);
  }
  await fixture('bench');
  await page.mouse.click(640,552);await click('[data-rearrange]');assert.equal((await room()).selectedId,2);
  await page.mouse.click(480,171);assert.equal((await room()).selectedId,1);
  await action('inside');await action('sand');
  const sculpt=async()=> (await room()).layout.objects[0].sculpt;
  const paint=async(x,y,endX,ms)=>{
    await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(ms);
    await page.mouse.move(endX,y,{steps:9});await page.mouse.up();
  };
  await page.locator('[aria-label="画笔半径"]').fill('51');
  await page.locator('[aria-label="画笔力度"]').fill('94');
  await action('tilt');
  await paint(265,332,340,900);
  const pile=await sculpt();assert.ok(Math.max(...pile)>22);
  await action('undo');assert.equal(await sculpt(),undefined);
  await action('redo');assert.deepEqual(await sculpt(),pile);
  await page.mouse.move(450,348);await page.mouse.down();await page.keyboard.press('Escape');await page.mouse.up();
  assert.deepEqual(await sculpt(),pile);
  await click('[data-brush=lower]');await paint(265,332,283,120);
  const dug=await sculpt();assert.ok(dug.some((v,i)=>v<pile[i]));
  await click('[data-brush=smooth]');await paint(285,332,308,180);
  assert.notDeepEqual(await sculpt(),dug);
  await action('tilt');await click('[data-brush=raise]');
  await paint(748,357,679,750);
  await page.mouse.move(672,343);await snap('sand119');
  await action('preview');await snap('dunes119');await action('preview');
  await action('save');const saved=(await room()).layout;
  await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual((await room()).layout,saved);
  await action('exit');await left();
  tank.type='round';tank.items=[];
  await fixture('bench');await page.mouse.click(640,552);await click('[data-rearrange]');
  await page.mouse.click(480,171);await action('inside');await action('sand');await action('tilt');
  await page.mouse.click(220,105);assert.equal(await sculpt(),undefined);
  await paint(450,354,664,250);
  const ridge=await sculpt();assert.ok(Math.max(...ridge)>8);
  await action('tilt');await snap('round119');
  await action('cancel');assert.equal(await sculpt(),undefined);
  await action('exit');await left();
  console.log('PASS terrain brushes, cancel stroke, undo, redo, tilted and overhead views, save and reload');
};
