import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaveSlots} from '../save-slots.js';
import {createPlayerStorage} from '../player-storage.js';
import {estateFrom,layoutFrom,tanks} from '../aquarium-layout.js';
import {residents,stocked} from '../aquarium-stock.js';
import {habitat,swimmer} from '../aquarium-swim.js';
import {poseFish} from '../rendering/aquarium-fish.js';
import {sandGrid} from '../aquarium-plots.js';
import {readFileSync} from 'node:fs';

function session(name='罗非鱼'){
  const disk=new Map();
  const storage={
    getItem:key=>disk.get(key)??null,
    setItem(key,value){if(this.fail)throw Error('full');disk.set(key,value);},
    removeItem:key=>disk.delete(key)
  };
  const slots=createSaveSlots({storage}),store=createPlayerStorage({storage:slots.storage});
  const estate=estateFrom(),tank=estate.plots[0].objects[0];
  const {item}=store.run('giveFish',[name]);
  tank.resident={id:item.id,name};
  return {storage,slots,store,estate,tank,item,room:slots.aquarium};
}

test('resident is an exclusive physical item across reload, ordinary play and slot changes',()=>{
  const {storage,slots,store,estate,item,room}=session();
  assert.deepEqual(room.stock(),[{...item,box:0}]);
  const before=slots.snapshot().revision;
  assert.ok(room.save(estate).ok);
  assert.equal(slots.snapshot().revision,before+1);
  assert.deepEqual(store.model.boxes[0].items,[]);
  assert.equal(store.run('sell',[item.id,0]).ok,false);
  assert.notEqual(store.run('addFish',[item.name]).item.id,item.id);
  const loaded=createSaveSlots({storage}),bag=createPlayerStorage({storage:loaded.storage});
  const restored=estateFrom(loaded.aquarium.read());
  assert.deepEqual(stocked(restored),[{name:item.name,id:item.id}]);
  assert.notEqual(bag.run('giveFish',[item.name]).item.id,item.id);
  assert.deepEqual(bag.model.aquariumFish,[{...item,box:0}]);
  assert.ok(loaded.create().ok);
  const second=createSaveSlots({storage});
  assert.deepEqual(second.aquarium.stock(),[]);
  assert.equal(second.aquarium.save(restored).ok,false);
  assert.ok(second.select('1').ok);
  restored.plots[0].objects=[];
  const back=createSaveSlots({storage});
  assert.ok(back.aquarium.save(restored).ok);
  const saved=back.snapshot().slots[0].data.inventory.storage;
  assert.equal(saved.aquariumFish,undefined);
  assert.equal(saved.boxes[0].items.length,2);
  assert.equal(saved.boxes[0].items.find(i=>i.id===item.id).x,2);
});

test('duplicate, substituted species, bag items and failed or dirty saves cannot move stock',()=>{
  const {storage,slots,store,estate,tank,room}=session();
  const before=slots.snapshot(),copy=structuredClone(tank);
  estate.plots[0].objects.push({...copy,id:10});
  assert.equal(room.save(estate).ok,false);
  estate.plots[0].objects.pop();
  tank.resident.name='豹纹翼甲鲶';
  assert.equal(room.save(estate).ok,false);
  tank.resident=copy.resident;
  storage.fail=true;
  assert.equal(room.save(estate).ok,false);
  assert.deepEqual(slots.snapshot(),before);
  assert.equal(store.model.boxes[0].items.length,1);
  const caught=store.run('addFish',['罗非鱼'],{retainOnFailure:true});
  assert.equal(caught.saved,false);
  storage.fail=false;
  assert.equal(room.save(estate).ok,false);
  assert.ok(store.flush());
  const original=tank.resident;
  tank.resident={id:caught.item.id,name:caught.item.name};
  assert.equal(room.save(estate).ok,false);
  tank.resident=original;
  assert.ok(room.save(estate).ok);
  const saved=slots.snapshot();
  storage.fail=true;
  delete tank.resident;
  assert.equal(room.save(estate).ok,false);
  assert.deepEqual(slots.snapshot(),saved);
  assert.deepEqual(store.model.boxes[0].items,[]);
});

