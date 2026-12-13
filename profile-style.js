import {assetUrl} from './release-assets.js';
import {PROFILE_COMMANDS} from './gift-options.js';

const labels={avatar:'头像',card:'名片'};
const sets={
  creator:{name:'Creator',file:'creator'},
  'special fisher':{name:'Special Fisher',file:'special-fisher'}
};

// Never derive a URL from arbitrary server data. Blank is always available.
function art(kind,id){
  const tile=document.createElement('span');
  tile.className='profile-art profile-'+kind;
  if(!PROFILE_COMMANDS.includes(id)){
    tile.classList.add('is-blank');
    tile.setAttribute('aria-label','空白'+labels[kind]);
    return tile;
  }
  const set=sets[id],img=document.createElement('img');
  img.alt=set.name+' '+labels[kind];
  img.decoding='async';
  img.loading='lazy';
  tile.dataset.imageState='loading';
  img.addEventListener('load',async()=>{
    try{await img.decode();}catch{/* The browser can still present a loaded image. */}
    delete tile.dataset.imageState;
  },{once:true});
  img.addEventListener('error',()=>{tile.dataset.imageState='failed';},{once:true});
  img.src=assetUrl('profile-images/'+set.file+(kind==='card'?'-card':'')+'.jpg');
  tile.append(img);
  return tile;
}

export function personCard(person){
  const card=document.createElement('div'),info=document.createElement('div');
  const name=document.createElement('strong'),presence=document.createElement('small');
  card.className='social-namecard';
  name.textContent=person.name;
  presence.textContent=person.online?'在线':'离线';
  info.append(name,presence);
  card.append(art('avatar',person.avatar),info,art('card',person.card));
  return card;
}

export function createStylePicker($,choose){
  const buttons={avatar:$('default-avatar'),card:$('default-card')};
  const picker=$('style-picker'),choices=$('style-choices'),status=$('style-status');
  let kind=null,profile=null,signature='',navAvatar;
  function open(next){
    kind=next;
    picker.hidden=!kind;
    for(const [key,button] of Object.entries(buttons))button.setAttribute('aria-expanded',String(key===kind));
    choices.replaceChildren();
    if(!kind)return;
    $('style-title').textContent=labels[kind]+'选择';
    choices.dataset.kind=kind;
    const owned=PROFILE_COMMANDS.filter(id=>profile?.ownedStyles?.includes(id));
    for(const id of [null,...owned]){
      const button=document.createElement('button'),label=document.createElement('span');
      const selected=(profile?.[kind]??null)===id;
      button.type='button';
      button.setAttribute('aria-pressed',String(selected));
      label.textContent=(id?sets[id].name:'空白'+labels[kind])+(selected?'  ✓':'');
      button.append(art(kind,id),label);
      button.onclick=()=>{
        if(selected||!profile)return;
        const target=kind;
        status.textContent='正在保存…';
        void choose(target,id);
      };
      choices.append(button);
    }
  }
  function close(){
    const previous=kind;
    open(null);
    if(previous)buttons[previous].focus({preventScroll:true});
  }
  for(const [key,button] of Object.entries(buttons))button.onclick=()=>{
    status.textContent='';
    open(kind===key?null:key);
    if(kind)picker.scrollIntoView({block:'nearest'});
  };
  $('style-close').onclick=close;
  $('profile-view').addEventListener('keydown',event=>{
    if(event.key==='Escape'&&kind){
      event.preventDefault();event.stopPropagation();close();
    }
  });
  function update(next){
    profile=next;
    const current=JSON.stringify([next?.id,next?.avatar,next?.card,next?.ownedStyles]);
    if(navAvatar!==next?.avatar){
      navAvatar=next?.avatar;
      $('nav-avatar').replaceChildren(art('avatar',navAvatar));
    }
    if(current===signature)return;
    signature=current;
    $('preview-avatar').replaceChildren(art('avatar',next?.avatar));
    $('preview-card').replaceChildren(art('card',next?.card));
    if(kind)open(kind);
  }
  return {
    update,
    reset(){open(null);status.textContent='';},
    saved(type,ok){
      status.textContent=ok?labels[type]+'已保存':'';
      if(ok)close();
    }
  };
}
