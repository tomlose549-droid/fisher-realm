import {CLOUD_CONFIG} from './cloud-config.js';
import {createCloudAPI,CloudError} from './cloud-api.js';
import {createSearcherSession,SEARCHER_SESSION_KEY} from './searcher-session.js';
import {createSearcherPanel} from './searcher-panel.js';

// A cached 0.86 HTML must refresh before the new entry accesses its UI.
if(document.body.dataset.searcherUi!=='2'){
 const next=new URL(location.href),version=document.getElementById('searcher-version')?.textContent||'current';
 if(next.searchParams.get('searcher-ui')===version)document.getElementById('searcher-page-error').textContent='页面仍为旧版本，请重新加载。游戏存档未改变。';
 else{next.searchParams.set('searcher-ui',version);location.replace(next.href);}
}else await start();
async function start(){
 const $=id=>document.getElementById(id),account=createSearcherSession({api:createCloudAPI(CLOUD_CONFIG),storage:localStorage}),authDialog=$('searcher-login-dialog');
 let busy=false,verified=false;
 function setError(message){$('searcher-page-error').textContent=message||'';$('searcher-auth-error').textContent=message||'';}
 function showLogin(){if(busy||panel.busy)return;$('searcher-auth-error').textContent='';if(!authDialog.open)authDialog.showModal();}
 const panel=createSearcherPanel({account,root:$('searcher-workspace'),onLogin:showLogin,onBusy:()=>controls(),onDirectory:report=>{
  if(report.allTotal!==null)$('searcher-total').textContent=report.allTotal.toLocaleString('zh-CN');
  $('searcher-sync-state').replaceChildren(document.createTextNode(report.status==='loading'?'同步中':report.status==='error'?'连接中断':'已连接'));
  $('searcher-sync-state').dataset.state=report.status;
  if(report.syncedAt)$('searcher-synced-at').textContent='最近同步 '+new Date(report.syncedAt).toLocaleTimeString('zh-CN',{hour12:false});
 }});
 function controls(){const pending=busy||panel.busy;$('searcher-login-submit').disabled=pending||!account.status().configured;$('searcher-logout').disabled=pending;$('searcher-auth-open').disabled=pending||!account.status().configured;$('searcher-auth-close').disabled=busy;}
 async function run(fn){if(busy||panel.busy)return;busy=true;setError('');controls();try{await fn();}catch(e){setError(e.message);}finally{busy=false;controls();}}
 account.subscribe(s=>{
  verified=!!s.profile;$('searcher-auth-open').hidden=verified;$('searcher-logout').hidden=!verified;
  $('searcher-session-name').textContent=s.profile?.name||'访客会话';$('searcher-current').textContent=s.profile?.name||'';$('searcher-current').hidden=!verified;
  $('searcher-access-state').textContent=verified?'VERIFIED':'READ ONLY';$('searcher-access-state').classList.toggle('verified',verified);
  $('searcher-access-label').textContent=verified?'已验证身份':'只读访问';$('searcher-access-note').textContent=verified?'封号与解封已启用':'登录后可使用封号与解封';
  setError(s.error||(!s.configured?'云服务尚未配置。':''));controls();
 });
 $('searcher-auth-open').addEventListener('click',showLogin);$('searcher-auth-close').addEventListener('click',()=>{if(!busy)authDialog.close();});authDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});authDialog.addEventListener('close',()=>{$('searcher-login-password').value='';});
 $('searcher-login').addEventListener('submit',e=>{e.preventDefault();void run(async()=>{
  const name=$('searcher-login-name').value.trim().normalize('NFC'),password=$('searcher-login-password').value;
  if(Array.from(name).length<1||Array.from(name).length>10||!/^[0-9]{6,10}$/.test(password))throw new CloudError('INVALID_CREDENTIALS');
  try{await account.login({name,password});authDialog.close();}finally{$('searcher-login-password').value='';}
 });});
 $('searcher-logout').addEventListener('click',()=>void run(()=>account.logout()));
 window.addEventListener('storage',e=>{if(e.key===SEARCHER_SESSION_KEY)account.externalSessionChanged();});
 // The public directory starts immediately, even while a remembered session is verified.
 panel.open();await account.init();controls();document.body.dataset.ready='true';
}
