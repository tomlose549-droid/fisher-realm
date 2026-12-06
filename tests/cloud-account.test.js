import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createCloudAccount,ACCOUNT_SESSION_KEY,ACCOUNT_CACHE_PREFIX} from '../cloud-account.js';
import {CloudError,createCloudAPI} from '../cloud-api.js';
import {createSaveSlots,SAVE_SLOTS_KEY} from '../save-slots.js';
import {PLAYER_STORAGE_KEY} from '../player-storage.js';

function memory(){const map=new Map();return {map,fail:false,getItem:k=>map.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');map.set(k,String(v));},removeItem(k){if(this.fail)throw Error('quota');map.delete(k);}};}
function fixture(){
  const storage=memory(),tabStorage=memory(),docs=new Map();let selected=null,network=false,loseAck=false,clock=0;
  const blank=()=>createSaveSlots({storage:memory()}).snapshot();
  const api={configured:true,async call(action,p){
    if(network)throw new CloudError('NETWORK');
    if(action==='auth'){selected=p.name;if(!docs.has(selected))docs.set(selected,{data:p.legacy??blank(),revision:0,epoch:1});return {ok:true,token:'session:'+selected,profile:{id:selected,name:selected}};}
    const id=p.token?.slice('session:'.length),doc=docs.get(id);if(!doc)throw new CloudError('SESSION_EXPIRED');
    if(action==='state')return p.revision===doc.revision?{ok:true,revision:doc.revision,epoch:doc.epoch,unchanged:true,writable:true}:{ok:true,...structuredClone(doc),writable:true};
    if(action==='save'){
      if(p.epoch!==doc.epoch)throw new CloudError('WRITER_CHANGED');
      if(p.request===doc.request)return {ok:true,revision:doc.revision,epoch:doc.epoch};
      if(p.revision!==doc.revision)throw new CloudError('SAVE_CONFLICT');
      doc.data=structuredClone(p.data);doc.revision++;doc.request=p.request;
      if(loseAck){loseAck=false;throw new CloudError('NETWORK');}
      return {ok:true,revision:doc.revision,epoch:doc.epoch};
    }
    return {ok:true};
  }};
  const make=()=>createCloudAccount({api,storage,tabStorage,uuid:randomUUID,now:()=>clock,schedule:()=>0,cancel:()=>{}});
  const change=(manager,value)=>{const slots=createSaveSlots({storage:manager.storage});slots.storage.setItem(PLAYER_STORAGE_KEY,JSON.stringify({version:1,items:[],marker:value}));};
  return {storage,tabStorage,api,docs,make,change,set network(v){network=v;},set loseAck(v){loseAck=v;},set clock(v){clock=v;}};
}

test('moderation uses current session, cannot forge token, preserves saves on network failure and stops blocked writes',async()=>{
  const f=fixture(),m=f.make();await m.init();await assert.rejects(m.moderation('list'),{code:'SESSION_EXPIRED'});
  await m.login({name:'a',password:'001234'});const original=f.api.call,before=m.backup();let deny=false;
  f.api.call=async(action,p)=>{
    if(action==='moderation'){assert.equal(p.token,'session:a');assert.equal(p.op,'list');throw new CloudError(deny?'ACCOUNT_BLOCKED':'NETWORK');}
    return original(action,p);
  };
  await assert.rejects(m.moderation('list',{token:'forged',op:'forged'}),{code:'NETWORK'});assert.equal(m.status().canPlay,true);assert.deepEqual(m.backup(),before);
  deny=true;await assert.rejects(m.moderation('list'),{code:'ACCOUNT_BLOCKED'});assert.equal(m.status().canPlay,false);assert.deepEqual(m.backup(),before);
  assert.ok(!JSON.stringify(m.status()).includes('session:a'));
});
test('late moderation response or rejection cannot affect a newly selected account',async()=>{
  for(const rejected of [false,true]){
    const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});const original=f.api.call;let release;
    f.api.call=async(action,p)=>action==='moderation'?new Promise((resolve,reject)=>release=()=>rejected?reject(new CloudError('ACCOUNT_BLOCKED')):resolve({ok:true,people:[]})):original(action,p);
    const response=m.moderation('list');await m.login({name:'b',password:'001234'});release();
    await assert.rejects(response,{code:'LOCAL_CHANGED'});assert.equal(m.status().profile.id,'b');assert.equal(m.status().canPlay,true);
  }
});

