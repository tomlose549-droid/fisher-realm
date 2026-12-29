// Drive the public editor with an isolated, empty 10 m test gallery.
const assert=require('node:assert/strict');
module.exports=async function collection({page,save,saveKey,ready,enter,room,action,click,snap,left,out}){
  const slots=await save();
  slots.slots[0].data.aquarium={version:2,objects:[]};
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,slots]);
  await page.reload();await ready();await enter();await action('edit');
  const catalog=[];
  async function filter(tab,count){
    const section=page.locator('[data-tab="'+tab+'"]');
    await section.locator('.aq-new input').check();
    const buttons=section.locator('[data-add]:visible:has(img)');
    assert.equal(await buttons.count(),count);
    const entries=await buttons.evaluateAll(nodes=>nodes.map(b=>({
      type:b.dataset.add,name:b.textContent,img:b.querySelector('img').src
    })));
    catalog.push(...entries);
    return entries;
  }
  async function place(type,x,z,centerZ=0,percent){
    await click('[data-add="'+type+'"]');
    if(percent)await page.locator('.aq-size input').fill(String(percent));
    const {layout,tankId,selectedId,scale}=await room();
    const list=tankId?layout.objects.find(o=>o.id===tankId).items:layout.objects;
    const obj=list.find(o=>o.id===selectedId);
    assert.equal(obj?.type,type);
    const b=await page.locator('#aquarium canvas').boundingBox();
    const pixel=(x,z)=>[b.x+b.width/2+scale*x,b.y+b.height/2+scale*(z-centerZ)];
    await page.mouse.move(...pixel(obj.x,obj.z));await page.mouse.down();
    await page.mouse.move(...pixel(x,z),{steps:3});await page.mouse.up();
    const moved=(await room()).layout;
    const item=(tankId?moved.objects.find(o=>o.id===tankId).items:moved.objects).find(o=>o.id===obj.id);
    assert.ok(Math.hypot(item.x-x,item.z-z)<.1,type+' was not placed '+JSON.stringify(item));
  }
  const nature=['anubias','dragonRidge','tangledRoots','pebbleBar','tigerLotus'];
  const percentages=[44,47,59,48,46];
  await place('wide',0,-2);await action('inside');await click('[data-tier=large]');
  for(const [i,type] of nature.entries()){
    await place(type,(i-2)*.68,[.03,-.08,.04,.12,-.06][i],0,percentages[i]);
  }
  await action('left');await action('undo');
  const row=(await room()).layout;
  assert.deepEqual(row.objects[0].items.map(o=>o.type),nature);
  assert.deepEqual(row.objects[0].items.map(o=>o.scale),percentages.map(p=>p/100));
  await action('copy');assert.equal((await room()).layout.objects[0].items.length,6);
  await action('undo');assert.deepEqual((await room()).layout,row);
  await action('preview');await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
  await snap('natural1243');await action('save');await action('exit');await left();
  await page.reload();await ready();await enter();assert.deepEqual((await room()).layout,row);
  await action('exit');await left();
  console.log('PASS five natural aquascapes, scaling, rotation, copy, undo, save and reload');
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,slots]);
  await page.reload();await ready();await enter();await action('edit');
  await place('vista',0,-3.35);await action('inside');
  const scenes=await filter('ornaments',30);
  const locations={
    beacon:[-2.12,-.41],wreck:[-1.21,-.36],torii:[.08,-.48],pagoda:[.74,-.39],
    ruins:[1.59,-.38],fanCoral:[-1.78,.35],tubes:[-1.3,.14],treasure:[-.89,.5],
    divingBell:[.36,.38],anchor:[-.43,.29],plates:[2.06,.27],submarine:[1.07,.41]
  };
  for(const {type} of scenes)if(locations[type])await place(type,...locations[type]);
  await action('preview');await page.locator('.aq-water input').fill('68');await snap('reef117');
  await action('preview');await action('up');
  const furniture=(await filter('furniture',14)).filter(o=>!['partition','whaleSong','mapleGarden','clipper','orrery','pearlShell','seaNettle'].includes(o.type));
  const positions=[[-2.36,-.78],[-1.34,-.94],[-3.55,-3.8],[2.39,-1.05],[3.34,-3.72],[1.32,-1.48],[-3.45,-2]];
  for(const [i,{type}] of furniture.entries())await place(type,...positions[i]);
  await action('walls');
  const walls=(await filter('walls',11)).slice(0,6);
  for(const [i,{type}] of walls.entries())await place(type,[-3.61,-2.26,-.98,.45,1.83,3.43][i],-4.936);
  assert.equal(new Set(catalog.map(o=>o.type)).size,55);
  assert.equal(new Set(catalog.map(o=>o.img)).size,55);
  const sheet=await page.context().browser().newPage();
  await sheet.setViewportSize({width:1100,height:935});
  await sheet.setContent('<style>body{background:#173e40;color:#fff9e4;margin:28px;font:17px Microsoft YaHei,sans-serif}h2{font-size:24px;font-weight:500;letter-spacing:2px}main{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}div{background:#f0f5f0;color:#173e40;text-align:center;padding:6px 0 12px;border-radius:12px}img{display:block;margin:0 auto 4px}</style><h2>水族馆　·　缸内造景 / 展厅摆件 / 墙饰</h2><main></main>');
  await sheet.evaluate(async entries=>{
    for(const {name,img} of entries){
      const d=document.createElement('div'),image=new Image();image.src=img;await image.decode();
      d.append(image,name);document.querySelector('main').append(d);
    }
  },catalog);
  await sheet.screenshot({path:out+'/collection117.jpg',quality:95,fullPage:true});await sheet.close();
  await action('preview');await action('save');
  await page.keyboard.down('s');
  await page.waitForFunction(()=>worldMap.getState().aquarium.position.z>=4.2);
  await page.keyboard.up('s');
  await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
  await snap('hall117');
  const draft=(await room()).layout;
  assert.equal(draft.objects.length,14);assert.equal(draft.objects[0].items.length,12);
  await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual((await room()).layout,draft);await action('exit');await left();
  console.log('PASS 55 collection thumbnails, filters, free placement, save and reload');
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,slots]);
  await page.reload();await ready();await enter();await action('edit');
  await place('wide',0,-2);await action('inside');await click('[data-tier=large]');
  const plants=['pennywort','rotala','corkscrew','cabomba'];
  for(const [i,type] of plants.entries()){
    await place(type,[-1.23,-.4,.38,1.18][i],0);
    await page.locator('.aq-size input').fill(String([51,56,60,52][i]));
    await action('left');
  }
  const planted=(await room()).layout;
  assert.deepEqual(planted.objects[0].items.map(o=>o.type),plants);
  assert.ok(planted.objects[0].items.every(o=>o.tier==='large'&&o.yaw>0));
  await action('copy');await action('undo');assert.deepEqual((await room()).layout,planted);
  await page.locator('.aq-scroll').evaluate(el=>el.scrollTop=0);
  await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
  await snap('plants121-plan');await action('preview');await snap('plants121');
  await action('save');await action('exit');await left();await page.reload();await ready();await enter();
  assert.deepEqual((await room()).layout,planted);await action('exit');await left();
  console.log('PASS four aquatic plants, independent placement, scaling, rotation, copy, undo and reload');
  const {rectangle}=await import('../../aquarium-plots.js');
  slots.slots[0].data.aquarium={version:3,active:0,plots:[{version:2,mask:rectangle(26,24,12),objects:[]}]};
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,slots]);
  await page.reload();await ready();await enter();await action('edit');
  await click('[data-add=ocean]');await action('inside');
  await place('giantKelp',0,0);
  const kelp=(await room()).layout.objects[0].items[0];
  assert.equal(kelp.tier,'titan');assert.equal(kelp.scale,1);
  await place('giantKelp',-3.6,-1);await page.locator('.aq-size input').fill('75');await action('left');
  await place('giantKelp',3.8,1);await page.locator('.aq-size input').fill('60');await action('right');
  await action('preview');await snap('kelp122');await action('preview');await action('up');
  await click('[data-add=nano]');await action('inside');
  const anemones=['bubbleTip','violetTip','mintCarpet'];
  for(const [i,type] of anemones.entries())await place(type,(i-1)*.11,i===1?-.057:.045);
  const reef=(await room()).layout,group=reef.objects[1].items;
  assert.deepEqual(group.map(o=>o.type),anemones);
  assert.ok(group.every(o=>o.tier==='small'&&o.scale===1));
  await action('preview');await snap('anemones122');await action('preview');
  await click('[data-tier=micro]');await click('[data-add=bubbleTip]');
  assert.equal((await room()).layout.objects[1].items.at(-1).tier,'micro');
  await action('undo');await action('save');
  assert.equal((await room()).mode,'walk',await page.innerText('#aquarium [role=status]'));
  await action('exit');await left();
  await page.reload();await ready();await enter();assert.deepEqual((await room()).layout,reef);
  await action('exit');await left();
  console.log('PASS giant kelp, three small anemones, manual tier override, save and reload');
  const startHall=async(mask)=>{
    const layout={version:2,mask,wall:'slate',objects:[]};
    slots.slots[0].data.aquarium=mask?{version:3,active:0,plots:[layout]}:layout;
    await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[saveKey,slots]);
    await page.reload();await ready();await enter();await action('edit');
  };
  const floor=async()=>(await room()).layout.objects;
  const tallHall='@[9,[[-8,-15,8,5]]]';
  async function lookUp(pixels){
    await page.mouse.move(640,370);await page.mouse.down();
    await page.mouse.move(640,370-pixels,{steps:3});await page.mouse.up();
    await page.waitForFunction(()=>worldMap.getState().aquarium.position.pitch>0);
  }
  for(const type of ['whaleSong','clipper','mapleGarden']){
    await startHall(tallHall);
    await place(type,0,-9.5,-5);
    assert.equal((await floor())[0].scale,3);
    assert.equal(await page.locator('.aq-size input').getAttribute('max'),'300');
    await page.locator('.aq-size input').fill('150');
    assert.equal((await floor())[0].scale,1.5);
    await page.locator('.aq-size input').fill('300');
    assert.equal((await floor())[0].scale,3);
    await page.locator('.aq-size input').fill('65');await action('left');
    await action('copy');assert.equal((await floor()).length,2);
    await action('undo');await action('undo');await action('undo');
    assert.equal((await floor())[0].scale,3);
    const draft=(await room()).layout;
    await action('save');await action('exit');await left();await page.reload();await ready();await enter();
    assert.deepEqual((await room()).layout,draft);
    await lookUp(78);
    await snap('triple-'+type);
    for(const y of [350,390,450,520,560]){
      await page.mouse.click(640,y);
      if((await room()).interaction.target===1)break;
    }
    assert.equal((await room()).interaction.target,1);
    await click('#aquarium [data-use]');assert.equal((await room()).position.inspect,1);
    await snap('inspect-'+type);await click('#aquarium [data-dismiss]');
    await action('exit');await left();
  }
  await startHall(tallHall);
  const trio=['orrery','pearlShell','seaNettle'];
  for(const [i,type] of trio.entries())await place(type,(i-1)*4.4,-5.2,-5);
  assert.ok((await floor()).every(o=>o.scale===3));
  await action('save');await page.locator('#aquarium [role=status]').waitFor({state:'hidden'});
  await lookUp(44);
  await snap('triple-large');await action('exit');await left();
  await page.reload();await ready();await enter();
  assert.deepEqual((await floor()).map(o=>o.type),trio);
  assert.ok((await floor()).every(o=>o.scale===3));
  await action('edit');await place('cube',0,-10,-5);await action('inside');
  await click('[data-add=slate]');
  assert.equal(await page.locator('.aq-size input').getAttribute('max'),'100');
  for(const type of [...trio,'whaleSong','clipper','mapleGarden']){
    assert.equal(await page.locator('[data-tab=ornaments] [data-add='+type+']').count(),0);
  }
  await action('cancel');await action('exit');await left();
  await startHall('0'.repeat(30)+'0001111000'.repeat(7));
  await click('[data-add=clipper]');
  assert.equal((await floor())[0].scale,1.09);
  assert.equal(await page.locator('.aq-size input').getAttribute('max'),'109');
  await action('cancel');await action('exit');await left();
  // The original 3.4 m sculpture fits at 53% with clearance in a 2 m hall.
  await startHall('0'.repeat(30)+'0000110000'.repeat(7));
  await click('[data-add=whaleSong]');
  assert.equal((await floor())[0].scale,.53);
  await action('save');
  assert.equal((await room()).mode,'walk',await page.innerText('#aquarium [role=status]'));
  await action('exit');await left();
  await page.reload();await ready();await enter();
  assert.equal((await floor())[0].scale,.53);
  await action('exit');await left();
  console.log('PASS six floor exhibits, gallery inspection, resizing, copy, undo, reload and tank exclusion');
};
