import {rewardForm} from './reward-form.js';
// Names are public; all account state, history and mutations still require a valid session.
export function createSearcherPanel({account,root=document.body,onBusy=()=>{},onLogin=()=>{},onDirectory=()=>{}}={}){
 const dialog=document.createElement('section');dialog.id='searcher-dialog';dialog.className='searcher-dialog';
 dialog.innerHTML=`<div class="directory-toolbar"><form id="searcher-search"><label class="sr-only" for="searcher-query">搜索玩家名字</label><span class="search-prefix" aria-hidden="true">⌕</span><input id="searcher-query" maxlength="40" autocomplete="off" placeholder="搜索玩家名字，留空显示全部…"><button type="submit">检索 <span aria-hidden="true">↵</span></button></form><button type="button" id="searcher-refresh" class="icon-refresh" title="刷新玩家目录" aria-label="刷新玩家目录">↻</button></div>
 <div class="directory-caption"><span id="searcher-result">正在连接名字目录…</span><span>PUBLIC INDEX / 01</span></div>
 <p id="searcher-error" role="alert"></p><p id="searcher-status" role="status"></p>
 <div class="directory-layout"><section class="directory-browser" aria-label="玩家目录"><section id="searcher-list" aria-live="polite"></section><button type="button" id="searcher-more" class="load-more" hidden>载入更多玩家 <span aria-hidden="true">↓</span></button></section>
 <aside class="inspector"><div class="inspector-label"><span class="live-dot"></span> ACCOUNT INSPECTOR <span>/ 02</span></div>
 <div id="searcher-idle"><div class="target-reticle" aria-hidden="true"><span>⌁</span></div><h3>等待选择目标</h3><p>从左侧选择一位玩家<br>查看账号状态与操作记录</p><span class="terminal-hint">&gt; select a player<span class="cursor" aria-hidden="true">_</span></span></div>
 <section id="searcher-detail" hidden><div class="inspector-heading"><span id="searcher-person-avatar" class="avatar-tile" aria-hidden="true"></span><div><span class="micro-label">SELECTED ACCOUNT</span><h3 id="searcher-name"></h3></div></div><p id="searcher-selected-id" class="account-id"></p><p id="searcher-state" class="account-state"></p>
 <div id="searcher-locked"><span class="lock-symbol" aria-hidden="true">⌘</span><h4>正在读取账号操作台</h4><p>无需登录，连接成功后即可操作。</p></div>
 <div id="searcher-actions" hidden><div class="section-caption"><span>01 / TEMPORARY</span><span>10 分钟 — 10 年</span></div><form id="searcher-temporary"><label class="sr-only" for="searcher-duration">封号时长</label><input id="searcher-duration" type="number" min="1" max="5259600" step="1" value="10" required><select id="searcher-unit" aria-label="封号时长单位"><option value="minutes">分钟</option><option value="hours">小时</option><option value="days">天</option><option value="years">年</option></select><button type="submit">临时封号</button></form>
 <div class="section-caption"><span>02 / PERMANENT</span></div><button type="button" id="searcher-permanent" class="danger-button">永久封禁 <span aria-hidden="true">↗</span></button><p class="operation-note">关联注册浏览器及其创建的账号；保留存档。本阶段不执行物品追收。</p>
 <div class="section-caption"><span>03 / AUDIT TRAIL</span><span>封禁记录</span></div><div id="searcher-bans"></div><button type="button" id="searcher-history-more" class="load-more" hidden>载入更多记录</button></div></section></aside></div>`;
 root.append(dialog);const $=id=>dialog.querySelector('#searcher-'+id),node=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
 let busy=false,authEpoch=0,listEpoch=0,identity=null,query='',people=[],bans=[],person=null,detailLoaded=false,more=false,historyMore=false,pending=null,disposed=false,serverOffset=0,total=0,allTotal=null,refreshSelection=false,opened=false;
 const date=value=>new Date(value).toLocaleString('zh-CN'),initial=name=>Array.from(name||'?')[0];
 function emitDirectory(status='ready',syncedAt=null){onDirectory({status,total,allTotal,loaded:people.length,query,syncedAt});}
 function state(p){return p.disabled?'已永久封禁':Date.parse(p.bannedUntil)>Date.now()+serverOffset?'临时封号至 '+date(p.bannedUntil):'账号正常';}
 function controls(){dialog.setAttribute('aria-busy',String(busy));dialog.querySelectorAll('button,input,select').forEach(e=>e.disabled=busy);$('more').hidden=!more;$('history-more').hidden=!historyMore;onBusy(busy);}
 function drawDetail(){
  $('idle').hidden=!!person;$('detail').hidden=!person;if(!person)return;
  $('name').textContent=person.name;$('person-avatar').textContent=initial(person.name);$('selected-id').textContent='UID / '+person.id;
  $('locked').hidden=!!identity&&detailLoaded;$('actions').hidden=!identity||!detailLoaded;
  $('state').textContent=identity&&detailLoaded?state(person):'正在读取账号状态';$('state').className='account-state'+(identity&&detailLoaded&&(person.disabled||Date.parse(person.bannedUntil)>Date.now()+serverOffset)?' restricted':'');
  $('bans').replaceChildren();if(!identity||!detailLoaded)return;
  for(const b of bans){const row=node('div',undefined,'searcher-ban');row.dataset.ban=b.id;const expired=b.untilAt&&Date.parse(b.untilAt)<=Date.now()+serverOffset;
   row.append(node('strong',b.kind==='permanent'?'永久封禁 · 关联 '+b.affected+' 个账号':'临时封号'),node('p','发起人：'+b.actor),node('time',date(b.createdAt)));
   if(b.untilAt)row.append(node('p','截止：'+date(b.untilAt)));
   if(b.revokedAt)row.append(node('p','已解封 · '+b.revokedBy+' · '+date(b.revokedAt),'audit-revoked'));
   else if(expired)row.append(node('p','已到期','audit-revoked'));
   else {const button=node('button','解封');button.type='button';button.addEventListener('click',()=>void act({op:'unban',ban:b.id},'解除这次封禁？同账号上的其他封禁仍然有效。'));row.append(button);}
   $('bans').append(row);
  }if(!bans.length)$('bans').append(node('p','没有封禁记录。','empty-audit'));
 }
 function highlight(){for(const row of $('list').querySelectorAll('[data-player]'))row.querySelector('button').setAttribute('aria-pressed',String(row.dataset.player===person?.id));}
 function drawList(){
  $('list').replaceChildren();for(const p of people){const row=node('article',undefined,'searcher-person');row.dataset.player=p.id;
   const button=node('button',undefined,'person-select');button.type='button';button.setAttribute('aria-label','选择玩家 '+p.name);button.setAttribute('aria-pressed',String(person?.id===p.id));
   const text=node('span',undefined,'person-label');text.append(node('strong',p.name),node('small','UID '+p.id.slice(0,8)));
   button.append(node('span',initial(p.name),'avatar-tile'),text,node('span','↗','person-arrow'));button.addEventListener('click',()=>select(p));row.append(button);$('list').append(row);
  }
  if(!people.length){const empty=node('div',undefined,'directory-empty');empty.append(node('span','[ ∅ ]'),node('h3',query?'没有匹配的玩家':'暂无玩家账号'),node('p',query?'试试其他名字，或清空搜索查看全部。':'新账号会在注册后出现在这里。'));$('list').append(empty);}
  $('result').textContent=(query?'匹配 '+total+' 位玩家':'全部 '+total+' 位玩家')+' · 已载入 '+people.length;controls();
 }
 async function call(op,p={}){const current=authEpoch,reply=await account.moderation(op,p);if(current!==authEpoch||disposed)throw Object.assign(Error('身份已切换'),{code:'SEARCHER_STALE'});serverOffset=Date.parse(reply.serverTime)-Date.now();return reply;}
 async function run(fn){if(busy||disposed)return;busy=true;$('error').textContent='';controls();try{await fn();}catch(e){if(!['SEARCHER_STALE','LOCAL_CHANGED'].includes(e.code))$('error').textContent=e.message;}finally{busy=false;if(!disposed){controls();if(refreshSelection&&identity&&person){refreshSelection=false;void run(()=>details(person.id));}}}}
 async function list(append=false){const epoch=++listEpoch;emitDirectory('loading');try{const r=await account.directory({query,offset:append?people.length:0});if(disposed||epoch!==listEpoch)return;people=append?[...people,...r.people]:r.people;total=r.total;more=r.hasMore;if(!query)allTotal=total;drawList();emitDirectory('ready',r.serverTime);}catch(e){emitDirectory('error');throw e;}}
 async function details(id,append=false){const r=await call('detail',{target:id,offset:append?bans.length:0});person=r.person;detailLoaded=true;bans=append?[...bans,...r.bans]:r.bans;historyMore=r.hasMore;drawDetail();highlight();controls();}
 function select(p){if(busy)return;rewardUI.querySelector('[role=status]').textContent='';person={id:p.id,name:p.name};detailLoaded=false;bans=[];historyMore=false;drawDetail();highlight();controls();if(identity)void run(()=>details(p.id));if(matchMedia('(max-width:600px)').matches)dialog.querySelector('.inspector').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
 async function act(payload,message){
  if(busy||!person||!identity||!detailLoaded||!globalThis.confirm(message))return;
  const selected=person.id,key=JSON.stringify(payload);if(!pending||pending.key!==key)pending={key,request:crypto.randomUUID()};
  await run(async()=>{const r=await call(payload.op,{...payload,request:pending.request});pending=null;$('status').textContent='操作成功 · 涉及 '+r.affected+' 个账号';await details(selected);});
 }
 let rewardPending=null;
 const rewardUI=rewardForm($('actions'),async(payload,note)=>{if(busy||!identity||!person)return;const target=person.id,key=JSON.stringify([target,payload]);if(rewardPending?.key!==key)rewardPending={key,request:crypto.randomUUID()};await run(async()=>{
   try{
    const result=await account.issue({peer:target,payload,request:rewardPending.request});
    rewardPending=null;
    note.textContent=result.style
      ?(result.granted?'已发放 '+result.style+' 头像和名片。':'该玩家已拥有 '+result.style+' 头像和名片，无需重复发放。')
      :'已发放，玩家进入游戏后会收到提示。';
   }catch(error){note.textContent='';throw error;}
  });},()=>person?.name??'该玩家');
 $('search').addEventListener('submit',e=>{e.preventDefault();if(busy)return;query=$('query').value.trim();void run(()=>list());});$('refresh').addEventListener('click',()=>void run(()=>list()));
 $('more').addEventListener('click',()=>void run(()=>list(true)));$('history-more').addEventListener('click',()=>void run(()=>details(person.id,true)));

 $('temporary').addEventListener('submit',e=>{e.preventDefault();if(!person)return;void act({op:'ban',target:person.id,kind:'temporary',duration:$('duration').value,unit:$('unit').value},'临时封禁「'+person.name+'」？该账号将无法登录、聊天和写入云存档。');});
 $('permanent').addEventListener('click',()=>{if(person)void act({op:'ban',target:person.id,kind:'permanent'},'永久封禁「'+person.name+'」注册时的浏览器标识，以及该标识创建的所有账号？存档保留，本阶段不执行物品追收。');});
 const unsubscribe=account.subscribe(s=>{if(identity!==s.profile?.id){identity=s.profile?.id;authEpoch++;pending=null;bans=[];detailLoaded=false;historyMore=false;if(person)person={id:person.id,name:person.name};drawDetail();if(opened&&person&&identity){if(busy)refreshSelection=true;else void run(()=>details(person.id));}}});
 return {get busy(){return busy;},open(){if(opened||disposed)return;opened=true;drawDetail();void run(()=>list());},dispose(){disposed=true;listEpoch++;authEpoch++;unsubscribe();dialog.remove();}};
}
