import {createStylePicker,personCard} from './profile-style.js';
import {chooseGift} from './gift-panel.js';
import {applyGift} from './gift-rules.js';
// Phase 2 UI: text nodes only; no game inventory or save document access.
export function createSocialPanel({account,root,isOpen=()=>true,onRequests=()=>{},schedule=setTimeout,cancel=clearTimeout,settle=async()=>{},reload=()=>location.reload()}={}){
  root.className='social-panel';
  root.innerHTML=`<nav class="social-tabs" aria-label="好友功能">
    <button type="button" id="social-friends">好友</button><button type="button" id="social-search">加好友</button>
    <button type="button" id="social-requests">好友申请 <span id="social-request-count"></span></button>
    <button type="button" id="social-profile" class="social-avatar" aria-label="修改头像、名片和名字"><span id="social-nav-avatar"><span class="avatar-blank"></span></span>个人资料</button></nav>
    <p id="social-status" role="status"></p><p id="social-error" role="alert"></p>
    <form id="social-search-form" hidden><label>搜索玩家名字<input id="social-query" maxlength="40" placeholder="输入连续包含的名字；留空显示在线玩家"></label><button type="submit">搜索</button></form>
    <section id="social-list" aria-live="polite"></section><button type="button" id="social-more" hidden>加载更多玩家</button>
    <section id="social-profile-view" hidden>
      <h4>个人资料</h4>
      <div class="social-card-preview">
        <div id="social-preview-card"></div>
        <div id="social-preview-avatar"></div>
        <strong id="social-profile-name"></strong>
      </div>
      <div class="style-actions">
        <button type="button" id="social-default-avatar" aria-expanded="false" aria-controls="social-style-picker">头像选择</button>
        <button type="button" id="social-default-card" aria-expanded="false" aria-controls="social-style-picker">名片选择</button>
      </div>
      <section id="social-style-picker" aria-labelledby="social-style-title" hidden>
        <header><h4 id="social-style-title"></h4><button type="button" id="social-style-close" aria-label="关闭选择">×</button></header>
        <div id="social-style-choices"></div>
      </section>
      <div id="social-style-status" role="status"></div>
      <form id="social-rename-form"><label>新名字（最多10个字符）<input id="social-new-name" maxlength="40" autocomplete="off" required></label><p id="social-rename-note"></p><button type="submit" id="social-rename">确认改名</button></form></section>
    <section id="social-chat" hidden><header><h4 id="social-chat-title"></h4><button type="button" id="social-chat-back">返回好友</button></header>
      <button type="button" id="social-older" hidden>加载更早消息</button><div id="social-messages" role="log" aria-label="聊天记录" aria-live="polite"></div>
      <form id="social-send-form"><label>纯文字消息<textarea id="social-text" maxlength="1000" rows="2" required></textarea></label><button id="social-send" type="submit">发送</button></form><p>消息保留，好友离线也可发送。赠礼每天合计3条；礼物盒打开后入仓库，满仓时保留待领。</p></section>`;
  const $=id=>root.querySelector('#social-'+id);
  let view='friends',query='',people=[],requests=[],profile=null,peer=null,messages=[],more=false,older=false;
  let gifts=new Map();
  let generation=0,identity=null,busy=false,fetching=false,ticking=false,timer=null,disposed=false,lastList='',lastMessages='',lastPulse=0,pendingSend=null,serverOffset=0;
  const node=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
  const styles=createStylePicker($,async(kind,style)=>{
    if(busy||!identity)return;
    const owner=identity,current=++generation;
    fetching=false;busy=true;visibility();error(null);
    let ok=false;
    try{await call('choose_style',{kind,style});ok=true;}
    catch(e){if(current===generation)error(e);}
    finally{
      busy=false;
      if(!disposed){
        visibility();
        if(current===generation&&owner===identity)styles.saved(kind,ok);
      }
    }
  });
  function error(e){if(disposed||e?.code==='SOCIAL_STALE')return;$('error').textContent=e?.message??'';}
  function requestBadge(n){$('request-count').textContent=n?String(n):'';$('requests').classList.toggle('has-request',n>0);onRequests(n);}
  function visibility(){
    for(const name of ['friends','search','requests','profile'])$(name).setAttribute('aria-pressed',String(view===name));
    $('search-form').hidden=view!=='search';$('profile-view').hidden=view!=='profile';$('chat').hidden=view!=='chat';
    $('list').hidden=!['friends','search','requests'].includes(view);$('more').hidden=!more||!['friends','search'].includes(view);
    root.querySelectorAll('button').forEach(b=>{b.disabled=busy||b.dataset.giftClaimAllowed==='false';});
    styles.update(profile);
    if(view==='profile'&&profile){
      $('profile-name').textContent=profile.name;
      const available=profile.renameAvailableAt?Date.parse(profile.renameAvailableAt):0,cooling=available>Date.now()+serverOffset;
      $('rename-note').textContent=cooling?'下次可改名：'+new Date(available).toLocaleString('zh-CN'):'改名后32天内不能再次修改；之后登录请使用新名字。';
      $('rename').disabled=busy||cooling;
    }
  }
  function showList(){
    const rows=view==='requests'?requests:people,key=JSON.stringify([view,rows,busy]);if(key===lastList)return;lastList=key;
    $('list').replaceChildren();
    if(!rows.length)$('list').append(node('p',view==='requests'?'暂无好友申请。':view==='search'?(query?'没有找到符合名字的玩家。':'目前没有其他在线玩家。'):'还没有好友，点击“加好友”寻找玩家。'));
    for(const person of rows){
      const row=node('div',undefined,'social-person '+(person.online?'online':'offline'));row.dataset.peer=person.id;
      row.append(personCard(person));
      function button(label,fn,disabled=false){const b=node('button',label);b.type='button';b.disabled=busy||disabled;b.addEventListener('click',fn);row.append(b);}
      if(view==='friends'){
        button(person.unread?`聊天 (${person.unread})`:'聊天',()=>void openChat(person));
        button('赠礼',()=>chooseGift({account,peer:person,settle,reload}));
      }else if(view==='search')button(person.friend?'已是好友':person.incoming?'待你同意':person.outgoing?'已申请':'加好友',()=>void mutate('request',{peer:person.id}),person.friend||person.outgoing||person.incoming);
      else {button('同意',()=>void mutate('accept',{peer:person.id}));button('拒绝',()=>void mutate('reject',{peer:person.id}));}
      $('list').append(row);
    }
  }
  function showMessages(){
    const key=JSON.stringify([messages,[...gifts]]);if(key===lastMessages)return;lastMessages=key;
    const box=$('messages'),bottom=box.scrollHeight-box.scrollTop-box.clientHeight<50,oldHeight=box.scrollHeight,oldTop=box.scrollTop;
    box.replaceChildren();
    if(!messages.length)box.append(node('p','还没有消息。'));
    for(const message of messages){
      const row=node('div',undefined,'social-message '+(message.sender===identity?'mine':'theirs'));row.dataset.message=message.id;
      row.append(node('small',(message.sender===identity?'我':peer?.name??'好友')+' · '+new Date(message.createdAt).toLocaleString('zh-CN')),node('p',message.text));
      const gift=gifts.get(String(message.id));if(gift){const b=node('button',gift.claimed_at?'🎁 已领取':gift.recipient===identity?'🎁 点击打开礼物盒':'🎁 等待好友领取');b.type='button';b.dataset.giftClaimAllowed=String(!gift.claimed_at&&gift.recipient===identity);b.disabled=b.dataset.giftClaimAllowed==='false';b.addEventListener('click',async()=>{if(busy)return;busy=true;b.disabled=true;try{await settle();await account.giftTransaction('claim',{gift:gift.id,request:crypto.randomUUID()},data=>applyGift(data,gift));globalThis.alert('已领取 '+gift.payload.fish+'，已放入仓库。');reload();}catch(e){error(e);busy=false;b.disabled=false;}});row.append(b);}box.append(row);
    }
    if(bottom)box.scrollTop=box.scrollHeight;else box.scrollTop=oldTop+Math.max(0,box.scrollHeight-oldHeight);
    $('older').hidden=!older;
  }
  async function call(op,p={}){const current=generation,result=await account.social(op,p);if(current!==generation||disposed)throw Object.assign(Error('界面已切换'),{code:'SOCIAL_STALE'});if(result.profile){profile=result.profile;serverOffset=Date.parse(result.serverTime)-Date.now();}return result;}
  async function load({append=false,historyOlder=false}={}){
    if(fetching||busy||!identity||disposed||!isOpen()||document.hidden)return;
    fetching=true;const current=generation,target=view;
    try{
      if(view==='chat'){
        const args={peer:peer.id};if(historyOlder&&messages.length)args.before=messages[0].id;else if(messages.length)args.after=messages.at(-1).id;
        const result=await call('history',args);if(current!==generation||target!==view)return;
        const all=new Map([...messages,...result.messages].map(m=>[m.id,m]));messages=[...all.values()].sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1);
        if(!args.after)older=result.hasOlder;
        const giftReply=await account.giftList({peer:peer.id,messages:result.messages.length?result.messages.map(m=>String(m.id)):messages.slice(-50).map(m=>String(m.id))});if(current!==generation||target!==view)return;for(const g of giftReply.gifts)gifts.set(String(g.message_id),g);showMessages();
        // Catch up immediately in bounded pages without waiting a poll for each 50 messages.
        if(result.hasNewer){fetching=false;return load();}
      }else{
        const result=await call('contacts',{view:view==='search'?'search':'friends',query,...(append&&people.length?{after:people.at(-1).cursor}:{})});
        if(current!==generation||target!==view)return;
        people=append?[...people,...result.people]:result.people;requests=result.requests;more=result.hasMore;requestBadge(result.requestCount);showList();
      }
      if(!pendingSend)error(null);$('status').textContent='已连接 · 在线状态约一分钟内更新';visibility();
    }catch(e){if(current===generation)error(e);}finally{if(current===generation)fetching=false;}
  }
  async function mutate(op,p){
    if(busy)return;generation++;fetching=false;busy=true;visibility();showList();error(null);
    try{await call(op,p);$('status').textContent=op==='request'?'好友申请已发送。':op==='rename'?'名字已修改。':'申请已处理。';}
    catch(e){error(e);return;}
    finally{busy=false;visibility();showList();}
    await load();
  }
  function select(next){styles.reset();view=next;generation++;fetching=false;people=[];messages=[];gifts=new Map();peer=null;pendingSend=null;lastList='';lastMessages='';more=false;error(null);visibility();showList();if(next!=='chat')void load();}
  async function openChat(person){select('chat');peer=person;messages=[];$('text').value='';$('chat-title').textContent=person.name;lastMessages='';showMessages();await load();$('text').focus();}
  for(const name of ['friends','search','requests','profile'])$(name).addEventListener('click',()=>{select(name);if(name==='profile'&&profile)$('new-name').value=profile.name;});
  $('search-form').addEventListener('submit',e=>{e.preventDefault();query=$('query').value.trim().normalize('NFC');if(Array.from(query).length>10){error(Error('搜索名字最多10个字符。'));return;}generation++;fetching=false;people=[];more=false;void load();});
  $('more').addEventListener('click',()=>void load({append:true}));$('older').addEventListener('click',()=>void load({historyOlder:true}));$('chat-back').addEventListener('click',()=>select('friends'));
  $('rename-form').addEventListener('submit',e=>{e.preventDefault();const name=$('new-name').value.trim().normalize('NFC');if(!name||Array.from(name).length>10){error(Error('名字需为1–10个字符。'));return;}if(globalThis.confirm('改名后32天内不能再次修改，登录需使用新名字。确认改名？'))void mutate('rename',{name});});
  $('send-form').addEventListener('submit',e=>{e.preventDefault();if(busy||!peer)return;const text=$('text').value.trim();if(!text||Array.from(text).length>1000)return;
    if(!pendingSend||pendingSend.text!==text||pendingSend.peer!==peer.id)pendingSend={peer:peer.id,text,request:crypto.randomUUID()};
    const payload=pendingSend;busy=true;visibility();void(async()=>{
      try{const reply=await call('send',payload);if(!messages.some(m=>m.id===reply.message.id))messages.push(reply.message);$('text').value='';pendingSend=null;error(null);showMessages();}
      catch(e){error(e);}finally{busy=false;visibility();}
    })();
  });
  async function tick(){
    if(disposed||ticking)return;cancel(timer);ticking=true;
    try{
      if(identity&&!document.hidden){
        if(Date.now()-lastPulse>=30000){const result=await call('pulse');lastPulse=Date.now();requestBadge(result.requestCount);}
        if(isOpen())await load();
      }
    }catch(e){if(isOpen())error(e);}finally{ticking=false;if(!disposed)timer=schedule(tick,isOpen()&&view==='chat'?5000:15000);}
  }
  const unsubscribe=account.subscribe(state=>{
    const next=state.profile?.id??null;if(next===identity)return;
    styles.reset();$('profile-name').textContent='';$('new-name').value='';
    identity=next;generation++;profile=null;people=[];requests=[];messages=[];peer=null;query='';view='friends';lastPulse=0;lastList='';lastMessages='';fetching=false;requestBadge(0);visibility();showList();
    if(next)void tick();
  });
  return {open(){query='';$('query').value='';select('friends');},close(){styles.reset();generation++;fetching=false;pendingSend=null;$('text').value='';},dispose(){disposed=true;cancel(timer);unsubscribe();root.replaceChildren();}};
}
