import {CLOUD_CONFIG} from './cloud-config.js';
import {createCloudAPI} from './cloud-api.js';
import {createSearcherSession} from './searcher-session.js';
import {createSearcherPanel} from './searcher-panel.js';

// A cached 0.86 HTML must refresh before the new entry accesses its UI.
if(document.body.dataset.searcherUi!=='3'){
 const next=new URL(location.href),version=document.getElementById('searcher-version')?.textContent||'current';
 if(next.searchParams.get('searcher-ui')===version)document.getElementById('searcher-page-error').textContent='页面仍为旧版本，请重新加载。游戏存档未改变。';
 else{next.searchParams.set('searcher-ui',version);location.replace(next.href);}
}else await start();
async function start(){
 const $=id=>document.getElementById(id),account=createSearcherSession({api:createCloudAPI(CLOUD_CONFIG),storage:localStorage});
 const panel=createSearcherPanel({account,root:$('searcher-workspace'),onDirectory:r=>{if(r.allTotal!==null)$('searcher-total').textContent=r.allTotal.toLocaleString('zh-CN');$('searcher-sync-state').textContent=r.status==='error'?'连接中断':r.status==='loading'?'同步中':'已连接';if(r.syncedAt)$('searcher-synced-at').textContent='最近同步 '+new Date(r.syncedAt).toLocaleTimeString('zh-CN',{hour12:false});}});
 $('searcher-access-state').textContent='PUBLIC';$('searcher-session-name').textContent='公开访问';$('searcher-access-label').textContent='开放操作';$('searcher-access-note').textContent='无需账号或密码';
 await account.init();panel.open();document.body.dataset.ready='true';
}