test('full warehouse blocks removal or tank deletion until a contiguous space is available',()=>{
  const {slots,store,estate,tank,room,item}=session('豹纹翼甲鲶');
  assert.ok(room.save(estate).ok);
  const ids=Array.from({length:50},()=>store.run('giveFish',['罗非鱼']).item.id);
  const full=slots.snapshot();
  delete tank.resident;
  assert.equal(room.save(estate).ok,false);
  estate.plots[0].objects=[];
  assert.equal(room.save(estate).ok,false);
  assert.deepEqual(slots.snapshot(),full);
  assert.ok(store.run('sell',[ids[0],0]).ok);
  assert.equal(room.save(estate).ok,false);
  assert.ok(store.run('sell',[ids[5],0]).ok);
  assert.ok(room.save(estate).ok);
  assert.deepEqual(store.model.boxes[0].items.at(-1),item);
});

test('minimum fill tracks each compatible fish, tank and bed without losing a resident',()=>{
  for(const type in tanks)for(const name in residents){
    const tank={type,items:[],resident:{id:'1',name}};
    const full=habitat(tank);
    if(full.error)continue;
    const {minFill}=full;
    assert.ok(Number.isInteger(minFill)&&minFill>0&&minFill<=100);
    assert.ok(habitat({...tank,fill:minFill-1}).error);
    const pool=habitat({...tank,fill:minFill});
    assert.equal(pool.error,undefined,name+' '+type);
    const sim=swimmer(pool,1337);
    for(let i=0;i<500;i++){
      const q=sim.step(.04);
      assert.ok(pool.inside(q.x,q.z)&&q.y<=pool.ceiling+1e-6&&q.y>=pool.belly+.075-1e-6,name+' '+type);
    }
  }
  const tank={...layoutFrom().objects[0],items:[],resident:{name:'罗非鱼',id:'1'}};
  const {rows,cols}=sandGrid(tank);
  const raised={...tank,sculpt:Array(rows*cols).fill(20)};
  assert.ok(habitat(raised).minFill>habitat(tank).minFill);
});

test('open-water residents explore across and down both deep displays with gradual turns',()=>{
  for(const type of ['ocean','abyss'])for(const name of ['罗非鱼','黑莓鲈','蓝鳃太阳鱼','地图鱼','草鱼','大口黑鲈']){
    const p=habitat({type,items:[],resident:{name,id:'1'}});
    const sim=swimmer(p,1337),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    let yaw=sim.pose.yaw;
    for(let i=0;i<7500;i++){
      const q=sim.step(.04);
      assert.ok(Math.abs(q.yaw-yaw)<.23,name+' '+type+' sudden turn');
      yaw=q.yaw;
      [q.x,q.z,q.y].forEach((v,i)=>{min[i]=Math.min(min[i],v);max[i]=Math.max(max[i],v);});
    }
    const room=[2*p.halfW,2*p.halfD,p.ceiling-p.belly-.075];
    room.forEach((size,i)=>assert.ok(max[i]-min[i]>.65*size,name+' '+type+' axis '+i));
  }
});

test('tilapia coasts into a living pause and bends through the next turn',()=>{
  const tank=layoutFrom().objects[0];
  tank.resident={id:'7',name:'罗非鱼'};
  const pool=habitat(tank),s=swimmer(pool,1337);
  const rest=[];
  let prev={...s.pose},curve=0;
  for(let i=0;i<1300;i++){
    const q=s.step(.01);
    if(i>100&&q.state==='rest'&&i<750)rest.push({...q});
    if(q.state==='turn')curve=Math.max(curve,Math.abs(q.curve));
    assert.ok(Math.abs(q.yaw-prev.yaw)<.09&&Math.abs(q.pitch-prev.pitch)<.035);
    assert.ok(Math.abs(q.y-prev.y)<.008&&Math.abs(q.amplitude-prev.amplitude)<.03);
    assert.ok(q.tail>prev.tail&&q.stroke>prev.stroke);
    prev={...q};
  }
  assert.ok(rest.length>70&&curve>.55);
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  assert.ok(distance(rest[0],rest[40])>.009);
  assert.ok(distance(rest[50],rest.at(-1))<.001);
  const span=k=>Math.max(...rest.map(q=>q[k]))-Math.min(...rest.map(q=>q[k]));
  assert.ok(span('pitch')>.01&&span('bank')>.01&&span('y')>.001);
  assert.ok(span('y')<.016&&span('yaw')<.16);
});

