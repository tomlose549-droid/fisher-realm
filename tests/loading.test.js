import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createQueue,networkLimit} from '../rendering/asset-queue.js';
import {assetPlan,decoder} from '../rendering/map-loading.js';
import {FILES} from '../rendering/asset-catalog.js';
import {WORLD_LOCATIONS} from '../world-map-data.js';

test('asset catalog matches the checked-out maps, renderer LOD groups and binary fingerprints',()=>{
  execFileSync(process.execPath,['scripts/build-asset-catalog.mjs','--check']);
  for(const {id} of WORLD_LOCATIONS){
    assert.deepEqual(assetPlan(id,'low'),[]);
    for(const quality of ['medium','high']){
      const paths=assetPlan(id,quality);
      if(id==='amazon-flooded-forest'){assert.deepEqual(paths,[]);continue;}
      assert.deepEqual(paths.slice(0,2),decoder);
      assert.equal(paths[2],'map-assets/'+id+'/manifest.json');
      assert.equal(paths.length,new Set(paths).size);
      assert.ok(paths.every(path=>FILES[path][0]>0));
    }
  }
});
test('network limit adapts to data saver, weak CPU, weak and fast connections',()=>{
  assert.equal(networkLimit({saveData:true},12),2);
  assert.equal(networkLimit({downlink:10,rtt:20},2),2);
  assert.equal(networkLimit({effectiveType:'3g'},8),3);
  assert.equal(networkLimit(undefined,4),4);
  assert.equal(networkLimit({downlink:6,rtt:130},8),6);
  assert.equal(networkLimit({downlink:10,rtt:20},8),8);
});
test('selection changes preserve shared downloads, discard stale ones and prioritize demand',async()=>{
  const starts=[],finish=new Map();
  const queue=createQueue({limit:()=>1,load:path=>new Promise(resolve=>{
    starts.push(path);
    finish.set(path,()=>resolve({bytes:new ArrayBuffer(2)}));
  })});
  const preview=new AbortController();
  const first=queue.get('shared',preview.signal,0);
  const stale=queue.get('stale',preview.signal,0);
  const shared=queue.get('shared',undefined,1);
  const queued=queue.get('next',undefined,1);
  const demand=queue.get('now');
  preview.abort();
  await Promise.all([assert.rejects(first,{name:'AbortError'}),assert.rejects(stale,{name:'AbortError'})]);
  finish.get('shared')();
  const result=await shared;
  assert.equal(await queue.get('shared'),result);
  assert.deepEqual(starts,['shared','now']);
  finish.get('now')();await demand;
  finish.get('next')();await queued;
  assert.deepEqual(starts,['shared','now','next']);
  assert.equal(queue.active,0);
});
test('bounded memory evicts the oldest encoded data and recovers after a failed request',async()=>{
  let attempts=0;
  const queue=createQueue({limit:()=>2,budget:4,load:async()=>{
    if(++attempts===1)throw Error('test failure');
    return {bytes:new ArrayBuffer(3)};
  }});
  await assert.rejects(queue.get('a'),/test failure/);
  await queue.get('a');await queue.get('b');
  assert.equal(queue.inspect('a').ready,false);
  assert.equal(queue.inspect('b').ready,true);
  assert.equal(attempts,3);
});
