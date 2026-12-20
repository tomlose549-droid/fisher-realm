import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaveSlots} from '../save-slots.js';
import {createPlayerStorage} from '../player-storage.js';
import {PlayerStorage} from '../storage-rules.js';
import {productUnlocked,restoreShopProgress} from '../shop-progression.js';
import {SHOP_ITEMS,ITEMS,quantityOf} from '../item-data.js';
import {withLure} from '../lure-encounters.js';
import {getMapContext,listMaps} from '../map-registry.js';
import {FishingSession,reelEfficiency} from '../fishing-rules.js';
import {createLureCasting} from '../lure-casting.js';
import {ThreeRodSession} from '../multi-rod-rules.js';

const stock=SHOP_ITEMS.filter(i=>i.shop==='soda');
const [six,seven,eight,nine,ten]=stock;
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
function fund(m=new PlayerStorage(),level=7){
  m.coins=100000;m.quests.mainCompleted=4;m.quests.shop=restoreShopProgress();
  m.quests.shop.main={completed:level,rewarded:level,count:0};return m;
}

test('soda shop unlocks on shop main 7 except the ninth lure, with the approved individual prices and sizes',()=>{
  assert.deepEqual(stock.map(p=>[p.name,p.price,p.sellPrice,p.quality,p.w,p.h,p.stackLimit,p.image]),[
    ['6号假饵',9,5,'green',1,1,100,'tackle/lure-6.png'],
    ['7号假饵',10,5,'green',1,1,100,'tackle/lure-7.png'],
    ['8号软饵-雷龙',12,6,'turquoise',1,1,100,'tackle/lure-8.png'],
    ['9号硬饵',13,7,'turquoise',1,1,100,'tackle/lure-9.png'],
    ['10号硬饵-大型鱼吸引',14,7,'turquoise',1,1,100,'tackle/lure-10.png'],
    ['8号鱼线',500,250,'green',1,1,1,'tackle/line-3.png'],
    ['9号鱼线',485,243,'turquoise',1,1,1,'tackle/line-3.png'],
    ['10号鱼线',490,245,'turquoise',1,1,1,'tackle/line-3.png'],
    ['3号渔轮-进阶钓手',3500,1750,'yellow',2,2,1,'tackle/reel-3.png']
  ]);
  assert.equal(ITEMS['鱼竿升级2.0'],undefined);
  for(const level of [6,7]){
    const m=fund(undefined,level);
    for(const p of stock){
      const ok=level===7&&p!==nine,before=m.serialize();
      assert.equal(productUnlocked(m.quests,p),ok);
      assert.equal(m.buy(p.name,1).ok,ok);
      if(!ok)assert.deepEqual(m.serialize(),before);
    }
    assert.equal(m.upgradeRod().ok,level===7);
  }
});

test('quality reductions, both area boundaries, donor cap and zero probabilities on every fishing map',()=>{
  const qualities=['grey','white','light green','green','turquoise'];
  for(const [bait,cuts,area,boost] of [
    [six,[60,55,20,15]], [seven,[80,54,20,15]],
    [eight,[65,68,29,20],n=>n<=2,.68], [nine,[80,72,25,21,10]],
    [ten,[75,69,20,17,5],n=>n>=6,.5]
  ]){
    for(const {id} of listMaps()){
      const base=getMapContext(id).encounters,adjusted=withLure(base,bait.name);
      const cut=row=>cuts[qualities.indexOf(row.quality)]??0;
      const removed=base.ranges.reduce((n,r)=>n+r.percent*cut(r)/100,0);
      const other=base.ranges.reduce((n,r)=>n+(cut(r)?0:r.percent),0);
      const expected=base.ranges.map(r=>r.percent*(cut(r)?1-cut(r)/100:1+removed/other));
      if(area){
        const hit=base.ranges.map(r=>{const item=ITEMS[r.profile.name];return area(item.w*item.h);});
        const sum=expected.reduce((n,v,i)=>n+(hit[i]?v:0),0),add=Math.min(sum*boost,100-sum);
        expected.forEach((p,i)=>{expected[i]+=hit[i]?p*add/sum:-p*add/(100-sum);});
      }
      adjusted.ranges.forEach((r,i)=>{
        close(r.percent,expected[i]);assert.ok(r.percent>=0);
        if(!base.ranges[i].percent)assert.equal(r.percent,0);
      });
      close(adjusted.ranges.reduce((n,r)=>n+r.percent,0),100);
    }
  }
  const base=getMapContext().encounters;
  for(const [bait,match] of [[eight,n=>n<=2],[ten,n=>n>=6]]){
    const source=base.ranges.filter(r=>!Object.hasOwn(bait.modifiers,r.quality));
    const donor=base.ranges.find(r=>{const item=ITEMS[r.profile.name];return !match(item.w*item.h);});
    const target=source.find(r=>{const item=ITEMS[r.profile.name];return match(item.w*item.h);});
    const result=withLure({...base,ranges:[{...target,percent:99},{...donor,percent:1}]},bait.name);
    close(result.ranges[0].percent,100);close(result.ranges[1].percent,0);
  }
});