test('pleco rests on the substrate, including an inclined sand bed, never a plant clearance volume',()=>{
  for(const slope of [false,true]){
    const tank=layoutFrom().objects[0];
    tank.resident={id:'9',name:'豹纹翼甲鲶'};
    if(slope){
      tank.items=[];
      const {cols,rows}=sandGrid(tank);
      tank.sculpt=Array.from({length:cols*rows},(_,i)=>6+.36*(i%cols)+.34*Math.floor(i/cols));
    }else tank.items=tank.items.filter(i=>i.type==='meadow');
    const pool=habitat(tank),s=swimmer(pool,1337);
    let rests=0;
    for(let i=0;i<1200;i++){
      const q=s.step(.04);
      if(q.state!=='rest')continue;
      rests++;
      const lip=pool.L*.464,depth=pool.L*.072;
      const ahead=lip*Math.cos(q.pitch)+depth*Math.sin(q.pitch);
      const atMouth=pool.sand(q.x-ahead*Math.cos(q.yaw),q.z+ahead*Math.sin(q.yaw));
      const gap=q.y+lip*Math.sin(q.pitch)-depth*Math.cos(q.pitch)-atMouth;
      assert.ok(Math.abs(gap)<.002,'lip gap '+gap);
      assert.equal(pool.floor(q.x,q.z).obstacle,null);
    }
    assert.ok(rests>75);
  }
});

test('pleco aligns its mouth over a measured rock or wood crest and rests there',()=>{
  for(const type of ['rock','wood']){
    const tank=layoutFrom().objects[0];
    tank.type='cube';tank.resident={id:'1',name:'豹纹翼甲鲶'};
    tank.items=[{type,id:1,x:0,z:0,yaw:0,scale:.75}];
    const tip={x:.04,y:.405,z:-.025};
    const pool=habitat(tank,new Map([[1,tip]])),fish=swimmer(pool,1337);
    let frames=0;
    for(let i=0;i<2000;i++){
      const q=fish.step(.04);
      if(q.state!=='rest'||Math.abs(q.y-pool.belly-tip.y)>.001)continue;
      const mouthX=q.x-.464*pool.L*Math.cos(q.yaw),mouthZ=q.z+.464*pool.L*Math.sin(q.yaw);
      if(Math.hypot(mouthX-tip.x,mouthZ-tip.z)<.01)frames++;
    }
    assert.ok(frames>50,type);
  }
});

test('freshwater fish keep the same physical IDs when moved into a tank and back',()=>{
  for(const name of Object.keys(residents)){
    const {room,storage,estate,tank,item}=session(name);
    assert.ok(room.save(estate).ok);
    const reload=createSaveSlots({storage});
    assert.deepEqual(stocked(reload.aquarium.read()),[{name,id:item.id}]);
    delete tank.resident;
    assert.ok(reload.aquarium.save(estate).ok);
    assert.deepEqual(reload.snapshot().slots[0].data.inventory.storage.boxes[0].items,[item]);
  }
});

test('carp reaches sand at 30–45 degrees, but skips grazing under low water',()=>{
  const tank={...layoutFrom().objects[0],items:[],resident:{id:'1',name:'普通鲤鱼'}};
  const pool=habitat(tank),sim=swimmer(pool,1337);
  let feeding=0;
  for(let i=0;i<450;i++){
    const q=sim.step(.04);
    if(q.feed<.999)continue;
    feeding++;
    const pitch=-q.pitch;
    assert.ok(pitch>Math.PI/6&&pitch<Math.PI/4);
    const lip=q.y-pool.L*(.512*Math.sin(pitch)+(.032+.073*q.jaw)*Math.cos(pitch));
    assert.ok(Math.abs(lip-pool.sand(q.x,q.z))<.003);
    assert.ok(q.y+pool.L*.45<pool.water);
  }
  assert.ok(feeding>25);
  const shallow=swimmer(habitat({...tank,fill:50}),1337);
  for(let i=0;i<900;i++)assert.equal(shallow.step(.04).feed,0);
});

