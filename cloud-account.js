import {createSaveSlots,SAVE_SLOTS_KEY} from './save-slots.js';
import {CloudError} from './cloud-api.js';

export const ACCOUNT_SESSION_KEY='fisher-realm-account-session-v1';
export const DEVICE_KEY='fisher-realm-browser-id-v1';
export const LEGACY_SOURCE_KEY='fisher-realm-legacy-source-v1';
export const ACCOUNT_CACHE_PREFIX='fisher-realm-cloud-cache-v1:';
const clone=value=>structuredClone(value);
// PostgreSQL jsonb reorders object keys. Equality must compare values, not serialization order.
const same=(a,b)=>a===b||!!(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)
  &&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(key=>Object.hasOwn(b,key)&&same(a[key],b[key])));
const json=(storage,key)=>{const raw=storage.getItem(key);return raw===null?null:JSON.parse(raw);};
const canonical=data=>{
  // Reuse the actual three-slot validator; malformed cloud/cache data never becomes a blank save.
  if(!data)throw new CloudError('INVALID_SAVE');
  try{createSaveSlots({storage:{getItem:key=>key===SAVE_SLOTS_KEY?JSON.stringify(data):null}});}catch{throw new CloudError('INVALID_SAVE');}
  return data;
};

/** Synchronous, atomic local journal + asynchronous cloud CAS. Never put a password in storage. */
export function createCloudAccount({api,storage,tabStorage,uuid=()=>crypto.randomUUID(),now=()=>Date.now(),schedule=setTimeout,cancel=clearTimeout}={}){
  let session=null,sessionText=null,cache=null,cacheText=null,phase='guest',error=null,expires=0,timer=null,inflight=null,initializing=null,tabId=null;
  let networkTail=Promise.resolve(),connectionGeneration=0;
  // Only local journal writes may overlap a request. Auth, refresh, upload and takeover serialize.
  function serial(task){const run=networkTail.then(task,task);networkTail=run.catch(()=>{});return run;}
  const listeners=new Set();
  const key=()=>ACCOUNT_CACHE_PREFIX+session.profile.id;
  const status=()=>({phase,profile:session?clone(session.profile):null,error:error?.message??null,errorCode:error?.code??null,
    configured:api.configured,dirty:!!cache?.dirty,canPlay:!session?phase==='guest':(['ready','pending','saving'].includes(phase)&&now()<expires)});
  const emit=()=>{for(const fn of listeners)fn(status());};
  function fail(cause){error=cause instanceof CloudError?cause:new CloudError('LOCAL_STORAGE');phase='blocked';expires=0;emit();return error;}
  function id(store,name){let value=store.getItem(name);if(!value){value=uuid();store.setItem(name,value);}return value;}
  function checkSession(){if(storage.getItem(ACCOUNT_SESSION_KEY)!==sessionText)throw new CloudError('LOCAL_CHANGED');}
  function readCache(){
    const value=json(storage,key());
    if(value){if(value.version!==1||value.accountId!==session.profile.id||!Number.isSafeInteger(value.revision)||value.revision<0)throw new CloudError('INVALID_SAVE');canonical(value.data);}
    return value;
  }
  function persist(next){
    checkSession();if(storage.getItem(key())!==cacheText)throw new CloudError('LOCAL_CHANGED');
    const text=JSON.stringify(next);storage.setItem(key(),text);cache=next;cacheText=text;
  }
  function queue(){cancel(timer);timer=schedule(()=>void flush(),500);}
  const scopedStorage={
    getItem(name){
      if(!session)return storage.getItem(name);
      if(name!==SAVE_SLOTS_KEY)return null;
      if(!cache)throw new CloudError('INVALID_SAVE');
      // Read the current disk value so save-slots also sees writes by another tab.
      return JSON.stringify(readCache()?.data??cache.data);
    },
    setItem(name,text){
      if(!session)return storage.setItem(name,text);
      try{
        checkSession();if(name!==SAVE_SLOTS_KEY)throw new CloudError('INVALID_SAVE');
        if(!status().canPlay)throw error??new CloudError('WRITER_CHANGED');
        const data=canonical(JSON.parse(text));
        persist({...cache,data,dirty:true});phase='pending';emit();queue();
      }catch(cause){throw fail(cause);}
    },
    removeItem(name){if(!session)storage.removeItem(name);}
  };
  async function reconcile({takeover=false,replace=false}={}){
    checkSession();const generation=connectionGeneration,base=cache?clone(cache):null,
      reply=await api.call('state',{token:session.token,client:tabId,takeover,...(base&&!base.dirty?{revision:base.revision}:{})});
    if(generation!==connectionGeneration)throw new CloudError('NETWORK');
    if(reply.profile&&reply.profile.id!==session.profile.id)throw new CloudError('SESSION_EXPIRED');
    if(reply.unchanged&&base&&!base.dirty&&reply.revision===base.revision)reply.data=base.data;else canonical(reply.data);
    if(!reply.writable)throw new CloudError('WRITER_CHANGED');
    if(cache?.dirty){
      if(same(cache.data,reply.data))persist({...cache,dirty:false,revision:reply.revision,epoch:reply.epoch,pending:null});
      else if(cache.pending&&same(cache.pending.data,reply.data)&&reply.revision===cache.revision+1)
        persist({...cache,revision:reply.revision,epoch:reply.epoch,pending:null});
      else if(cache.revision===reply.revision)persist({...cache,epoch:reply.epoch,pending:null});
      else throw new CloudError('SAVE_CONFLICT');
    }else{
      if(cache&&!replace&&!same(cache.data,reply.data))throw new CloudError('SAVE_CONFLICT');
      persist({version:1,accountId:session.profile.id,revision:reply.revision,epoch:reply.epoch,data:reply.data,dirty:false,pending:null});
    }
    expires=now()+70000;error=null;phase=cache.dirty?'pending':'ready';emit();
    return reply;
  }
  async function upload(){
    if(!session)return true;
    try{
      const generation=connectionGeneration;
      checkSession();if(!cache||now()>=expires||phase==='blocked')await reconcile();
      while(cache.dirty){
        // Persist the exact request before sending. A lost acknowledgement can be retried safely.
        if(!cache.pending)persist({...cache,pending:{request:uuid(),data:clone(cache.data),revision:cache.revision,epoch:cache.epoch}});
        const pending=clone(cache.pending);phase='saving';emit();
        const reply=await api.call('save',{token:session.token,client:tabId,...pending});
        persist({...cache,revision:reply.revision,epoch:reply.epoch,dirty:!same(cache.data,pending.data),pending:null});
        expires=now()+70000;
        if(generation!==connectionGeneration)throw new CloudError('NETWORK');
      }
      phase='ready';error=null;emit();return true;
    }catch(cause){fail(cause);return false;}
  }
  function flush(){cancel(timer);timer=null;if(!session)return Promise.resolve(true);if(!inflight)inflight=serial(upload).finally(()=>{inflight=null;});return inflight;}
  async function restoreSession(){
      try{
        sessionText=storage.getItem(ACCOUNT_SESSION_KEY);session=sessionText?JSON.parse(sessionText):null;
        if(!session){phase='guest';emit();return;}
        if(typeof session.token!=='string'||!session.profile?.id)throw new CloudError('SESSION_EXPIRED');
        tabId=id(tabStorage,'fisher-realm-cloud-tab-v1');cache=readCache();cacheText=storage.getItem(key());
        phase='loading';emit();await reconcile({replace:true});if(cache.dirty)await upload();
      }catch(cause){fail(cause);}
  }
  function init(){return initializing??=serial(restoreSession);}
  return {
    get storage(){
      // Existing game models keep this identity. A later login must not redirect old writes.
      const identity=session?.profile?.id??null;
      const guard=()=>{if((session?.profile?.id??null)!==identity)throw new CloudError('LOCAL_CHANGED');};
      return {getItem(name){guard();return scopedStorage.getItem(name);},setItem(name,text){guard();return scopedStorage.setItem(name,text);},removeItem(name){guard();return scopedStorage.removeItem(name);}};
    },status,init,flush,
    async giftList(p={}){if(!session)throw new CloudError('SESSION_EXPIRED');const identity=session.profile.id;checkSession();const r=await api.call('gifts',{...p,op:'list',token:session.token});checkSession();if(identity!==session.profile.id)throw new CloudError('LOCAL_CHANGED');return r;},
    giftTransaction(op,args={},transform){return serial(async()=>{
      if(!session)throw new CloudError('SESSION_EXPIRED');
      if(!await upload())throw error;checkSession();
      const data=transform?transform(clone(cache.data)):null;
      const payload={...args,op,token:session.token,client:tabId,epoch:cache.epoch,revision:cache.revision,request:args.request??uuid(),...(data?{data}:{})};
      phase='loading';emit();
      try{
        let r;
        try{r=await api.call('gifts',payload);}catch(e){if(e.code!=='NETWORK')throw e;r=await api.call('gifts',payload);}
        canonical(r.data);persist({...cache,data:r.data,revision:r.revision,epoch:r.epoch,dirty:false,pending:null});
        expires=now()+70000;phase='ready';error=null;emit();return r;
      }catch(e){if(['NETWORK','LOCAL_STORAGE','LOCAL_CHANGED','SAVE_CONFLICT','WRITER_CHANGED','ACCOUNT_BLOCKED','SESSION_EXPIRED'].includes(e.code))throw fail(e);phase='ready';emit();throw e;}
    });},
    async social(op,p={}){
      if(!session)throw new CloudError('SESSION_EXPIRED');
      checkSession();const identity=session.profile.id,token=session.token;
      // Social requests have no save lease and never queue behind or delay a game save.
      const reply=await api.call('social',{...p,op,token});
      if(session?.profile.id!==identity||session.token!==token)throw new CloudError('LOCAL_CHANGED');
      checkSession();
      if(reply.profile?.id!==identity)throw new CloudError('SESSION_EXPIRED');
      if((reply.profile.nameVersion??0)>=(session.profile.nameVersion??0)&&reply.profile.name!==session.profile.name){
        const next={...session,profile:{...session.profile,name:reply.profile.name,nameVersion:reply.profile.nameVersion??0}};
        const text=JSON.stringify(next);try{storage.setItem(ACCOUNT_SESSION_KEY,text);}catch{throw new CloudError('LOCAL_STORAGE');}
        session=next;sessionText=text;emit();
      }else if((reply.profile.nameVersion??0)>(session.profile.nameVersion??0)){
        const next={...session,profile:{...session.profile,nameVersion:reply.profile.nameVersion}};
        const text=JSON.stringify(next);try{storage.setItem(ACCOUNT_SESSION_KEY,text);}catch{throw new CloudError('LOCAL_STORAGE');}
        session=next;sessionText=text;
      }
      return reply;
    },
    subscribe(fn){listeners.add(fn);fn(status());return ()=>listeners.delete(fn);},
    login({name,password,importLegacy=false}){return serial(async()=>{
      if(!api.configured)throw new CloudError('NOT_CONFIGURED');
      const reauth=!!session&&name.trim().normalize('NFKC').toLowerCase()===session.profile.name.normalize('NFKC').toLowerCase();
      if(session&&!reauth){
        checkSession();if(!cache)throw error??new CloudError('INVALID_SAVE');
        // Leaving a fully synced account does not require taking its write lease from another device.
        if(cache.dirty&&!(await upload()))throw error;
      }
      let reply;
      try{
        const legacy=importLegacy?createSaveSlots({storage}).snapshot():null;
        const source=importLegacy?id(storage,LEGACY_SOURCE_KEY):null;
        reply=await api.call('auth',{name,password,device:id(storage,DEVICE_KEY),legacy,source});
        // Only switch the selected account after the auth/import transaction has succeeded.
        const next={token:reply.token,profile:reply.profile,expiresAt:reply.expiresAt};
        const text=JSON.stringify(next);storage.setItem(ACCOUNT_SESSION_KEY,text);
        session=next;sessionText=text;cache=null;cacheText=null;initializing=null;
        // Mark migration success separately; guest data remains intact as a local backup.
        if(reply.imported)try{storage.setItem('fisher-realm-legacy-bound-v1',reply.profile.id);}catch{}
      }catch(cause){throw cause instanceof CloudError?cause:new CloudError('LOCAL_STORAGE');}
      await restoreSession();initializing=Promise.resolve();return reply;
    });},
    refresh(){return serial(async()=>{
      if(!session)return true;
      try{await reconcile();return await upload();}catch(cause){fail(cause);return false;}
    });},
    useCloud(){return serial(async()=>{
      if(!session)return false;
      try{
        // Do not throw away an unsynced journal silently. Backup must persist first.
        if(cache?.dirty)storage.setItem(key()+':backup:'+now(),JSON.stringify(cache));
        const reply=await api.call('state',{token:session.token,client:tabId,takeover:true});canonical(reply.data);
        if(!reply.writable)throw new CloudError('WRITER_CHANGED');
        persist({version:1,accountId:session.profile.id,revision:reply.revision,epoch:reply.epoch,data:reply.data,dirty:false,pending:null});
        error=null;expires=now()+70000;phase='ready';emit();return true;
      }catch(cause){fail(cause);return false;}
    });},
    takeover(){return serial(async()=>{
      if(!session)return false;
      try{await reconcile({takeover:true,replace:true});return await upload();}catch(cause){fail(cause);return false;}
    });},
    logout(){return serial(async()=>{
      if(session){
        checkSession();if(!cache)throw new CloudError('INVALID_SAVE');
        if(cache.dirty&&!(await upload()))throw error;
        try{await api.call('logout',{token:session.token,client:tabId});}
        catch(cause){if(!['NETWORK','NOT_CONFIGURED','SESSION_EXPIRED','ACCOUNT_BLOCKED','BROWSER_BLOCKED'].includes(cause.code))throw cause;}
        storage.removeItem(ACCOUNT_SESSION_KEY);
      }
      session=null;sessionText=null;cache=null;cacheText=null;expires=0;phase='guest';error=null;emit();
    });},
    markOffline(){connectionGeneration++;if(session)fail(new CloudError('NETWORK'));},
    externalSessionChanged(){if(session)fail(new CloudError('LOCAL_CHANGED'));},
    backup(){return cache?clone(cache):null;},
    // A malformed/missing session never grants writes to another account's cache.
    dispose(){cancel(timer);listeners.clear();}
  };
}
