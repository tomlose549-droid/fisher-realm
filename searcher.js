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
 installDigitRain();
 const $=id=>document.getElementById(id),account=createSearcherSession({api:createCloudAPI(CLOUD_CONFIG),storage:localStorage});
 const panel=createSearcherPanel({account,root:$('searcher-workspace'),onDirectory:r=>{
  if(r.allTotal!==null)$('searcher-total').textContent=r.allTotal.toLocaleString('zh-CN');
  const sync=$('searcher-sync-state'),pill=$('searcher-link-pill'),linkText=$('searcher-link-text');
  sync.dataset.state=r.status;
  sync.textContent=r.status==='error'?'连接中断':r.status==='loading'?'同步中':'已连接';
  if(pill&&linkText){pill.dataset.state=r.status;linkText.textContent=r.status==='error'?'LINK: OFFLINE':r.status==='loading'?'LINK: SYNCING':'LINK: ONLINE';}
  if(r.syncedAt)$('searcher-synced-at').textContent='SYNC // '+new Date(r.syncedAt).toLocaleTimeString('zh-CN',{hour12:false});
 }});
 $('searcher-access-state').textContent='PUBLIC';$('searcher-session-name').textContent='公开访问';$('searcher-access-label').textContent='开放操作';$('searcher-access-note').textContent='封号 · 解封 · 指令发放';
 await account.init();panel.open();document.body.dataset.ready='true';
}

// Decorative glyphs are generated locally, independently of the player list.
function installDigitRain(){
  const hero=document.querySelector('.console-hero'),sidebar=document.querySelector('.console-sidebar nav');
  const toolbar=document.querySelector('.session-actions');
  if(!hero||!sidebar||!toolbar)return;
  const makeField=count=>{
    const field=document.createElement('div');
    field.className='digit-rain';
    field.setAttribute('aria-hidden','true');
    for(let i=0;i<count;i++){
      const stream=document.createElement('span');
      const length=7+Math.floor(Math.random()*11);
      stream.textContent=Array.from({length},()=>Math.floor(Math.random()*10)).join('\n');
      stream.style.left=(i+.5)*100/count+'%';
      stream.style.setProperty('--start',-Math.random()*95+'%');
      stream.style.animationDuration=(4+Math.random()*6)+'s';
      stream.style.animationDelay=-Math.random()*10+'s';
      field.append(stream);
    }
    return field;
  };
  const banner=makeField(42),rail=makeField(11);
  hero.append(banner);
  sidebar.after(rail);
  const toggle=document.createElement('button');
  toggle.type='button';
  toggle.id='digit-toggle';
  toggle.setAttribute('aria-label','数字流动画');
  toolbar.prepend(toggle);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=false;
  function update(){
    const playing=!paused&&!reduced.matches;
    toggle.hidden=reduced.matches;
    toggle.setAttribute('aria-pressed',String(playing));
    toggle.textContent=playing?'Ⅱ 暂停数字流':'▷ 播放数字流';
    document.body.classList.toggle('digits-paused',!playing||document.hidden);
  }
  toggle.addEventListener('click',()=>{paused=!paused;update();});
  reduced.addEventListener('change',update);
  document.addEventListener('visibilitychange',update);
  update();
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)entry.target.classList.toggle('offscreen',!entry.isIntersecting);
    });
    observer.observe(banner);observer.observe(rail);
  }
}