test('Nile tilapia arcs then sprints straight, crappie hovers with a raised head near cover',()=>{
  const run=name=>{
    const tank={...layoutFrom().objects[0],resident:{id:'1',name}};
    const pool=habitat(tank),sim=swimmer(pool,1337);
    return {pool,frames:Array.from({length:950},()=>({...sim.step(.04)}))};
  };
  const nile=run('尼罗罗非鱼').frames;
  const arc=nile.some((p,i)=>p.state==='glide'&&nile[i+40]?.state==='glide'&&Math.abs(p.yaw-nile[i+40].yaw)>.3);
  assert.ok(arc);
  const burst=nile.findIndex(q=>q.state==='sprint');
  assert.ok(burst>0);
  const start=nile[burst],end=nile[burst+12],mid=nile[burst+6];
  assert.equal(end.state,'sprint');
  assert.ok(Math.hypot(end.x-start.x,end.z-start.z)>.16);
  assert.ok(Math.abs((mid.x-start.x)*(end.z-start.z)-(mid.z-start.z)*(end.x-start.x))<1e-6);
  const {pool,frames}=run('黑莓鲈');
  const hover=frames.filter(p=>p.state==='rest'&&p.settle>.9);
  assert.ok(hover.length>95&&hover.length<270&&hover.some(q=>q.pitch>.1&&q.amplitude<.02));
  assert.ok(hover.some(q=>!pool.floor(q.x,q.z).obstacle&&pool.floor(q.x,q.z,.46*pool.L).obstacle));
  assert.ok(frames.some(q=>q.state==='sprint'&&q.drive>.6));
});

test('river fish use distinct depth bands, coordinated strikes and directed hovering',()=>{
  function sample(name){
    const tank=layoutFrom().objects[0];
    tank.resident={name,id:'1'};
    const pool=habitat(tank),sim=swimmer(pool,1337);
    const frames=Array.from({length:900},()=>({...sim.step(.04)}));
    return {pool,frames,rest:frames.filter(q=>q.state==='rest')};
  }
  const perch=sample('欧洲河鲈').frames;
  const strike=perch.findIndex(q=>q.state==='sprint');
  assert.ok(strike>10);
  const aim=perch.slice(strike-9,strike);
  assert.ok(aim.every(q=>q.state==='lock'&&q.x===aim[0].x&&q.z===aim[0].z));
  assert.ok(aim.at(-1).fold<.05);
  const red=sample('红耳太阳鱼'),blue=sample('蓝鳃太阳鱼');
  assert.ok(red.rest.some(q=>q.pitch<-.24));
  assert.ok(blue.rest.some(q=>q.gulp>.95));
  assert.ok(red.pool.start.y<blue.pool.start.y);
  const reverse=blue.frames.filter(q=>q.state==='reverse');
  assert.ok(reverse.some((q,i)=>{
    const p=reverse[i-1];
    return i>0&&(q.x-p.x)*Math.cos(q.yaw)-(q.z-p.z)*Math.sin(q.yaw)>.001;
  }));
  const grass=sample('草鱼');
  assert.ok(grass.pool.start.y>blue.pool.start.y);
  assert.ok(grass.frames.some(q=>q.state==='glide'&&Math.abs(q.x-grass.pool.start.x)>grass.pool.L*1.5));
  const white=sample('白鮰'),yellow=sample('黄鲶');
  for(const {pool,frames} of [white,yellow]){
    const gaps=frames.map(q=>q.y-pool.sand(q.x,q.z)-pool.belly);
    assert.ok(Math.min(...gaps)<.002);
    assert.ok(Math.max(...gaps)<(pool.motion==='whitecat'?.14:.012));
  }
  const patrol=sample('玛雅慈鲷').rest;
  assert.ok(patrol.some((q,i)=>i>0&&q.x===patrol[i-1].x&&Math.abs(q.yaw-patrol[i-1].yaw)>.045));
});

function observations(name,steps,items=[]){
  const tank={...layoutFrom().objects[0],resident:{name,id:'8'},items};
  const pool=habitat(tank),sim=swimmer(pool,1337);
  return {pool,frames:Array.from({length:steps},()=>({...sim.step(.04)}))};
}

