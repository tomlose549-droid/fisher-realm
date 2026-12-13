// Public, immutable files only. No access to save slots, account or player storage.
import {FILES} from './asset-catalog.js';
const base=new URL('../',import.meta.url);
const namespace='fisher-static-1:'+base.pathname;
const keyFor=hash=>new URL('__assets__/'+hash,base).href;
const optional=async work=>{
  let timer;
  try{return await Promise.race([work(),new Promise(resolve=>{timer=setTimeout(resolve,850);})]);}
  catch{return undefined;}
  finally{clearTimeout(timer);}
};
let database,cache;
function store(){
  return database??=optional(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open(namespace,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('bytes');
    req.onerror=req.onblocked=()=>reject();
    req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};
  }));
}
function idb(op,hash,data){
  return optional(async()=>{
    const db=await store();
    if(!db)return;
    return new Promise((resolve,reject)=>{
      const txn=db.transaction('bytes',op==='get'||op==='getAllKeys'?'readonly':'readwrite');
      const bucket=txn.objectStore('bytes');
      const req=op==='put'?bucket.put(data,hash):op==='getAllKeys'?bucket.getAllKeys():bucket[op](hash);
      txn.oncomplete=()=>resolve(req.result??true);
      txn.onabort=txn.onerror=()=>reject();
    });
  });
}
const storage=()=>cache??=optional(()=>caches.open(namespace));
async function read(hash,small){
  const fromCache=()=>optional(async()=> (await (await storage())?.match(keyFor(hash)))?.arrayBuffer());
  return small?(await idb('get',hash)??await fromCache()):(await fromCache()??await idb('get',hash));
}
async function save(hash,small,bytes){
  if(small&&await idb('put',hash,bytes))return;
  const stored=await optional(async()=>{
    const target=await storage();
    if(!target)return false;
    await target.put(keyFor(hash),new Response(bytes));
    return true;
  });
  if(!small&&!stored)await idb('put',hash,bytes);
}
export async function pruneAssets(){
  const valid=new Set(Object.values(FILES).map(x=>x[1]));
  await optional(async()=>{
    const cache=await storage();
    for(const request of await cache?.keys()??[]){
      if(!valid.has(request.url.split('/').pop()))await cache.delete(request);
    }
  });
  for(const hash of await idb('getAllKeys')??[])if(!valid.has(hash))await idb('delete',hash);
}
async function valid(bytes,size,hash){
  if(bytes?.byteLength!==size)return false;
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('')===hash;
}
export async function loadBytes(path,download){
  const spec=FILES[path];
  if(!spec||!globalThis.crypto?.subtle)return {bytes:await download(),hit:false};
  const [size,hash]=spec,small=size<98304;
  const cached=await read(hash,small);
  if(cached&&await valid(cached,size,hash))return {bytes:cached,hit:true};
  let bytes=await download();
  // Windows checkouts and GitHub Pages may use different text line endings.
  if(/\.(js|json|gltf)$/.test(path)&&bytes.byteLength!==size){
    bytes=new TextEncoder().encode(new TextDecoder().decode(bytes).replaceAll('\r\n','\n')).buffer;
  }
  if(!await valid(bytes,size,hash))throw Error('素材校验未通过 '+path);
  return {bytes,hit:false,persisted:save(hash,small,bytes)};
}
