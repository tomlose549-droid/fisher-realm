import test from 'node:test';
import assert from 'node:assert/strict';
import {carriedLures,threadGuides,openWorkbench} from '../workbench.js';
import {LINE_START,GUIDES} from '../workbench-art.js';
import {createMapEntry} from '../map-entry.js';
import {bestLure} from '../item-data.js';

test('prepare one per lure type, ignoring gear, unplaced items and empty stacks',async()=>{
  const bag=[
    {name:'1号亮片',quantity:2,x:0},{name:'2号鱼线',x:1},
    {name:'1号亮片',quantity:100,x:2},{name:'5号假饵',x:3},
    {name:'3号亮片',x:null},{name:'2号亮片',x:4,quantity:0}
  ];
  const before=structuredClone(bag);
  assert.deepEqual(carriedLures(bag).map(i=>i.name),['1号亮片','5号假饵']);
  assert.equal(bestLure(bag).name,'5号假饵');
  assert.deepEqual(bag,before);
  assert.equal(await openWorkbench(carriedLures([bag[1]])),true);
});

test('thread only in order, including sparse pointer movement and resuming midway',()=>{
  assert.equal(threadGuides(GUIDES[1],GUIDES[5],0),0);
  assert.equal(threadGuides(LINE_START,{x:1040,y:310},0),0);
  assert.equal(threadGuides(LINE_START,GUIDES[1],0),2);
  assert.equal(threadGuides(GUIDES[1],GUIDES[5],2),6);
  assert.equal(threadGuides(LINE_START,GUIDES[5],0),6);
});

test('check access and fee before rigging, cancel without scene creation or charge, retry once',async()=>{
  const log=[];
  let unlocked=false,resolve;
  const store={model:{coins:0},run(op,[amount]){log.push([op,amount]);return {ok:true};}};
  const entry=createMapEntry({store,isUnlocked:()=>unlocked,
    beforePrepare(){log.push('bench');return new Promise(done=>resolve=done);},
    prepare(){log.push('prepare');},activate(){log.push('activate');},rollback(){log.push('rollback');}});
  const enter=()=>entry.enter('amazon-confluence');
  await assert.rejects(enter(),/未解锁/);
  unlocked=true;
  await assert.rejects(enter(),/金币不足/);
  assert.deepEqual(log,[]);
  store.model.coins=28;
  const first=enter();
  assert.equal(entry.busy,true);
  await assert.rejects(enter(),/正在加载/);
  resolve(false);
  await assert.rejects(first,e=>e.entryDenied&&e.message.includes('取消'));
  assert.deepEqual(log,['bench']);
  assert.equal(entry.busy,false);
  const second=enter();
  resolve(true);
  await second;
  assert.deepEqual(log,['bench','bench','prepare','activate',['payMapEntry',28]]);
});