test('eel and bowfin reverse wave direction, with distinct spine and dorsal propulsion',()=>{
  for(const name of ['美洲鳗鲡','弓鳍鱼']){
    const spec=residents[name],{frames}=observations(name,1500);
    assert.ok(frames.some((q,i)=>q.state==='reverse'&&q.wave<frames[i-1].wave));
    const glide=frames.find((q,i)=>i>20&&q.state==='glide'&&q.drive>.13&&Math.abs(q.curve)<.05);
    assert.ok(glide);
    const bytes=readFileSync(new URL('../aquarium-models/'+spec.image+'.glb',import.meta.url));
    const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    const bones=gltf.skins[0].joints.map(i=>({
      isBone:true,name:gltf.nodes[i].name,rotation:{},position:{x:0},scale:{}
    }));
    const actor=poseFish({traverse:fn=>bones.forEach(fn)},spec);
    actor.animate(glide);
    if(spec.motion==='eel'){
      const waves=bones.filter(b=>b.name.startsWith('Wave')).sort((a,b)=>+a.name.slice(4)-b.name.slice(4));
      const bends=waves.map(b=>b.rotation.z);
      assert.ok(bends.filter((v,i)=>i&&v*bends[i-1]<0).length>=3);
      assert.ok(Math.max(...bends.slice(-6).map(Math.abs))>Math.max(...bends.slice(0,5).map(Math.abs)));
    }else{
      const fan=bones.filter(b=>b.name.startsWith('Ribbon')).map(b=>b.rotation.x);
      assert.ok(Math.min(...fan)<-.3&&Math.max(...fan)>.3);
      assert.ok(Math.abs(bones.find(b=>b.name==='Back').rotation.z)<.025);
    }
  }
});

test('air breathers touch the surface and return, and avoid shallow-water lunges',()=>{
  for(const name of ['行走鲶','弓鳍鱼']){
    const {pool,frames}=observations(name,2000);
    const peak=frames.findIndex(q=>q.state==='surface'&&q.gulp>.95);
    assert.ok(peak>0);
    const q=frames[peak];
    assert.ok(Math.abs(pool.water-q.y-.504*pool.L*Math.sin(q.pitch))<.013);
    assert.ok(frames.slice(peak).some(q=>q.pitch<-.9));
    assert.ok(frames.slice(peak).some(q=>q.state==='glide'&&q.y<pool.water*.59));
    const tank={...layoutFrom().objects[0],items:[],fill:44,resident:{name,id:'4'}};
    const sim=swimmer(habitat(tank));
    for(let i=0;i<990;i++)assert.notEqual(sim.step(.04).state,'surface');
  }
});

test('sucker pulses at the sand, bass stalks before opening its mouth, catfish travels far',()=>{
  const {frames,pool}=observations('湖吸口鱼',80);
  const pulses=frames.filter(q=>q.feed>.99&&q.gulp>.95);
  assert.ok(pulses.length>=2);
  for(const q of pulses){
    const disc=q.y-pool.L*(.465*Math.sin(-q.pitch)+.065*Math.cos(q.pitch));
    assert.ok(Math.abs(disc-pool.sand(q.x,q.z))<.002);
  }
  const bass=observations('大口黑鲈',1000).frames;
  const p=bass.findIndex(q=>q.state==='sprint');
  assert.ok(p>24&&bass[p-24].state==='stalk');
  assert.ok(bass.slice(p,p+15).some(q=>q.gulp>.7));
  const cat=observations('斑点叉尾鮰',700);
  assert.ok(cat.frames.some(q=>Math.abs(q.x-cat.pool.start.x)>2*cat.pool.L));
});

