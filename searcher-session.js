import {CloudError} from './cloud-api.js';

export const SEARCHER_SESSION_KEY='fisher-realm-searcher-session-v1';
// Same origin/browser identity as the game, but never its selected account or save cache.
const DEVICE_KEY='fisher-realm-browser-id-v1';
export function createSearcherSession({api,storage,uuid=()=>crypto.randomUUID()}={}){
 let session=null,text=null,ready=false,error=null;const listeners=new Set();
 const status=()=>({profile:ready&&session?structuredClone(session.profile):null,configured:api.configured,error:error?.message??null});
 const emit=()=>listeners.forEach(fn=>fn(status()));
 function check(token){if(session?.token!==token||storage.getItem(SEARCHER_SESSION_KEY)!==text)throw new CloudError('LOCAL_CHANGED');}
 function clear(cause=null){if(text!==null&&storage.getItem(SEARCHER_SESSION_KEY)===text)storage.removeItem(SEARCHER_SESSION_KEY);session=null;text=null;ready=false;error=cause;emit();}
 return {status,subscribe(fn){listeners.add(fn);fn(status());return()=>listeners.delete(fn);},
  directory(p={}){return api.call('directory',{query:p.query??'',offset:p.offset??0});},
  async init(){try{
   text=storage.getItem(SEARCHER_SESSION_KEY);if(!text)return;session=JSON.parse(text);
   if(!session?.profile?.id||typeof session.token!=='string')throw new CloudError('SESSION_EXPIRED');
   const token=session.token;await api.call('moderation',{op:'list',token});check(token);ready=true;error=null;emit();
  }catch(e){const cause=e instanceof CloudError?e:new CloudError('LOCAL_STORAGE');if(cause.code==='NETWORK'){ready=false;error=cause;emit();}else clear(cause);}},
  async login({name,password}){
   if(!api.configured)throw new CloudError('NOT_CONFIGURED');
   let device=storage.getItem(DEVICE_KEY);if(!device){device=uuid();storage.setItem(DEVICE_KEY,device);}
   const reply=await api.call('searcher_auth',{name,password,device});
   const next={token:reply.token,profile:reply.profile,expiresAt:reply.expiresAt},nextText=JSON.stringify(next);
   try{storage.setItem(SEARCHER_SESSION_KEY,nextText);}catch{throw new CloudError('LOCAL_STORAGE');}
   session=next;text=nextText;ready=true;error=null;emit();return reply;
  },
  async issue(p){if(!ready||!session)throw new CloudError('SESSION_EXPIRED');const token=session.token;check(token);const r=await api.call('gifts',{...p,op:'issue',token});check(token);return r;},
  async moderation(op,p={}){
   if(!ready||!session)throw new CloudError('SESSION_EXPIRED');const token=session.token;check(token);
   try{const reply=await api.call('moderation',{...p,op,token});check(token);return reply;}
   catch(e){check(token);if(['SESSION_EXPIRED','ACCOUNT_BLOCKED','BROWSER_BLOCKED'].includes(e.code))clear(e);throw e;}
  },
  async logout(){if(!session)return;const token=session.token;check(token);try{await api.call('searcher_logout',{token});}finally{check(token);clear();}},
  externalSessionChanged(){session=null;text=null;ready=false;error=new CloudError('LOCAL_CHANGED');emit();},
  dispose(){listeners.clear();}
 };
}
