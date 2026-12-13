import {assetUrl} from '../release-assets.js';
import {loadBytes} from './asset-store.js';

export function networkLimit(connection,cores=4){
  const {saveData,effectiveType,downlink,rtt}=connection??{};
  if(saveData||cores<=2||/2g/.test(effectiveType)||downlink<1.5||rtt>=500)return 2;
  if(effectiveType==='3g'||downlink<3||rtt>=250)return 3;
  if(downlink>=8&&cores>=8&&rtt<120)return 8;
  return cores>=6?6:4;
}

async function download(path,signal,update){
  for(let attempt=0;attempt<3;attempt++){
    signal.throwIfAborted();
    const timeout=new AbortController(),abort=()=>timeout.abort();
    signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,12000);
    let status=0;
    try{
      const response=await fetch(assetUrl(path),{signal:timeout.signal,cache:attempt?'reload':'default'});
      status=response.status;
      if(!response.ok)throw Error('HTTP '+status+' '+path);
      if(!response.body)return await response.arrayBuffer();
      const reader=response.body.getReader(),chunks=[];
      let size=0;
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        chunks.push(value);
        size+=value.length;
        update(size,value.length);
      }
      const bytes=new Uint8Array(size);
      let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
      return bytes.buffer;
    }catch(error){
      signal.throwIfAborted();
      if(attempt===2||status>=400&&status<500&&![408,429].includes(status))throw error;
      update(0,0);
      await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
    }finally{
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
    }
  }
}

// One job per URL. A foreground consumer can claim a queued preview immediately.
// The small LRU retains encoded bytes only; Three.js resources belong to the scene.
export function createQueue({limit=()=>networkLimit(globalThis.navigator?.connection,globalThis.navigator?.hardwareConcurrency),
  load=loadBytes,budget=32*1024*1024}={}){
  const jobs=new Map(),memory=new Map();
  let active=0,used=0,transferred=0;
  function finish(job,error,bytes){
    if(jobs.get(job.path)===job)jobs.delete(job.path);
    for(const client of job.clients){
      client.cleanup();
      if(error)client.reject(error);else client.resolve(bytes);
    }
    job.clients.clear();
  }
  async function run(job){
    active++;
    job.started=true;
    const {signal}=job.controller;
    try{
      const {bytes,hit}=await load(job.path,()=>download(job.path,signal,(size,delta)=>{
        job.size=size;transferred+=delta;
      }));
      signal.throwIfAborted();
      memory.set(job.path,{bytes,hit});
      used+=bytes.byteLength;
      while(used>budget&&memory.size){
        const oldest=memory.keys().next().value;
        used-=memory.get(oldest).bytes.byteLength;
        memory.delete(oldest);
      }
      finish(job,null,bytes);
    }catch(error){finish(job,error);}
    finally{active--;pump();}
  }
  function pump(){
    const max=limit();
    while(active<max){
      let next,rank=-1;
      for(const job of jobs.values()){
        if(job.started)continue;
        for(const client of job.clients)if(client.priority>rank){rank=client.priority;next=job;}
      }
      if(!next||rank===0&&active>=Math.min(2,max))return;
      void run(next);
    }
  }
  function get(path,signal,priority=2){
    if(signal?.aborted)return Promise.reject(signal.reason);
    const item=memory.get(path);
    if(item){
      memory.delete(path);memory.set(path,item);
      return Promise.resolve(item.bytes);
    }
    if(!jobs.has(path))jobs.set(path,{path,clients:new Set(),controller:new AbortController(),size:0});
    const job=jobs.get(path);
    return new Promise((resolve,reject)=>{
      const client={priority,resolve,reject,cleanup:()=>signal?.removeEventListener('abort',abort)};
      function abort(){
        job.clients.delete(client);
        reject(signal.reason);
        if(!job.clients.size){jobs.delete(path);job.controller.abort();}
      }
      job.clients.add(client);
      signal?.addEventListener('abort',abort,{once:true});
      pump();
    });
  }
  return {get,inspect(path){
    const item=memory.get(path);
    return {ready:!!item,hit:item?.hit??false,size:item?.bytes.byteLength??jobs.get(path)?.size??0};
  },get transferred(){return transferred;},get active(){return active;}};
}
export const assets=createQueue();