test('all residents steer through water and keep their fin, gill and spine animation continuous',()=>{
  for(const [name,spec] of Object.entries(residents)){
    const bytes=readFileSync(new URL('../aquarium-models/'+spec.image+'.glb',import.meta.url));
    const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    const bones={};
    for(const i of gltf.skins[0].joints){
      const key=gltf.nodes[i].name;
      bones[key]={name:key,isBone:true,rotation:{x:0,y:0,z:0},position:{x:0},scale:{z:1}};
    }
    const actor=poseFish({traverse:fn=>Object.values(bones).forEach(fn)},spec);
    const tank={...layoutFrom().objects[0],resident:{name,id:'7'}};
    const pool=habitat(tank),sim=swimmer(pool,1337);
    let prev={...sim.pose},steering=0,carving=0,flutter=0,flex=0,open=0;
    for(let i=0;i<3000;i++){
      const q=sim.step(.04);
      actor.animate(q);
      if(q.state==='turn'&&prev.state==='turn'&&Math.abs(q.yaw-prev.yaw)>.033){
        steering++;
        if(Math.hypot(q.x-prev.x,q.z-prev.z)>.001*pool.L)carving++;
      }
      assert.ok(pool.inside(q.x,q.z)&&Math.abs(q.yaw-prev.yaw)<.24,name+' turns');
      assert.ok(Math.abs(q.pitch-prev.pitch)<.24,name+' pitch');
      assert.ok(Math.abs(bones.GillL.rotation.z+bones.GillR.rotation.z)<1e-7);
      open=Math.max(open,Math.abs(bones.GillL.rotation.z));
      flutter=Math.max(flutter,Math.abs(bones.PectoralLTip.rotation.x));
      flex=Math.max(flex,Math.abs((bones.Wave17??bones.FanTip).rotation.z));
      prev={...q};
    }
    assert.ok(steering>0&&carving>steering*.5,name+' moves through the turn');
    assert.ok(open>.005&&flutter>.001&&flex>.01,name+' articulates');
  }
});

test('residents spend time swimming, including bottom dwellers between plants',()=>{
  // Measure actual travel, excluding in-place fin strokes, breathing and yaw.
  // Each floor is the mean over a planted and an open tank, not a timer quota.
  const floors={
    tilapia:80,nile:80,carp:60,crappie:65,perch:75,redear:70,grass:85,
    bluegill:75,whitecat:68,maya:76,bullhead:70,channel:77,oscar:70,
    eel:78,walking:75,sucker:58,shiner:89,bass:57,bowfin:70,jewel:85,
    pleco:43,redfin:45,dempsey:70,peacock:86,chain:47,florida:59,longnose:57
  };
  const dt=.04,frames=4500;
  for(const [name,spec] of Object.entries(residents)){
    const motion=spec.motion??(spec.bottom?'pleco':'tilapia');
    let active=0;
    const tanks=[layoutFrom().objects[0],{type:'vista',items:[]}],seeds=[1337,2674,4011];
    for(const tank of tanks)for(const seed of seeds){
      const pool=habitat({...tank,resident:{name,id:'1'}});
      const sim=swimmer(pool,seed);
      let {x,z}=sim.pose,still=0;
      for(let i=0;i<frames;i++){
        const q=sim.step(dt);
        if(Math.hypot(q.x-x,q.z-z)>.06*pool.L*dt){
          active++;
          still=0;
        }else still++;
        assert.ok(still*dt<12,name+' stuck in '+tank.type);
        assert.ok(q.y>=pool.floor(q.x,q.z).y+pool.belly-1e-6,name+' clears plants');
        x=q.x;z=q.z;
      }
    }
    assert.ok(100*active/(tanks.length*seeds.length*frames)>=floors[motion],name+' swimming time');
  }
});

test('pickerels hold still, counter-bend the peduncle and release into a straight strike',()=>{
  for(const name of ['红鳍狗鱼','链纹狗鱼']){
    const {frames,pool}=observations(name,1800);
    const hold=frames.filter(q=>q.state==='rest'&&q.settle>.97);
    assert.ok(hold.length>250&&hold.length<630&&hold.some(q=>q.amplitude<.003));
    const i=frames.findIndex(q=>q.state==='sprint');
    assert.ok(i>3&&frames[i-2].state==='coil');
    const loaded=frames.slice(i-4,i+2).sort((a,b)=>Math.abs(b.coil)-Math.abs(a.coil))[0];
    assert.ok(Math.abs(loaded.coil)>.93);
    const bones={};
    for(const name of ['Back','Peduncle','Caudal','Dorsal','Jaw','PectoralL','PectoralR','VentralL','VentralR']){
      bones[name]={isBone:true,name,rotation:{x:0,z:0},position:{x:0},scale:{}};
    }
    poseFish({traverse:fn=>Object.values(bones).forEach(fn)},residents[name]).animate(loaded);
    assert.ok(bones.Back.rotation.z*bones.Peduncle.rotation.z<-.5);
    assert.ok(bones.Caudal.rotation.z*bones.Peduncle.rotation.z<-.5);
    const a=frames[i-1],b=frames[i+3];
    assert.equal(Math.abs(b.coil),0);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.5*pool.L);
  }
});

