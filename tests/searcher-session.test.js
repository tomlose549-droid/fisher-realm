import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSearcherSession,SEARCHER_SESSION_KEY} from '../searcher-session.js';
import {CloudError} from '../cloud-api.js';
function fixture(){
 const values=new Map([['fisher-realm-account-session-v1','game-session'],['fisher-realm-cloud-cache-v1:game','game-save'],['fisher-realm-save-slots-v1','guest-save']]);
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const calls=[],api={configured:true,async call(action,p){calls.push({action,p});return action==='searcher_auth'?{ok:true,token:'searcher:'+p.name,profile:{id:p.name,name:p.name}}:{ok:true,people:[]};}};
 return {values,storage,calls,api,account:createSearcherSession({api,storage,uuid:()=> 'browser-test-id'})};
}
test('standalone searcher authenticates separately and never reads/writes save leases or the selected game session',async()=>{
 const f=fixture();await f.account.init();await assert.rejects(f.account.moderation('list'),{code:'SESSION_EXPIRED'});
 await f.account.login({name:'a',password:'001234'});await f.account.moderation('list',{token:'forged',op:'forged'});
 assert.deepEqual(f.calls.map(c=>c.action),['searcher_auth','moderation']);assert.equal(f.calls[0].p.password,'001234');assert.equal(f.calls[1].p.token,'searcher:a');assert.equal(f.calls[1].p.op,'list');
 assert.ok(![...f.values.values()].some(v=>v.includes('001234')));assert.ok(!JSON.stringify(f.account.status()).includes('searcher:a'));
 const restored=createSearcherSession({api:f.api,storage:f.storage});await restored.init();assert.equal(restored.status().profile.id,'a');await restored.logout();assert.equal(f.values.has(SEARCHER_SESSION_KEY),false);
 for(const [k,v] of [['fisher-realm-account-session-v1','game-session'],['fisher-realm-cloud-cache-v1:game','game-save'],['fisher-realm-save-slots-v1','guest-save']])assert.equal(f.values.get(k),v);
 assert.ok(!f.calls.some(c=>['auth','state','save','logout','social'].includes(c.action)));
});

test('public directory can load without a session and only forwards search/page fields',async()=>{
 const f=fixture();await f.account.directory({query:'名字',offset:50,token:'forged'});
 assert.deepEqual(f.calls,[{action:'directory',p:{query:'名字',offset:50}}]);
 assert.equal(f.values.has(SEARCHER_SESSION_KEY),false);assert.equal(f.values.has('fisher-realm-browser-id-v1'),false);
});
test('searcher network errors keep its session; blocked session is removed without changing game data',async()=>{
 const f=fixture();await f.account.login({name:'a',password:'001234'});
 f.api.call=async()=>{throw new CloudError('NETWORK');};await assert.rejects(f.account.moderation('list'),{code:'NETWORK'});assert.equal(f.account.status().profile.id,'a');
 f.api.call=async()=>{throw new CloudError('ACCOUNT_BLOCKED');};await assert.rejects(f.account.moderation('list'),{code:'ACCOUNT_BLOCKED'});assert.equal(f.account.status().profile,null);assert.equal(f.values.get('fisher-realm-account-session-v1'),'game-session');
});
test('old searcher responses and errors cannot affect a newly logged-in searcher account',async()=>{
 for(const rejection of [true,false]){
  const f=fixture();await f.account.login({name:'a',password:'001234'});const original=f.api.call;let release;
  f.api.call=async(action,p)=>action==='moderation'?new Promise((resolve,reject)=>release=()=>rejection?reject(new CloudError('ACCOUNT_BLOCKED')):resolve({ok:true})):original(action,p);
  const pending=f.account.moderation('list');await f.account.login({name:'b',password:'001234'});release();await assert.rejects(pending,{code:'LOCAL_CHANGED'});assert.equal(f.account.status().profile.id,'b');
 }
});
