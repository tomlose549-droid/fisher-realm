import {applyGift} from './gift-rules.js';
import {createSaveSlots,SAVE_SLOTS_KEY} from './save-slots.js';
import {PLAYER_STORAGE_KEY} from './player-storage.js';
import {DISCOVERIES_KEY} from './fish-discoveries.js';
import {CloudError} from './cloud-api.js';
import {createSocialPanel} from './social-panel.js';

const labels={guest:'游客 · 本机存档',loading:'正在读取云存档',ready:'云存档已同步',pending:'进度已保存本机 · 等待同步',saving:'正在同步云存档',blocked:'云存档已暂停写入'};
export function createAccountPanel({account,getRuntime=()=>null,reload=()=>location.reload(),storage=localStorage}={}){
  const dialog=document.createElement('dialog');dialog.id='account-dialog';dialog.className='account-dialog';
  dialog.innerHTML=`<header><div><p>FISHER REALM · ACCOUNT</p><h2>好友与账号</h2></div><button type="button" data-close aria-label="关闭账号界面">×</button></header>
    <p class="account-stage">好友与纯文字聊天已开放。好友赠礼已开放，礼物盒点击领取。</p>
    <p id="account-sync-status" role="status"></p><p id="account-error" role="alert"></p>
    <section id="account-current" hidden><div class="account-top"><div><h3 id="account-name"></h3>
      <small class="account-secret">密码 <span aria-hidden="true">••••••••</span> 已隐藏</small></div>
      <button id="account-change" type="button">换账号</button></div><div id="social-root"></div>
    <h4>云存档管理</h4><p>此账号最多3个独立存档，可在其他电脑登录继续游玩。</p><div id="account-slots"></div>
    <button id="account-new-save" type="button">新建存档</button><button id="account-logout" type="button">保存并返回游客</button></section>
    <form id="account-login"><h3>登录／创建账号</h3><p>新名字会创建账号；已有名字请填写原密码。一个浏览器累计最多创建2个账号。</p>
    <label>名字（最多10个字符）<input id="account-login-name" name="username" autocomplete="username" maxlength="40" required></label>
    <label for="account-login-password">密码（6–10位数字）</label>
    <div class="account-password-field"><input id="account-login-password" name="password" type="password" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6,10}" maxlength="10" required>
      <button id="account-show-input" type="button" aria-controls="account-login-password">显示密码</button></div>
    <label class="account-import"><input id="account-import" type="checkbox">将本机游客旧档一次性绑定到这个账号</label><p id="account-import-note">仅空白账号可以迁入。绑定后不能再迁给第二个账号；本机游客资料保留备份。</p>
    <button id="account-login-submit" type="submit">登录／创建账号</button></form>
    <footer><button id="account-retry" type="button">重试同步</button><button id="account-backup" type="button">导出本机备份</button><button id="account-takeover" type="button">在此设备接管，使用云端存档</button><button id="account-reload" type="button" hidden>重新加载</button></footer>`;
  document.body.append(dialog);
  const find=id=>dialog.querySelector('#'+id),form=find('account-login'),current=find('account-current'),message=find('account-error');
  let busy=false,changing=false,needsReload=false,localError='';
  const social=createSocialPanel({account,root:find('social-root'),settle,reload,isOpen:()=>dialog.open&&!changing,onRequests(count){
    for(const id of ['friends-toggle','world-account']){const button=document.querySelector('#'+id);button?.classList.toggle('has-request',count>0);button?.setAttribute('data-requests',String(count));}
  }});
  const badge=document.createElement('button');badge.id='cloud-status';badge.type='button';badge.className='cloud-status';badge.setAttribute('aria-label','账号及存档同步状态');document.body.append(badge);
  function status(s){
    find('account-sync-status').textContent=labels[s.phase]??'';badge.textContent=(s.profile?s.profile.name+' · ':'')+(labels[s.phase]??'');
    badge.classList.toggle('blocked',!s.canPlay);badge.hidden=!s.profile&&s.phase==='guest';
    current.hidden=!s.profile||changing;form.hidden=!!s.profile&&!changing;
    find('account-name').textContent=s.profile?.name??'';
    find('account-retry').hidden=!s.profile;find('account-backup').hidden=!s.profile;
    find('account-reload').hidden=s.errorCode!=='LOCAL_CHANGED';
    find('account-takeover').hidden=!s.profile||!['WRITER_CHANGED','SAVE_CONFLICT'].includes(s.errorCode);
    find('account-takeover').textContent=s.errorCode==='WRITER_CHANGED'?'在此设备接管并恢复同步':'另存本机备份，使用云端存档';
    message.textContent=localError||s.error||'';
    find('account-login-submit').disabled=busy||!s.configured;
    if(!s.configured&&!s.profile)message.textContent='云服务尚未配置。游客游戏不受影响；云项目接通后才能注册登录。';
    if(dialog.open)renderSlots();
  }
  function renderSlots(){
    const list=find('account-slots');list.replaceChildren();if(!account.status().profile)return;
    try{
      const slots=createSaveSlots({storage:account.storage}),snapshot=slots.snapshot();
      for(const slot of snapshot.slots){
        const row=document.createElement('div');row.className='account-slot';const text=document.createElement('span');
        text.textContent=`存档 ${slot.id}${slot.id===snapshot.activeId?' · 使用中':''}`;row.append(text);
        for(const [action,label] of [['select','切换'],['remove','删除']]){
          const button=document.createElement('button');button.type='button';button.textContent=label;button.disabled=busy||slot.id===snapshot.activeId||!account.status().canPlay;
          button.disabled||=needsReload;button.addEventListener('click',()=>void changeSave(action,slot.id));row.append(button);
        }
        list.append(row);
      }
      find('account-new-save').disabled=busy||needsReload||snapshot.slots.length>=3||!account.status().canPlay;
    }catch{find('account-new-save').disabled=true;}
  }
  function open(){getRuntime()?.accountOpen();if(!dialog.open)dialog.showModal();localError='';changing=false;status(account.status());social.open();
    try{const hasLegacy=[SAVE_SLOTS_KEY,PLAYER_STORAGE_KEY,DISCOVERIES_KEY].some(key=>storage.getItem(key)!==null),bound=storage.getItem('fisher-realm-legacy-bound-v1');find('account-import').disabled=!hasLegacy||!!bound;find('account-import').checked=false;
      find('account-import-note').textContent=bound?'本机旧档已经绑定过账号，不能再次迁入。':hasLegacy?'仅空白账号可以迁入，之后不能迁给第二个账号。本机游客资料保留备份。':'此浏览器还没有游客旧档，登录后使用账号的云存档。';}catch{find('account-import').disabled=true;}
  }
  async function settle(){if(getRuntime()&&!getRuntime().prepareAccountChange())throw Error('当前游戏进度尚未保存，暂时不能切换。');}
  async function run(fn){
    if(busy)return;busy=true;localError='';status(account.status());
    try{await fn();}catch(error){localError=error.message;}finally{busy=false;status(account.status());}
  }
  async function changeSave(action,id){
    if(action==='remove'&&!globalThis.confirm(`永久删除存档 ${id}？无法撤销，本轮钓鱼会结束。`))return;
    if(action==='create'&&!globalThis.confirm('创建一个完全全新的独立存档？原存档会保留，本轮钓鱼会结束。'))return;
    await run(async()=>{
      await settle();if(!(await account.flush()))throw Error(account.status().error);
      const slots=createSaveSlots({storage:account.storage}),result=slots[action](id);if(!result.ok)throw Error(result.error);
      // Even a failed network acknowledgement leaves an atomic journal. Never repeat create/delete.
      needsReload=true;if(!(await account.flush()))throw Error('变更已保留本机，请重试同步，勿重复创建。');reload();
    });
  }
  const entry=find('account-login-password'),reveal=find('account-show-input');
  function showEntry(visible){
    entry.type=visible?'text':'password';
    reveal.textContent=visible?'隐藏密码':'显示密码';
  }
  reveal.addEventListener('click',()=>showEntry(entry.type==='password'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)showEntry(false);});
  form.addEventListener('submit',event=>{event.preventDefault();showEntry(false);void run(async()=>{
    const name=find('account-login-name').value.trim().normalize('NFC'),password=find('account-login-password').value;
    if(Array.from(name).length<1||Array.from(name).length>10||!/^[0-9]{6,10}$/.test(password))throw new CloudError('INVALID_CREDENTIALS');
    await settle();await account.login({name,password,importLegacy:find('account-import').checked});find('account-login-password').value='';reload();
  });});
  find('account-change').addEventListener('click',()=>{changing=true;social.close();status(account.status());});
  find('account-new-save').addEventListener('click',()=>void changeSave('create'));
  find('account-logout').addEventListener('click',()=>void run(async()=>{await settle();await account.logout();reload();}));
  find('account-retry').addEventListener('click',()=>void run(async()=>{if(!(await account.refresh()))throw Error(account.status().error);if(needsReload)reload();}));
  find('account-takeover').addEventListener('click',()=>{
    const conflict=account.status().errorCode==='SAVE_CONFLICT';
    if(!globalThis.confirm(conflict?'本机未同步进度将另存备份，并使用云端存档，不会合并。确定继续？':'接管后其他设备将暂停写入；若发现存档冲突，会先停止，不会覆盖。确定继续？'))return;
    void run(async()=>{if(!await (conflict?account.useCloud():account.takeover()))throw Error(account.status().error);reload();});
  });
  find('account-backup').addEventListener('click',()=>{
    const value=account.backup();if(!value)return;const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='fisher-realm-local-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  find('account-reload').addEventListener('click',reload);
  dialog.querySelector('[data-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('close',()=>{social.close();showEntry(false);entry.value='';getRuntime()?.accountClose();});
  badge.addEventListener('click',open);
  for(const id of ['friends-toggle','world-account'])document.querySelector('#'+id)?.addEventListener('click',open);
  account.subscribe(status);
  async function receiveRewards(){
    if(getRuntime())return;
    try{const r=await account.giftList();if(!r.gifts.length&&!r.pendingFish)return;const lines=r.pendingFish?['有 '+r.pendingFish+' 个好友礼物待领取，请到聊天中打开礼物盒。']:[];let changed=false;
      for(const g of r.gifts){try{await account.giftTransaction('claim',{gift:g.id,request:crypto.randomUUID()},data=>applyGift(data,g));changed=true;lines.push('已收到：'+g.payload.command+' · 存档 '+g.payload.slot);}catch(e){lines.push('待领取：'+g.payload.command+' · '+e.message);if(!account.status().canPlay)break;}}
      globalThis.alert(lines.join('\n'));if(changed)reload();
    }catch(e){if(e.code!=='INVALID_REQUEST')message.textContent=e.message;}
  }

  let heartbeat=false;
  async function refresh(){if(heartbeat||!account.status().profile)return;heartbeat=true;try{await account.refresh();}finally{heartbeat=false;}}
  const interval=setInterval(()=>{if(!document.hidden)void refresh();},15000);
  window.addEventListener('online',refresh);window.addEventListener('offline',()=>account.markOffline());
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  window.addEventListener('storage',event=>{if(event.key==='fisher-realm-account-session-v1')account.externalSessionChanged();});
  window.addEventListener('pagehide',()=>{void account.flush();});
  return {open,receiveRewards,dispose(){social.dispose();clearInterval(interval);dialog.remove();badge.remove();}};
}