test('Dempsey surveys its territory below the faster cruising peacock, longnose strikes laterally',()=>{
  const jack=observations('杰克登普西慈鲷',1900).frames;
  const peacock=observations('孔雀鲈',1900).frames;
  const needle=observations('长吻雀鳝',1900).frames;
  const mean=frames=>frames.reduce((sum,q)=>sum+q.y,0)/frames.length;
  assert.ok(mean(jack)+.14<mean(peacock)&&mean(peacock)<mean(needle));
  assert.ok(jack.some(q=>q.state==='rest'&&q.bank>.11));
  const i=needle.findIndex(q=>q.state==='snap');
  assert.ok(i>0&&needle[i-1].state==='glide');
  assert.ok(needle.slice(i,i+7).some(q=>Math.abs(q.yaw-needle[i].yaw)>.64&&q.gulp>.75));
});

test('peacock strike and Florida air gulp reach the surface only with tail clearance',()=>{
  for(const name of ['孔雀鲈','佛罗里达雀鳝']){
    const {pool,frames}=observations(name,2200);
    const touching=frames.filter(q=>q.contact);
    assert.ok(touching.length>0);
    for(const q of touching){
      assert.ok(q.y+.5*pool.L*Math.sin(q.pitch)>=pool.water);
      assert.ok(q.y-pool.L*(.5*Math.sin(q.pitch)+.13)>.075);
      assert.ok(q.ripple&&q.ripple.age>=0);
    }
    const low=swimmer(habitat({type:'wide',items:[],resident:{name},fill:pool.minFill}),1337);
    for(let i=0;i<1800;i++)assert.ok(!low.step(.04).ripple);
  }
});

