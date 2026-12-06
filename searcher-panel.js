// Explicit user policy: all active signed-in players, not only administrators.
export function createSearcherPanel({account}={}){
 const dialog=document.createElement('dialog');dialog.id='searcher-dialog';dialog.className='account-dialog searcher-dialog';
 dialog.innerHTML=`<header><h2>searcher · 封号与解封</h2><button type="button" id="searcher-close" aria-label="关闭封号界面">×</button></header>
 <p>所有未被封禁的登录玩家均可操作。永久封禁关联注册时的浏览器标识及其创建的账号。</p>
 <p>本阶段不执行物品追收，不删除存档；解封不重置注册额度和改名冷却。</p>
 <form id="searcher-search"><label>玩家名字<input id="searcher-query" maxlength="40" autocomplete="off" placeholder="留空列出所有账号，包括已封禁账号"></label><button type="submit">搜索</button></form>
 <p id="searcher-error" role="alert"></p><p id="searcher-status" role="status"></p>
 <section id="searcher-list"></section><button type="button" id="searcher-more" hidden>加载更多玩家</button>
 <section id="searcher-detail" hidden><h3 id="searcher-name"></h3><p id="searcher-state"></p>
 <form id="searcher-temporary"><label>封号时长<input id="searcher-duration" type="number" min="1" max="5259600" step="1" value="10" required></label><select id="searcher-unit" aria-label="封号时长单位"><option value="minutes">分钟</option><option value="hours">小时</option><option value="days">天</option><option value="years">年</option></select><button type="submit">临时封号</button></form>
 <button type="button" id="searcher-permanent">永久封禁注册浏览器及关联账号</button><h4>封禁记录</h4><div id="searcher-bans"></div><button type="button" id="searcher-history-more" hidden>加载更多记录</button></section>`;
 document.body.append(dialog);const $=id=>dialog.querySelector('#searcher-'+id),node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 let busy=false,generation=0,identity=null,query='',people=[],bans=[],person=null,more=false,historyMore=false,pending=null,disposed=false,serverOffset=0;
 const date=value=>new Date(value).toLocaleString('zh-CN');
 function state(p){return p.disabled?'已永久封禁（对普通好友列表不可见）':Date.parse(p.bannedUntil)>Date.now()+serverOffset?'临时封号至 '+date(p.bannedUntil):'正常';}
 function controls(){dialog.querySelectorAll('button,input,select').forEach(e=>e.disabled=busy);$('more').hidden=!more;$('history-more').hidden=!historyMore;}
 function draw(){
  $('list').replaceChildren();for(const p of people){const row=node('div');row.className='searcher-person';row.dataset.player=p.id;const button=node('button',p.name);button.type='button';button.addEventListener('click',()=>void run(()=>details(p.id)));row.append(button,node('span',state(p)));$('list').append(row);}
  if(!people.length)$('list').append(node('p','没有找到符合名字的账号。'));
  $('detail').hidden=!person;
  if(person){$('name').textContent=person.name;$('state').textContent=state(person);$('bans').replaceChildren();
   for(const b of bans){const row=node('div');row.className='searcher-ban';row.dataset.ban=b.id;const expired=b.untilAt&&Date.parse(b.untilAt)<=Date.now()+serverOffset;
    row.append(node('p',(b.kind==='permanent'?'永久封禁 · 关联 '+b.affected+' 个账号':'临时封号至 '+date(b.untilAt))+' · 发起人：'+b.actor+' · '+date(b.createdAt)));
    if(b.revokedAt)row.append(node('p','已解封 · '+b.revokedBy+' · '+date(b.revokedAt)));
    else if(expired)row.append(node('p','已到期'));
    else {const button=node('button','解封');button.type='button';button.addEventListener('click',()=>void act({op:'unban',ban:b.id},'解除这次封禁？同账号上的其他封禁仍然有效。'));row.append(button);}
    $('bans').append(row);
   }if(!bans.length)$('bans').append(node('p','暂无封禁记录。'));
  }controls();
 }
 async function call(op,p={}){const current=generation,reply=await account.moderation(op,p);if(current!==generation||disposed||!dialog.open)throw Object.assign(Error('界面已切换'),{code:'SEARCHER_STALE'});serverOffset=Date.parse(reply.serverTime)-Date.now();return reply;}
 async function run(fn){if(busy||disposed)return;busy=true;$('error').textContent='';controls();try{await fn();}catch(e){if(e.code!=='SEARCHER_STALE')$('error').textContent=e.message;}finally{busy=false;if(!disposed)controls();}}
 async function list(append=false){const r=await call('list',{query,offset:append?people.length:0});people=append?[...people,...r.people]:r.people;more=r.hasMore;draw();}
 async function details(id,append=false){const r=await call('detail',{target:id,offset:append?bans.length:0});person=r.person;bans=append?[...bans,...r.bans]:r.bans;historyMore=r.hasMore;draw();}
 async function act(payload,message){
  if(busy||!person||!globalThis.confirm(message))return;
  const selected=person.id,key=JSON.stringify(payload);
  if(!pending||pending.key!==key)pending={key,request:crypto.randomUUID()};
  await run(async()=>{const r=await call(payload.op,{...payload,request:pending.request});pending=null;$('status').textContent='操作成功，涉及 '+r.affected+' 个账号。';await details(selected);await list();});
 }
 $('search').addEventListener('submit',e=>{e.preventDefault();query=$('query').value.trim();void run(()=>list());});
 $('more').addEventListener('click',()=>void run(()=>list(true)));
 $('history-more').addEventListener('click',()=>void run(()=>details(person.id,true)));
 $('temporary').addEventListener('submit',e=>{e.preventDefault();const duration=$('duration').value,unit=$('unit').value;void act({op:'ban',target:person.id,kind:'temporary',duration,unit},'临时封禁「'+person.name+'」？该账号将无法登录、聊天和写入云存档。');});
 $('permanent').addEventListener('click',()=>void act({op:'ban',target:person.id,kind:'permanent'},'永久封禁「'+person.name+'」注册时的浏览器标识，以及该标识创建的所有账号？存档保留，本阶段不执行物品追收。'));
 $('close').addEventListener('click',()=>{if(!busy)dialog.close();});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{generation++;});
 const unsubscribe=account.subscribe(s=>{if(identity!==s.profile?.id){identity=s.profile?.id;generation++;pending=null;person=null;people=[];bans=[];if(dialog.open)dialog.close();}});
 return {open(){if(!account.status().profile||busy||disposed)return;generation++;query='';people=[];person=null;bans=[];more=false;historyMore=false;$('query').value='';$('status').textContent='';$('error').textContent='';draw();if(!dialog.open)dialog.showModal();void run(()=>list());},dispose(){disposed=true;generation++;unsubscribe();dialog.remove();}};
}