test('social RPC requires login, keeps its server token private and does not need a save lease',async()=>{
  const f=fixture(),m=f.make();await m.init();await assert.rejects(m.social('pulse'),{code:'SESSION_EXPIRED'});
  await m.login({name:'a',password:'001234'});const original=f.api.call;
  f.api.call=async(action,p)=>{
    if(action==='social'){assert.equal(p.token,'session:a');assert.equal(p.op,'pulse');return {ok:true,profile:{id:'a',name:'a',nameVersion:0},requestCount:0};}
    if(action==='state')throw new CloudError('WRITER_CHANGED');return original(action,p);
  };
  await m.refresh();assert.equal(m.status().canPlay,false);assert.equal((await m.social('pulse',{token:'forged',op:'forged'})).requestCount,0);
  assert.equal(m.status().errorCode,'WRITER_CHANGED');assert.ok(!JSON.stringify(m.status()).includes('session:a'));
});
test('social errors cannot block a healthy save and rename preserves the scoped save identity',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});const adapter=m.storage,original=f.api.call;
  f.api.call=async(action,p)=>action==='social'?Promise.reject(new CloudError('NETWORK')):original(action,p);
  await assert.rejects(m.social('pulse'),{code:'NETWORK'});assert.equal(m.status().canPlay,true);
  f.api.call=async(action,p)=>action==='social'?{ok:true,profile:{id:'a',name:'renamed',nameVersion:1}}:original(action,p);
  await m.social('rename',{name:'renamed'});assert.equal(m.status().profile.name,'renamed');assert.equal(m.status().profile.id,'a');
  const slots=createSaveSlots({storage:adapter});slots.storage.setItem(PLAYER_STORAGE_KEY,JSON.stringify({version:1,items:[],marker:'same-save'}));assert.equal(await m.flush(),true);
  assert.equal(f.docs.get('a').data.slots[0].data.inventory.marker,'same-save');
  f.api.call=async(action,p)=>action==='social'?{ok:true,profile:{id:'a',name:'old-name',nameVersion:0}}:original(action,p);
  await m.social('pulse');assert.equal(m.status().profile.name,'renamed');
});
test('a late social response cannot rename another account after account switching',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});const original=f.api.call;let release;
  f.api.call=async(action,p)=>action==='social'?new Promise(r=>release=()=>r({ok:true,profile:{id:'a',name:'late',nameVersion:1}})):original(action,p);
  const response=m.social('rename',{name:'late'});await m.login({name:'b',password:'001234'});release();
  await assert.rejects(response,{code:'LOCAL_CHANGED'});assert.equal(m.status().profile.name,'b');assert.equal(JSON.parse(f.storage.getItem(ACCOUNT_SESSION_KEY)).profile.id,'b');
});
test('guest works without cloud configuration and credentials never persist',async()=>{
  const f=fixture(),m=f.make();await m.init();assert.equal(m.status().canPlay,true);f.change(m,'guest');const guest=f.storage.getItem(SAVE_SLOTS_KEY);
  await m.login({name:'a',password:'001234',importLegacy:true});assert.equal(m.status().phase,'ready');assert.equal(f.storage.getItem(SAVE_SLOTS_KEY),guest);
  assert.ok([...f.storage.map.values()].every(v=>!v.includes('001234')));assert.ok(!JSON.stringify(m.status()).includes('session:a'));
  await m.logout();assert.equal(m.storage.getItem(SAVE_SLOTS_KEY),guest);
});
test('three cloud slots and accounts remain isolated across login, logout and reload',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.change(m,'account-a');await m.flush();
  const previousRuntimeStorage=m.storage;
  let slots=createSaveSlots({storage:m.storage});assert.equal(slots.create().ok,true);await m.flush();
  await m.login({name:'b',password:'001234'});slots=createSaveSlots({storage:m.storage});assert.equal(slots.snapshot().slots.length,1);f.change(m,'account-b');await m.flush();
  assert.throws(()=>previousRuntimeStorage.setItem(SAVE_SLOTS_KEY,JSON.stringify(slots.snapshot())),{code:'LOCAL_CHANGED'});
  await m.login({name:'a',password:'001234'});slots=createSaveSlots({storage:m.storage});assert.equal(slots.snapshot().slots.length,2);assert.equal(slots.snapshot().slots[0].data.inventory.marker,'account-a');
  const reloaded=f.make();await reloaded.init();assert.deepEqual(createSaveSlots({storage:reloaded.storage}).snapshot(),slots.snapshot());
});
test('offline failure journals progress and blocks account switch; reconnect retries without duplication',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.change(m,'before-offline');f.network=true;
  assert.equal(await m.flush(),false);assert.equal(m.status().canPlay,false);assert.equal(m.backup().dirty,true);
  await assert.rejects(m.login({name:'b',password:'001234'}),{code:'NETWORK'});
  assert.throws(()=>f.change(m,'lost'),{code:'NETWORK'});assert.equal(m.backup().data.slots[0].data.inventory.marker,'before-offline');
  f.network=false;assert.equal(await m.refresh(),true);assert.equal(f.docs.get('a').revision,1);assert.equal(m.status().dirty,false);
});
test('offline sign-out permits guest play only when cloud progress was already confirmed',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.change(m,'confirmed');await m.flush();
  f.network=true;m.markOffline();await m.logout();assert.equal(m.status().phase,'guest');assert.equal(m.status().canPlay,true);
  f.network=false;await m.login({name:'a',password:'001234'});f.change(m,'pending');f.network=true;m.markOffline();
  await assert.rejects(m.logout(),{code:'NETWORK'});assert.equal(m.status().profile.name,'a');assert.equal(m.backup().dirty,true);
});
test('switching away from a clean account does not require its lost write lease',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.change(m,'confirmed');await m.flush();
  const original=f.api.call;f.api.call=async(action,p)=>{if(action==='state'&&p.token==='session:a')throw new CloudError('WRITER_CHANGED');return original(action,p);};
  assert.equal(await m.refresh(),false);assert.equal(m.status().canPlay,false);assert.equal(m.status().dirty,false);
  await m.login({name:'b',password:'001234'});assert.equal(m.status().profile.name,'b');assert.equal(f.docs.get('a').data.slots[0].data.inventory.marker,'confirmed');
});
test('lost acknowledgement recovers, including another local change while request is in flight',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.change(m,'saved');f.loseAck=true;
  assert.equal(await m.flush(),false);assert.equal(f.docs.get('a').revision,1);assert.equal(await m.refresh(),true);assert.equal(f.docs.get('a').revision,1);
  const original=f.api.call;let notify,release;const sending=new Promise(r=>notify=r),wait=new Promise(r=>release=r);
  f.api.call=async(action,p)=>{if(action==='save'){notify();await wait;}return original(action,p);};
  f.change(m,'intermediate');const upload=m.flush();await sending;f.change(m,'final');f.loseAck=true;release();await upload;
  assert.equal(await m.refresh(),true);assert.equal(f.docs.get('a').data.slots[0].data.inventory.marker,'final');assert.equal(f.docs.get('a').revision,3);
});
test('cloud conflict never overwrites; local backup must persist before using cloud data',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.change(m,'local');f.docs.get('a').revision=7;
  assert.equal(await m.flush(),false);assert.equal(m.status().errorCode,'SAVE_CONFLICT');assert.equal(m.backup().data.slots[0].data.inventory.marker,'local');
  f.storage.fail=true;assert.equal(await m.useCloud(),false);assert.equal(m.backup().dirty,true);f.storage.fail=false;
  assert.equal(await m.useCloud(),true);assert.equal(m.backup().revision,7);const backups=[...f.storage.map.keys()].filter(k=>k.includes(':backup:'));assert.equal(backups.length,1);
  assert.equal(JSON.parse(f.storage.getItem(backups[0])).data.slots[0].data.inventory.marker,'local');
});
test('local journal quota errors roll back mutations; another tab/account cannot overwrite',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.storage.fail=true;
  assert.throws(()=>f.change(m,'should-not-commit'),{code:'LOCAL_STORAGE'});assert.equal(m.backup().dirty,false);f.storage.fail=false;await m.refresh();
  f.storage.setItem(ACCOUNT_SESSION_KEY,'another-session');assert.throws(()=>f.change(m,'should-not-commit'),{code:'LOCAL_CHANGED'});
  assert.equal(JSON.parse(f.storage.getItem(ACCOUNT_CACHE_PREFIX+'a')).dirty,false);
});
test('jsonb object key ordering cannot cause a false sync conflict or duplicate upload',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});f.change(m,'ordered');f.loseAck=true;await m.flush();
  const reorder=v=>Array.isArray(v)?v.map(reorder):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).reverse().map(k=>[k,reorder(v[k])])):v;
  f.docs.get('a').data=reorder(f.docs.get('a').data);assert.equal(await m.refresh(),true);assert.equal(f.docs.get('a').revision,1);
  f.docs.get('a').data=reorder(f.docs.get('a').data);assert.equal(await m.refresh(),true);assert.equal(m.status().errorCode,null);
});
test('concurrent refresh, save and account switch serialize network replies',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});
  let active=0,peak=0;const original=f.api.call;
  f.api.call=async(...args)=>{active++;peak=Math.max(peak,active);try{await new Promise(r=>setImmediate(r));return await original(...args);}finally{active--;}};
  f.change(m,'latest');const results=await Promise.all([m.refresh(),m.flush(),m.refresh(),m.login({name:'b',password:'001234'})]);
  assert.equal(results[0],true);assert.equal(results[1],true);assert.equal(results[2],true);assert.equal(peak,1);
  assert.equal(f.docs.get('a').data.slots[0].data.inventory.marker,'latest');assert.equal(m.status().profile.name,'b');assert.equal(m.status().phase,'ready');
});
test('a local transaction during a metadata-only heartbeat is retained and uploaded',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});
  let notify,release;const started=new Promise(r=>notify=r),wait=new Promise(r=>release=r),original=f.api.call;
  f.api.call=async(action,p)=>{if(action==='state'){notify();await wait;}return original(action,p);};
  const refreshing=m.refresh();await started;f.change(m,'during-heartbeat');release();assert.equal(await refreshing,true);
  assert.equal(f.docs.get('a').data.slots[0].data.inventory.marker,'during-heartbeat');assert.equal(f.docs.get('a').revision,1);
});
test('a late successful response cannot resume play after an offline event',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});
  let notify,release;const started=new Promise(r=>notify=r),wait=new Promise(r=>release=r),original=f.api.call;
  f.api.call=async(action,p)=>{if(action==='save'){notify();await wait;}return original(action,p);};
  f.change(m,'acknowledged');const uploading=m.flush();await started;m.markOffline();release();assert.equal(await uploading,false);
  assert.equal(m.status().canPlay,false);assert.equal(m.status().dirty,false);assert.equal(await m.refresh(),true);assert.equal(m.status().canPlay,true);
});
test('malformed cached document is protected instead of silently replaced by a blank save',async()=>{
  const f=fixture(),m=f.make();await m.init();await m.login({name:'a',password:'001234'});const invalid='{"version":1,"accountId":"a","revision":0,"data":{}}';
  f.storage.setItem(ACCOUNT_CACHE_PREFIX+'a',invalid);const reload=f.make();await reload.init();assert.equal(reload.status().canPlay,false);assert.equal(f.storage.getItem(ACCOUNT_CACHE_PREFIX+'a'),invalid);
});
test('HTTP client validates public-only keys, handles timeouts and returns no raw errors',async()=>{
  const make=(key,fetcher)=>createCloudAPI({url:'https://example.supabase.co',publicKey:key,fetcher,timeout:5});
  assert.equal(make('sb_secret_not-allowed').configured,false);
  const anon='eyJ.'+Buffer.from(JSON.stringify({role:'anon'})).toString('base64url')+'.sig';
  assert.equal(make(anon).configured,true);
  const admin='eyJ.'+Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')+'.sig';assert.equal(make(admin).configured,false);
  const api=make('sb_publishable_public',async(url,init)=>{assert.equal(init.credentials,'omit');assert.equal(init.referrerPolicy,'no-referrer');assert.equal(new URL(url).search,'');return {ok:true,json:async()=>({ok:false,error:'WRONG_PASSWORD'})};});
  await assert.rejects(api.call('auth',{}),{code:'WRONG_PASSWORD'});
  await assert.rejects(make('sb_publishable_public',(_url,{signal})=>new Promise((_r,reject)=>signal.addEventListener('abort',()=>reject(Error('sensitive raw error'))))).call('state',{}),{code:'NETWORK'});
});