test('highest-priced lure stack supplies all three casts once with a shifted guarantee',()=>{
  const model=fund();
  for(const [x,bait] of [six,seven,eight,ten].entries()){
    assert.ok(model.buy(bait.name,101).ok);
    const stacks=model.boxes[0].items.filter(i=>i.name===bait.name);
    assert.deepEqual(stacks.map(quantityOf),[100,1]);
    assert.ok(model.transfer(stacks[1].id,0,'bag',x,0).ok);
  }
  const store=createPlayerStorage({storage:{getItem:()=>JSON.stringify(model.serialize()),setItem(){}}});
  const {encounters,fishPool}=getMapContext();
  const casting=createLureCasting({store,encounters});
  const session=new ThreeRodSession({random:()=>1,player:{x:0,z:0},isWater:()=>true,fishPool,encounters,prepareCast:casting.prepare});
  for(const t of [0,1,2])session.cast(t,0);
  assert.equal(session.rods.length,3);
  assert.equal(session.events.filter(e=>e.type==='guaranteed').length,1);
  assert.deepEqual(session.rods.map(r=>r.session.biteAt-r.session.castAt).sort(),[22,58,58]);
  assert.deepEqual(store.model.inventory.items.map(i=>i.name),[six.name,seven.name,eight.name]);
  assert.equal(store.model.bestLure().name,eight.name);
});

test('line, reel and permanent upgrade stack before angle efficiency, with regeneration snapshotted per cast',()=>{
  for(const [name,wear,max,speed,scale] of [['8号鱼线',50,193,5.55,.94],['9号鱼线',30,188,6.05,.95],['10号鱼线',20,213,5.85,.92]]){
    const m=fund();
    for(const [part,slot]of [[name,'line'],['3号渔轮-进阶钓手','reel']]){
      assert.ok(m.buy(part,1).ok);assert.ok(m.equip(m.boxes[0].items[0].id,0,slot).ok);
    }
    const old=new FishingSession(()=>0);old.cast(0,0,{equipment:m.tackleStats()});
    assert.ok(m.upgradeRod().ok);assert.equal(m.equipment.line.lineWear,wear);
    const stats=m.tackleStats(),s=new FishingSession(()=>0);s.cast(0,0,{equipment:stats});
    assert.equal(stats.lineMaximum,max);close(stats.fishSpeedScale,scale);
    for(const a of [0,10,60,100]){s.rodYaw=s.fishYaw+a*Math.PI/180;close(s.speed,speed*reelEfficiency(a));}
    m.clearAll();assert.equal(m.tackleStats().lineMaximum,max-35);
    for(const [session,amount] of [[old,2.5],[s,3]]){
      session.durability=50;session.nextRegenAt=.95;session.restore(.94);close(session.durability,50);
      session.restore(.95);close(session.durability,50+amount);
      session.restore(1.05);close(session.durability,50+2*amount);
      session.restore(100);close(session.durability,session.lineMaximum);
    }
  }
});

test('rod purchase ignores box capacity, survives reload, isolates slots and rolls back on write errors including clear',()=>{
  const data=new Map();let blocked=false;
  const io={getItem:k=>data.get(k)??null,setItem(k,v){if(blocked)throw Error('full');data.set(k,v);},removeItem:k=>data.delete(k)};
  let slots=createSaveSlots({storage:io}),store=createPlayerStorage({storage:slots.storage});
  fund(store.model);assert.ok(store.run('buy',['8号鱼线',100]).ok);
  assert.equal(store.model.boxes[0].items.length,100);
  const before=store.snapshot();blocked=true;
  assert.equal(store.run('upgradeRod').ok,false);assert.deepEqual(store.snapshot(),before);
  blocked=false;assert.ok(store.run('upgradeRod').ok);
  assert.equal(store.model.coins,before.storage.coins-3000);
  assert.deepEqual(store.model.boxes,before.storage.boxes);
  const paid=store.snapshot();assert.equal(store.run('upgradeRod').ok,false);assert.deepEqual(store.snapshot(),paid);
  blocked=true;assert.equal(store.run('clearAll').ok,false);assert.deepEqual(store.snapshot(),paid);blocked=false;
  for(let i=0;i<2;i++){assert.ok(slots.create().ok);slots=createSaveSlots({storage:io});assert.equal(createPlayerStorage({storage:slots.storage}).model.rodUpgraded,false);}
  assert.ok(slots.select('1').ok);slots=createSaveSlots({storage:io});
  store=createPlayerStorage({storage:slots.storage});assert.deepEqual(store.snapshot(),paid);
  assert.ok(store.run('clearAll').ok);assert.equal(store.model.rodUpgraded,false);assert.deepEqual(store.model.boxes,before.storage.boxes);
  assert.equal(store.run('upgradeRod').ok,false);
  assert.ok(store.run('setCoins',[3000]).ok);assert.ok(store.run('upgradeRod').ok);assert.equal(store.model.coins,0);
});
