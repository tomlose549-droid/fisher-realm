const assert=require('node:assert/strict');
module.exports=async function({page,room,enter,left,action,save,saveKey,ready,snap}){
  const items=[{id:'7',name:'罗非鱼',x:0,y:0},{id:'9',name:'豹纹翼甲鲶',x:3,y:1,giftOrigin:'fixture'}];
  const data={inventory:{version:1,items:[],storage:{version:1,boxes:[{unlocked:true,items}]}},discoveries:{version:1,fishIds:[]}};
  const slot={version:1,revision:0,activeId:'1',slots:[{id:'1',createdAt:new Date().toISOString(),data}]};
  await page.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[saveKey,slot]);
  const open=async()=>{
    await page.reload();await ready();await enter();
  };
  const select=async()=>{
    await action('edit');await page.mouse.click(480,110);assert.equal((await room()).selectedId,1);
  };
  const choose=async id=>{
    await page.selectOption('.aq-stock select',id);
    await page.waitForFunction(id=>worldMap.getState().aquarium.layout.objects[0].resident?.id===id,id);
  };
  const current=async()=>(await room()).layout.objects[0].resident;
  const saved=async()=>(await save()).slots[0].data.inventory.storage;
  const models=[];
  page.on('request',r=>{if(r.url().includes('/aquarium-models/'))models.push(new URL(r.url()));});
  await page.reload();await ready();
  assert.equal(models.length,0);
  await page.route('**/aquarium-models/tilapia.glb*',r=>r.fulfill({status:503,body:''}),{times:1});
  await enter();
  assert.equal(models.length,0);
  await select();await page.selectOption('.aq-stock select','7');
  await page.getByText(/模型加载失败，鱼仍在仓库/).waitFor();
  assert.equal(await current(),undefined);
  assert.deepEqual(await save(),slot);
  // Cancel an edit with a slow model in flight. It must not come back
  // into an empty tank, and a second selection reuses the same request.
  let resume;
  const blocked=new Promise(resolve=>{resume=resolve;});
  await page.route('**/aquarium-models/tilapia.glb*',async route=>{
    await blocked;await route.continue();
  },{times:1});
  models.length=0;
  const requested=page.waitForRequest('**/aquarium-models/tilapia.glb*');
  await page.selectOption('.aq-stock select','7');await requested;
  assert.ok(await page.locator('#aquarium [data-action="save"]').isDisabled());
  await action('cancel');await select();
  assert.equal(await current(),undefined);
  await page.selectOption('.aq-stock select','7');resume();
  await page.waitForFunction(()=>worldMap.getState().aquarium.layout.objects[0].resident?.id==='7');
  assert.equal(models.length,1);
  assert.ok(models.every(url=>url.searchParams.has('v')));
  await action('copy');
  const tanks=(await room()).layout.objects.filter(o=>o.type==='wide');
  assert.equal(tanks.length,2);
  assert.equal(tanks.filter(o=>o.resident).length,1);
  assert.equal(await page.locator('.aq-stock option[value="7"]').count(),0);
  await action('undo');
  await page.locator('.aq-water input').press('Home');
  const min=Number(await page.locator('.aq-water input').getAttribute('min'));
  assert.ok(min>0&&min<100);
  assert.equal((await room()).layout.objects[0].fill,min);
  assert.equal((await current()).id,'7');
  assert.ok(await page.locator('[data-action="watch"]').isEnabled());
  await action('watch');await page.waitForTimeout(240);await snap('fish-shallow');
  await action('preview');
  assert.deepEqual((await saved()).boxes[0].items,items);
  await action('undo');
  assert.equal((await current()).id,'7');await action('undo');assert.equal(await current(),undefined);
  await action('redo');await action('watch');await page.waitForTimeout(160);await snap('fish-tilapia');
  await action('watch');await snap('fish-tank');await action('cancel');
  assert.deepEqual((await saved()).boxes[0].items,items);
  await select();await choose('9');await action('watch');await page.waitForTimeout(250);
  await snap('fish-pleco');await action('save');
  assert.equal((await saved()).boxes[0].items.length,1);
  assert.equal((await saved()).aquariumFish[0].giftOrigin,'fixture');
  assert.equal(models.length,2);
  await action('exit');await left();
  // A failed resident download cannot block entry or erase a saved fish.
  const stored=await save();
  let unblock;
  const delayed=new Promise(resolve=>{unblock=resolve;});
  await page.route('**/aquarium-models/leopard-pleco.glb*',async r=>{
    await delayed;await r.continue();
  },{times:1});
  const pending=page.waitForRequest('**/aquarium-models/leopard-pleco.glb*');
  await open();await pending;
  await action('exit');await left();unblock();
  assert.deepEqual(await save(),stored);
  await page.route('**/aquarium-models/leopard-pleco.glb*',r=>r.fulfill({status:503,body:''}),{times:1});
  models.length=0;
  await open();assert.equal((await current()).id,'9');
  await select();await page.getByRole('button',{name:'重新加载',exact:true}).click();
  await page.getByRole('button',{name:'观察游姿',exact:true}).waitFor();
  assert.equal(models.length,2);
  assert.ok(models.every(url=>url.pathname.endsWith('/leopard-pleco.glb')));
  assert.deepEqual(await save(),stored);
  await action('cancel');
  await select();await action('returnFish');await choose('7');
  await page.locator('.aq-water input').press('Home');
  await action('save');
  assert.equal((await saved()).boxes[0].items[0].giftOrigin,'fixture');
  await action('exit');await left();await open();
  assert.equal((await current()).id,'7');
  assert.equal((await room()).layout.objects[0].fill,min);
  await select();await action('returnFish');
  assert.equal(await page.locator('.aq-water input').getAttribute('min'),'0');
  await page.locator('.aq-water input').press('Home');
  assert.equal((await room()).layout.objects[0].fill,0);
  await action('save');
  assert.deepEqual((await saved()).boxes[0].items.sort((a,b)=>a.id-b.id),items);
  await action('exit');await left();
  const collection=[['尼罗罗非鱼','nile-tilapia'],['普通鲤鱼','common-carp'],['黑莓鲈','blackberry'],
    ['欧洲河鲈','european-perch'],
    ['红耳太阳鱼','redear'],
    ['草鱼','grass-carp'],
    ['蓝鳃太阳鱼','bluegill'],
    ['白鮰','white-catfish'],
    ['玛雅慈鲷','mayan-cichlid'],
    ['黄鲶','yellow-bullhead']];
  const backwater=[
    ['斑点叉尾鮰','channel-catfish'],
    ['地图鱼','oscar'],
    ['美洲鳗鲡','american-eel'],
    ['行走鲶','walking-catfish'],
    ['湖吸口鱼','lake-sucker'],
    ['金色闪光鲦','shiner'],
    ['大口黑鲈','largemouth-bass'],
    ['弓鳍鱼','bowfin'],
    ['非洲宝石慈鲷','african-jewel-cichlid']
  ];
  const ambush=[
    ['红鳍狗鱼','redfin-pickerel'],['杰克登普西慈鲷','jack-dempsey'],['孔雀鲈','peacock-bass'],
    ['链纹狗鱼','chain-pickerel'],['佛罗里达雀鳝','florida-gar'],['长吻雀鳝','longnose-gar']
  ];
  for(const batch of [collection,backwater,ambush]){
    const stock=batch.map(([name],i)=>({id:String(15+i),name,x:5*(i%2),y:2*Math.floor(i/2)}));
    data.inventory.storage.boxes[0].items=stock;
    await page.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[saveKey,slot]);
    models.length=0;
    await open();
    assert.equal(models.length,0);
    for(const [i,[name,image]] of batch.entries()){
      await select();
      if(i)await action('returnFish');
      await choose(stock[i].id);
      assert.ok(models.some(url=>url.pathname.endsWith('/'+image+'.glb')));
      await action('watch');
      await page.waitForTimeout(image==='common-carp'?2100:670);
      assert.equal((await current()).name,name);
      assert.ok(await page.locator('.aq-specimen img').evaluate(img=>img.naturalWidth>0));
      await snap('fish-'+image);
      await action('save');
      assert.equal((await saved()).boxes[0].items.length,batch.length-1);
      await action('exit');await left();models.length=0;await open();
      await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('/aquarium-models/')));
      assert.equal(models.length,1);
      assert.ok(models[0].pathname.endsWith('/'+image+'.glb'));
      assert.deepEqual(await current(),{id:stock[i].id,name});
    }
    await select();await action('returnFish');await action('save');
    assert.deepEqual((await saved()).boxes[0].items.sort((a,b)=>a.id-b.id),stock);
    await action('exit');await left();
  }
  console.log('PASS aquarium fish transfer, undo, redo, cancel, preview, save, reload, replace and return');
};