for(const [name,spec] of Object.entries(residents)){
  test(name+' ships a metre-scale Blender rig with textured skin, eyes and translucent fins',()=>{
    const bytes=readFileSync(new URL('../aquarium-models/'+spec.image+'.glb',import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    assert.match(gltf.asset.generator,/Blender/);
    assert.ok(gltf.images.length>=5&&gltf.images.every(i=>i.bufferView!=null));
    assert.equal(gltf.meshes.length,4);
    const surface=part=>gltf.materials.find(m=>m.name===spec.image+' '+part);
    const skin=surface('Skin'),eye=surface('Eye').pbrMetallicRoughness;
    assert.ok(skin.normalTexture&&skin.pbrMetallicRoughness.metallicRoughnessTexture);
    assert.ok(eye.baseColorTexture&&eye.roughnessFactor<.25);
    assert.notEqual(eye.baseColorTexture.index,skin.pbrMetallicRoughness.baseColorTexture.index);
    const cornea=gltf.meshes.find(m=>m.name===spec.image+' Eye');
    const iris=gltf.accessors[cornea.primitives[0].attributes.POSITION];
    const diameter=(iris.max[0]-iris.min[0])/spec.length;
    const eyeWidth={tilapia:74/1477,'leopard-pleco':40/1445,'common-carp':.026,'nile-tilapia':.042,blackberry:.05,
      'european-perch':.042,redear:.048,'grass-carp':.022,bluegill:.058,'white-catfish':.024,'mayan-cichlid':.052,'yellow-bullhead':.03,
      'channel-catfish':.028,oscar:.056,'american-eel':.017,'walking-catfish':.022,'lake-sucker':.03,
      shiner:.044,'largemouth-bass':.036,bowfin:.024,'african-jewel-cichlid':.054,
      'redfin-pickerel':.032,'jack-dempsey':.05,'peacock-bass':.038,'chain-pickerel':.026,
      'florida-gar':.024,'longnose-gar':.018};
    assert.ok(Math.abs(diameter-eyeWidth[spec.image])<.0001);
    assert.equal(surface('Fins').alphaMode,'BLEND');
    assert.ok(surface('Fins').pbrMetallicRoughness.baseColorTexture);
    const joints=gltf.skins[0].joints.map(i=>gltf.nodes[i].name);
    if(['eel','walking'].includes(spec.motion))for(let i=1;i<=17;i++)assert.ok(joints.includes('Wave'+i));
    if(spec.motion==='bowfin')for(let i=0;i<13;i++)assert.ok(joints.includes('Ribbon'+i));
    if(spec.motion==='oscar')for(let i=0;i<7;i++)assert.ok(joints.includes('Skirt'+i)&&joints.includes('Ribbon'+i));
    if(['whitecat','bullhead','walking','channel'].includes(spec.motion))assert.ok(joints.includes('WhiskerL')&&joints.includes('WhiskerR'));
    if(spec.motion==='crappie')for(const label of ['Sail','Anal']){
      for(let i=0;i<3;i++)assert.ok(joints.includes(label+i));
    }
    for(const bone of ['Head','Jaw','Back','Peduncle','Caudal','Dorsal','PectoralL','PectoralR','VentralL','VentralR']){
      assert.ok(joints.includes(bone));
    }
    const bounds=gltf.meshes.map(mesh=>{
      const {attributes}=mesh.primitives[0];
      assert.ok(attributes.JOINTS_0!=null&&attributes.WEIGHTS_0!=null);
      return gltf.accessors[attributes.POSITION];
    });
    const length=Math.max(...bounds.map(a=>a.max[0]))-Math.min(...bounds.map(a=>a.min[0]));
    assert.ok(Math.abs(length-spec.length)<.006);
  });
  test(name+' stays inside the swept volume and performs species-specific swimming bouts',()=>{
    const tank=layoutFrom().objects[0];
    tank.resident={name,id:'1'};
    assert.ok(habitat({...tank,fill:5}).error);
    assert.equal(!habitat({...tank,type:'nano',items:[]}).error,['crappie','redear','bluegill','maya','oscar','shiner','jewel','redfin','dempsey'].includes(spec.motion));
    const pool=habitat(tank),sim=swimmer(pool,1337),states=new Set();
    let fold=0,maxHeight=0;
    for(let i=0;i<2500;i++){
      const q=sim.step(.04);
      states.add(q.state);fold=Math.max(fold,q.fold);maxHeight=Math.max(maxHeight,q.y);
      assert.ok(pool.inside(q.x,q.z)&&Number.isFinite(q.yaw+q.pitch+q.stroke+q.tail));
      assert.ok(q.y<=pool.ceiling+1e-6);
      assert.ok(q.y>=pool.floor(q.x,q.z).y+pool.belly-1e-6);
    }
    const expected=new Set(['rest','turn','glide']);
    if(spec.motion==='eel')expected.add('reverse');
    else if(spec.motion==='walking')expected.add('surface');
    else if(spec.motion!=='whitecat')expected.add(spec.bottom?'surface':spec.motion==='carp'?'feed':'sprint');
    if(spec.motion==='sucker')expected.add('feed');
    if(spec.motion==='bass')expected.add('stalk');
    if(spec.motion==='bowfin')expected.add('surface').add('reverse');
    if(spec.motion==='perch')expected.add('lock');
    if(['redfin','chain'].includes(spec.motion))expected.add('coil');
    if(spec.motion==='florida')expected.add('breathe');
    if(spec.motion==='longnose')expected.add('snap');
    if(spec.motion==='bluegill')expected.add('reverse').add('spin');
    assert.deepEqual(states,expected);
    if(spec.bottom){
      assert.ok(maxHeight>pool.water-.51*pool.L);
      assert.ok(Math.abs(pool.start.y-.075-pool.belly)<1e-5);
    }else if(!['carp','whitecat','walking','eel'].includes(spec.motion))assert.ok(fold>.7);
    const round=habitat({...tank,type:'round',items:[]}),loop=swimmer(round);
    for(let i=0;i<1200;i++){
      const p=loop.step(.08);
      assert.ok(round.inside(p.x,p.z));
    }
  });
}
