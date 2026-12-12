// Exercise the same visible targets as the player, including repeat visits.
module.exports=async function finishWorkbench(page){
  await page.waitForFunction(()=>document.querySelector('#workbench[open]')||!worldMap.getState().busy);
  const dialog=page.locator('#workbench');
  if(!await dialog.count())return;
  const target=dialog.locator('.wb-target');
  for(const item of await dialog.locator('.wb-item').all())await item.dragTo(target);
  if(await dialog.getAttribute('data-mode')==='line'){
    const end=dialog.locator('.wb-end');
    await end.hover();
    await page.mouse.down();
    const rect=await dialog.locator('.wb-stage').boundingBox();
    await page.mouse.move(rect.x+rect.width*.95,rect.y+rect.height*.42,{steps:16});
    await page.mouse.up();
  }
  await dialog.waitFor({state:'detached'});
};
