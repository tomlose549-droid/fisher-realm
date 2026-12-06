import {CLOUD_CONFIG} from './cloud-config.js';
import {createCloudAPI,CloudError} from './cloud-api.js';
import {createSearcherSession,SEARCHER_SESSION_KEY} from './searcher-session.js';
import {createSearcherPanel} from './searcher-panel.js';

const $=id=>document.getElementById(id),account=createSearcherSession({api:createCloudAPI(CLOUD_CONFIG),storage:localStorage});
let busy=false,identity=null;
const panel=createSearcherPanel({account,root:$('searcher-workspace'),onBusy:panelBusy=>{$('searcher-logout').disabled=busy||panelBusy;}});
function controls(){ $('searcher-login-submit').disabled=busy||!account.status().configured;$('searcher-logout').disabled=busy||panel.busy; }
async function run(fn){if(busy||panel.busy)return;busy=true;$('searcher-page-error').textContent='';controls();try{await fn();}catch(e){$('searcher-page-error').textContent=e.message;}finally{busy=false;controls();}}
account.subscribe(s=>{
 $('searcher-login').hidden=!!s.profile;$('searcher-workspace').hidden=!s.profile;$('searcher-logout').hidden=!s.profile;
 $('searcher-current').textContent=s.profile?'已登录：'+s.profile.name:'';
 $('searcher-page-error').textContent=s.error||(!s.configured?'云服务尚未配置。':'');
 if(identity!==s.profile?.id){identity=s.profile?.id;if(identity)panel.open();}controls();
});
$('searcher-login').addEventListener('submit',e=>{e.preventDefault();void run(async()=>{
 const name=$('searcher-login-name').value.trim().normalize('NFC'),password=$('searcher-login-password').value;
 if(Array.from(name).length<1||Array.from(name).length>10||!/^[0-9]{6,10}$/.test(password))throw new CloudError('INVALID_CREDENTIALS');
 try{await account.login({name,password});}finally{$('searcher-login-password').value='';}
});});
$('searcher-logout').addEventListener('click',()=>void run(()=>account.logout()));
window.addEventListener('storage',e=>{if(e.key===SEARCHER_SESSION_KEY)account.externalSessionChanged();});
await run(()=>account.init());document.body.dataset.ready='true';
