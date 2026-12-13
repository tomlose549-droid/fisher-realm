// Limit interception to versioned native browser requests in this deployment.
// Scene files and Basis use the page queue directly so cancellation and byte
// progress work even without a controlling service worker.
import {FILES} from './rendering/asset-catalog.js';
import {loadBytes} from './rendering/asset-store.js';
const base=new URL('./',self.location.href);
const version=new URL(self.location.href).search;
const types={js:'text/javascript',webp:'image/webp',png:'image/png',jpg:'image/jpeg',mp3:'audio/mpeg',wav:'audio/wav'};
const active=new Map();
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.search!==version||!url.href.startsWith(base.href))return;
  const path=url.pathname.slice(base.pathname.length),type=types[path.split('.').pop()];
  if(!type||!Object.hasOwn(FILES,path)||! /^(vendor\/(?!addons\/libs\/basis\/)|map-images\/|profile-images\/|audio\/|map-assets\/weather\/)/.test(path))return;
  const range=request.headers.get('Range');
  if(range&&!/^bytes=\d+-\d*$/.test(range))return;
  if(!active.has(path)){
    const job=loadBytes(path,async()=>{
      const response=await fetch(url,{credentials:'omit'});
      if(response.status!==200)throw Error('HTTP '+response.status);
      return response.arrayBuffer();
    });
    active.set(path,job);
    event.waitUntil(job.then(result=>result.persisted).catch(()=>{}).finally(()=>active.delete(path)));
  }
  event.respondWith(active.get(path).then(({bytes})=>{
    const headers={'Content-Type':type,'Accept-Ranges':'bytes'};
    if(!range)return new Response(bytes,{headers});
    const [first,last]=range.slice(6).split('-');
    const end=last?Math.min(Number(last)+1,bytes.byteLength):bytes.byteLength;
    if(+first>=end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.byteLength}});
    headers['Content-Range']='bytes '+first+'-'+(end-1)+'/'+bytes.byteLength;
    headers['Content-Length']=String(end-first);
    return new Response(bytes.slice(+first,end),{status:206,headers});
  }).catch(()=>fetch(request)));
});
