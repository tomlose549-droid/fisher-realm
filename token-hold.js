import {ESPORTS_TOKEN} from './redeem-codes.js';

export function ownsToken(model){
  const token=item=>item.name===ESPORTS_TOKEN.name;
  return model.inventory.items.some(token)||model.boxes.some(box=>box.unlocked&&box.items.some(token));
}

// Listen only on normal storage dialogs. Drag, release and selling take precedence.
export function bindTokenHold(dialog,enter){
  let hold=null;
  function cancel(){
    if(!hold)return;
    clearTimeout(hold.timer);hold.card.classList.remove('token-holding');hold=null;
  }
  dialog.addEventListener('pointerdown',e=>{
    cancel();
    const card=e.target.closest('[data-item-kind="token"]');
    if(!card||card.dataset.itemName!==ESPORTS_TOKEN.name||e.button!==0||!e.isPrimary||dialog.classList.contains('selling'))return;
    card.classList.add('token-holding');
    hold={card,id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
      cancel();
      if(card.isConnected&&dialog.open&&!dialog.classList.contains('selling')&&card.hasPointerCapture(e.pointerId))enter(dialog);
    },800)};
  });
  dialog.addEventListener('pointermove',e=>{
    if(hold&&e.pointerId===hold.id&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>=5)cancel();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture','close'])dialog.addEventListener(event,cancel);
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',cancel);
}
