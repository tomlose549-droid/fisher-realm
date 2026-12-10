import {CloudError} from './cloud-api.js';
export const SEARCHER_SESSION_KEY='fisher-realm-searcher-session-v1';
const VISITOR_KEY='fisher-realm-searcher-visitor-v1';
export function createSearcherSession({api,storage,uuid=()=>crypto.randomUUID()}={}){
 let visitor=null;const listeners=new Set(),profile={id:'public-searcher',name:'公开访问'};
 function id(){if(!visitor){try{visitor=storage.getItem(VISITOR_KEY);if(!visitor){visitor=uuid();storage.setItem(VISITOR_KEY,visitor);}}catch{visitor=uuid();}}return visitor;}
 const status=()=>({profile:api.configured?profile:null,configured:api.configured,error:null});
 return {status,subscribe(fn){listeners.add(fn);fn(status());return()=>listeners.delete(fn);},async init(){id();},directory(p={}){return api.call('directory',{query:p.query??'',offset:p.offset??0});},
 moderation(op,p={}){const {token,password,domain,visitor:ignored,...args}=p;return api.call('public_searcher',{...args,domain:'moderation',op,visitor:id()});},
 issue(p){const {token,password,domain,visitor:ignored,op,...args}=p;return api.call('public_searcher',{...args,domain:'issue',visitor:id()});},
 dispose(){listeners.clear();}};
}
