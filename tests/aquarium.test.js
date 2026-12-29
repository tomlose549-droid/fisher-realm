import {START,FULL,plot,validMask,attach,sandHeight,resizeBed,brushSand,sampleSand,setZone,sandLimit,validBed} from '../aquarium-plots.js';
import {estateFrom,plotError,tanks,STAND,seascapes,exhibits,sizes,decor,decorTiers,decorHeight,modelScale,shape,stackingStones,stonePile,capacity,nextPartition} from '../aquarium-layout.js';
import {wallArt,rectangle,withHeight,changeCell,inPlot} from '../aquarium-plots.js';
import {buildCollectible} from '../rendering/aquarium-collection.js';
import {exhibitLimit,exhibitStart,placeExhibit,showpieces,snapPartition,wallPose,mountedOn,moveWallArt} from '../aquarium-layout.js';
import {hangings,paintings} from '../aquarium-plots.js';
import {buildAquariumModel} from '../rendering/aquarium.js';
import {isAnemone,coralSeat,supportLift,mountItem,moveWithLoad,stoneHeight,anemoneOffset} from '../aquarium-layout.js';
import * as THREE from '../vendor/three.module.js';
import {PlayerStorage} from '../storage-rules.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {aquaticPlants,reefLife,reefSize,finishes,layoutFrom,ROOM,freePlace,openEntrance,overlaps,problem,safePosition,spawn,walk,walkable} from '../aquarium-layout.js';
import {createSaveSlots,SAVE_SLOTS_KEY} from '../save-slots.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('gallery defaults to four by seven metres, three metres high and white walls',()=>{
  const a=plot(layoutFrom().mask);assert.deepEqual([a.width,a.depth,a.tiles.length],[4,7,28]);assert.equal(ROOM.height,3);assert.equal(layoutFrom().wall,'white');
  const bad=layoutFrom({wall:'prototype',light:'x',displays:[{tank:'constructor',plants:'ruby'},null]});
  assert.equal(bad.objects.length,3);assert.equal(bad.objects[0].type,'wide');
  assert.ok(bad.objects[0].items.some(o=>o.type==='ruby'));assert.equal(bad.wall,'white');
});
test('migrate legacy layouts without restoring deleted tanks, or resurrecting empty designs',()=>{
  const old={wall:'wood',light:'blue',displays:[{tank:'empty'},{tank:'wide',plants:'none',bed:'gravel'},{tank:'round',plants:'ruby'}]};
  const migrated=layoutFrom(old);
  assert.deepEqual(migrated.objects.map(o=>o.type),['wide','round']);
  assert.equal(migrated.objects[0].bed,'gravel');
  assert.ok(migrated.objects[0].items.every(o=>['rock','moss'].includes(o.type)));
  assert.deepEqual(layoutFrom(migrated),migrated);
  assert.deepEqual(layoutFrom({...migrated,objects:[]}).objects,[]);
  assert.deepEqual(layoutFrom(layoutFrom()),layoutFrom());
});
test('walking is relative to view, 1.4 metres per second even on diagonals, with wall sliding',()=>{
  const layout=layoutFrom();
  for(const [forward,right] of [[1,0],[0,-1],[1,1]]){
    const p=spawn();walk(p,forward,right,1,layout);close(Math.hypot(p.x,p.z-spawn().z),1.4);
  }
  const p=spawn();p.yaw=Math.PI/2;walk(p,1,0,1,layout);close(p.x,-1.4);
  p.yaw=0;walk(p,-1,0,10,layout);assert.ok(p.z<=4.76&&p.z>4.69);
  walk(p,-1,1,1,layout);assert.ok(p.x>-.5);assert.ok(walkable(p.x,p.z,layout));
});
const obj=(type,x=0,z=0,yaw=0,id=1)=>({type,x,z,yaw,id});
test('25 distinct gallery additions stay inside their declared footprints and height limits',()=>{
  const collection={...seascapes,...exhibits,...wallArt};
  assert.equal(Object.keys(collection).length,25);
  assert.equal(new Set(Object.values(collection).map(o=>o.name)).size,25);
  for(const type of Object.keys(collection)){
    const g=new THREE.Group(),s=sizes[type],wall=wallArt[type];
    assert.ok(buildCollectible(g,type,s,wall),type);
    const b=new THREE.Box3().setFromObject(g);
    assert.ok(b.max.y>b.min.y&&b.max.x>b.min.x&&b.max.z>b.min.z,type);
    if(wall)assert.ok(Math.max(-b.min.y,b.max.y)<=wall.height/2+.0001,type);
    else{
      close(b.min.y,0);
      assert.ok(b.max.y<(seascapes[type] ? .83 : 1.7),type);
    }
    const p=new THREE.Vector3();
    for(const m of g.children){
      const pos=m.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(m.matrix);
        assert.ok(Math.abs(p.x)<=s.width/2+.0001&&Math.abs(p.z)<=s.depth/2+.0001,type);
        if(s.circle)assert.ok(Math.hypot(p.x,p.z)<=s.width/2+.0001,type);
      }
    }
  }
});
test('each new miniature fits both small tanks, respecting their different edges',()=>{
  for(const kind of ['nano','pearl'])for(const type of Object.keys(seascapes)){
    const tank={...obj(kind),items:[],fill:0,bed:'sand'};
    const o=freePlace([],tank,{...obj(type),scale:.4});
    assert.ok(o,type);
    assert.ok(problem({...o,x:sizes[kind].width/2},[],tank));
    tank.items.push(o);
    assert.deepEqual(layoutFrom({version:2,objects:[tank]}).objects,[tank]);
  }
});
test('compressed plots grow past the old grid, keep the entrance and preserve holes',()=>{
  const big=rectangle(1000000,500000,20);
  assert.equal(plot(big).runs.length,1);assert.equal(plot(big).area,500000000000);
  assert.ok(validMask(big));assert.ok(!validMask(withHeight(big,2.9)));
  assert.equal(withHeight(withHeight(START,12),3),START);
  let m=rectangle(36,34,12);
  m=changeCell(m,16,-20,false);
  assert.equal(plot(m).area,1223);assert.equal(plot(m).edges.length,8);
  assert.ok(!inPlot(16.5,-19.5,m));assert.ok(!walkable(15.9,-19.5,{mask:m,objects:[]}));
  assert.ok(problem(obj('bench',15.5,-19.5),[],null,m));
  assert.ok(!validMask(changeCell(m,0,4,false)));
  assert.ok(!validMask(changeCell(m,20,0,true)));
  assert.ok(validMask(changeCell(m,18,0,true)));
  const far={x:16,z:-27};
  assert.equal(safePosition(far,{mask:m,objects:[]}),far);
  const p={x:16.5,z:-18,yaw:0};walk(p,1,0,5,{mask:m,objects:[]});
  assert.ok(p.z>-19&&p.z<-18.6);
});
test('large displays and high wall mounts require enough floor area and headroom',()=>{
  for(const [type,H] of [['ocean',10],['abyss',7]]){
    const tank={...obj(type,0,-12),bed:'sand',items:[],fill:72};
    assert.equal(tanks[type].height,H);
    assert.match(problem(tank,[],null,rectangle(30,28,H+.7)),/层高/);
    assert.equal(problem(tank,[],null,rectangle(30,28,H+.8)),'');
    assert.ok(problem({...tank,z:0},[],null,withHeight(START,12)));
    const mask=rectangle(30,28,12),clock={...obj('clock',0,0,0,2),...attach({type:'clock'},0,-23,mask),y:10.9};
    const gallery=layoutFrom({version:2,mask,objects:[tank,clock]});
    assert.equal(gallery.objects.length,2);assert.deepEqual(layoutFrom(gallery),gallery);
    assert.ok(plotError(gallery,withHeight(mask,8)));
  }
});
test('ordinary decorations have six tiers and anemones have two, non-tank objects stay unchanged',()=>{
  assert.equal(Object.keys(decor).length,45);
  assert.deepEqual(Object.keys(decorTiers),['micro','small','medium','large','giant','titan']);
  for(const type of Object.keys(decor)){
    let previous=0;
    const original={...obj(type),scale:.72};
    if(!isAnemone(original))close(modelScale(original),.72);
    for(const [tier,{span}] of Object.entries(decorTiers)){
      const item={...original,tier,scale:1};
      if(isAnemone(item)&&!['small','micro'].includes(tier)){
        assert.match(problem(item,[],obj('wide')),/海葵/);
        close(shape(item).width,.19);
        continue;
      }
      close(Math.max(shape(item).width,decorHeight[type]*modelScale(item)),span);
      assert.ok(modelScale({...item,scale:.4})>previous);
      previous=modelScale(item);
      close(modelScale({...item,scale:2}),previous);
      close(modelScale({...item,scale:.01}),.4*previous);
    }
  }
  for(const type of ['bench','clock','ocean'])close(modelScale({type,tier:'titan'}),1);
});
test('three giant and three large floor exhibits fit the hall and stay outside tanks',()=>{
  assert.deepEqual(Object.values(showpieces).map(s=>s.tier).sort(),['giant','giant','giant','large','large','large']);
  for(const [type,s] of Object.entries(showpieces)){
    assert.ok(!decor[type]);
    const g=new THREE.Group(),item={...obj(type),scale:1};
    buildAquariumModel(g,type,{value:0},1);
    assert.equal(g.children.length,1);
    const bounds=new THREE.Box3().setFromObject(g,true),span=bounds.getSize(new THREE.Vector3());
    close(bounds.min.y,0);
    assert.ok(span.x<=s.width+1e-5&&span.z<=s.depth+1e-5&&span.y<=s.height+1e-5,type);
    close(Math.max(span.x,span.y,span.z),decorTiers[s.tier].span);
    assert.match(problem(item,[],obj('ocean')),/鱼缸外/);
    const floor=freePlace([],null,item,START);
    assert.ok(floor,type);
    assert.equal(problem(floor,[],null,START),'');
    assert.ok(problem({...floor,x:1.98},[],null,START));
    assert.ok(!walkable(floor.x,floor.z,{mask:START,objects:[floor]}));
    const saved={...floor,scale:.65,yaw:Math.PI/3};
    assert.deepEqual(layoutFrom({version:2,mask:START,objects:[saved]}).objects,[saved]);
  }
});
test('hall exhibits enlarge to 300% without changing existing layouts or tank sizes',()=>{
  const tall=rectangle(16,20,9);
  for(const [type,s] of Object.entries(showpieces)){
    const large={...obj(type),scale:3};
    assert.equal(exhibitStart(type,tall),3);
    assert.equal(modelScale({...large,scale:4}),3);
    close(shape(large).width,3*s.width);
    assert.equal(problem(large,[],null,tall),'');
    assert.equal(walkable(s.width*1.5,0,{mask:tall,objects:[large]}),false);
    assert.ok(problem({...large,x:8-s.width*1.2},[],null,tall));
    assert.match(problem(large,[],null,START),/层高/);
    const scale=exhibitStart(type,START);
    assert.ok(scale>1&&scale<=exhibitLimit(type,START)/100);
    assert.equal(problem({...large,scale},[],null,START),'');
    for(const value of [.4,.65,1,1.5,2,3]){
      const saved={...large,scale:value};
      assert.deepEqual(layoutFrom({version:2,mask:tall,objects:[saved]}).objects,[saved]);
    }
  }
  const stone={type:'slate',tier:'large'};
  close(modelScale({...stone,scale:1.5}),modelScale(stone));
});
test('crowded halls shrink new exhibits and preserve the entrance and existing items',()=>{
  const mask=rectangle(16,20,9),objects=[];
  for(let i=0;i<5;i++){
    const old=structuredClone(objects);
    const next=placeExhibit(objects,{type:'mapleGarden',x:0,z:0,yaw:0},mask);
    assert.deepEqual(objects,old);
    assert.ok(next&&next.scale>=.4);
    assert.equal(problem(next,objects,null,mask),'');
    objects.push(next);
    assert.ok(openEntrance({mask,objects}));
  }
  assert.equal(objects[0].scale,3);
  assert.ok(objects.at(-1).scale<3);
  assert.deepEqual(layoutFrom({version:2,mask,objects}).objects,objects);
});
test('five stones stack in order, respect sand height and do not overlap neighbouring decorations',()=>{
  const stones=Object.keys(stackingStones).map((type,i)=>({...obj(type,0,0,i*.6,i+1),scale:1,tier:'medium'}));
  const tank={...obj('wide'),items:stones,fill:100,bed:'sand'};
  assert.equal(stones.length,5);
  for(const o of stones)assert.equal(problem(o,stones,tank),'');
  const loaded=layoutFrom({version:2,objects:[tank]});
  assert.deepEqual(stonePile(stones[0],loaded.objects[0].items),stones);
  assert.match(problem({...stones[0],id:6,z:.1},stones,tank),/重叠/);
  assert.match(problem(obj('moss',0,0,0,7),stones,tank),/重叠/);
  assert.match(problem(stones[0],stones,{...tank,levels:Array(32).fill(30)}),/缸盖/);
  stones[1].scale=.6;
  assert.match(problem(stones[1],stones,tank),/更宽/);
  stones.splice(1,1);
  assert.equal(problem(stones[0],stones,tank),'');
  assert.deepEqual(layoutFrom({version:2,objects:[tank]}).objects[0].items,stones);
});
test('coral attachment migration',()=>{
  const coral={...obj('branch',0,0,0,1),tier:'medium',scale:1};
  const animal={...obj('bubbleTip',0,0,0,2),tier:'small',scale:1};
  mountItem(animal,coral,true);
  const tank={...obj('wide'),items:[coral,animal],fill:100,bed:'sand'};
  assert.ok(problem(animal,tank.items,tank));
  const saved=layoutFrom({version:2,objects:[tank]}).objects[0].items;
  assert.equal(saved.length,2);assert.equal(saved[1].id,2);
  assert.equal(saved[1].support,undefined);assert.equal(problem(saved[1],saved,tank),'');
});
test('stored medium and larger anemones are removed without affecting other ornaments',()=>{
  const items=['micro','small','medium','large','giant','titan'].map((tier,i)=>({
    ...obj('bubbleTip',(i-2.5)*.32,0,0,i+1),tier,scale:1
  }));
  items.push({...obj('branch',.8,0,0,7),tier:'medium',scale:1});
  const tank={...obj('wide'),items,fill:100,bed:'sand'};
  const restored=layoutFrom({version:2,objects:[tank]}).objects[0].items;
  assert.deepEqual(restored.map(o=>o.id),[1,2,7]);
  assert.deepEqual(restored.slice(0,2).map(o=>o.tier),['micro','small']);
});
test('two tanks independently hold 120 pieces, including copies and restored layouts',()=>{
  const layout={version:2,objects:[]};
  for(const id of [1,2]){
    const tank={...obj('wide',0,-id*2,0,id),items:[],bed:'sand',fill:100};
    layout.objects.push(tank);
    for(let i=0;i<120;i++){
      const source={...obj(i%2?'slate':'moss'),tier:'micro',scale:1};
      assert.equal(capacity(layout,tank,source),'');
      const item=freePlace(tank.items,tank,source);
      assert.ok(item&&Number.isFinite(item.x)&&Number.isFinite(item.z));
      tank.items.push(item);
    }
    assert.match(capacity(layout,tank,tank.items[0]),/120/);
  }
  assert.deepEqual(layoutFrom(layout).objects,layout.objects);
});
test('partition finishes survive extension and reload, with old and invalid selections following the hall',()=>{
  const panel=obj('partition',0,0,0);
  const read=(...objects)=>layoutFrom({version:2,wall:'sea',objects}).objects;
  for(const finish of Object.keys(finishes.wall)){
    const a={...panel,finish},b={...nextPartition(a),id:2};
    assert.equal(b.finish,finish);
    assert.deepEqual(read(a,b),[a,b]);
  }
  assert.deepEqual(read(panel),[panel]);
  assert.deepEqual(read({...panel,finish:'constructor'}),[panel]);
  const bench=obj('bench',0,0,0);
  assert.deepEqual(read({...bench,finish:'wood'}),[bench]);
});
test('drag joins both ends of a rotated wall and skips occupied ends and borders',()=>{
  const first=obj('partition',0,0,.7),second={...nextPartition(first),id:2};
  const reversed={...second,yaw:second.yaw+Math.PI};
  const third=nextPartition(first,1,[first,reversed]);
  close(third.x,2*Math.cos(.7));close(third.z,-2*Math.sin(.7));
  const moving=obj('partition',third.x+.08,third.z,0,3);
  const joint=snapPartition(moving,[first,second,moving],FULL);
  assert.deepEqual(joint,{x:third.x,z:third.z,yaw:.7});
  assert.equal(snapPartition({...moving,x:second.x,z:second.z},[first,second],FULL),null);
  assert.equal(snapPartition(obj('partition',-2,0,0,3),[obj('partition',-1,0)],START),null);
  const left=nextPartition(first,-1);
  assert.equal(snapPartition({...moving,x:left.x,z:left.z+.09},[first],FULL).yaw,.7);
});
test('all hangings can mount on either side of joined panels, including across a joint',()=>{
  assert.equal(Object.keys(paintings).length,5);
  for(const yaw of [0,.73,Math.PI/2]){
    const first=obj('partition',0,0,yaw),second={...nextPartition(first),yaw:yaw+Math.PI,id:2};
    for(const type in hangings){
      const source=obj(type);
      const art=freePlace([first,second],null,source,FULL,first);
      assert.ok(art&&mountedOn(art,first),type);
      assert.equal(mountedOn(art,second),type==='lunar');
      const list=[first,second,art];
      const back=freePlace(list,null,source,FULL,first);
      assert.ok(back&&mountedOn(back,first));
      close(Math.cos(art.yaw-back.yaw),-1);
      assert.match(problem({...art,id:5},list,null,FULL),/重叠/);
      const saved=[back,second,art,first];
      assert.deepEqual(layoutFrom({version:2,objects:saved}).objects,saved);
    }
    assert.equal(freePlace([first],null,obj('lunar'),FULL,first),null);
    const art=freePlace([first,second],null,obj('lunar'),FULL,first);
    assert.match(problem(art,[first],null,FULL),/足够宽/);
  }
});
test('wall art follows its panel rigidly and can switch back to a perimeter wall',()=>{
  const p=obj('partition'),art=freePlace([p],null,obj('mistPeaks'),FULL,p);
  const list=[p,art],before=structuredClone(list);
  Object.assign(p,{x:1,z:-1,yaw:Math.PI/2});
  moveWallArt(p,list,before);moveWallArt(p,list,before);
  close(art.x,1.124);close(art.z,-1);close(art.yaw,p.yaw);
  assert.equal(problem(art,list,null,FULL),'');
  Object.assign(art,wallPose(art,1,-5,FULL,list));
  assert.ok(!mountedOn(art,p));assert.equal(problem(art,list,null,FULL),'');
  close(art.z,-4.936);
});
test('one metre partitions connect end to end at arbitrary rotation and block walking',()=>{
  assert.equal(sizes.partition.width,1);
  for(const angle of [0,.73,Math.PI/2]){
    const a=obj('partition',0,0,angle),b={...nextPartition(a),id:2};
    close(Math.hypot(b.x,b.z),1);
    assert.equal(problem(b,[a]),'');
    assert.match(problem({...a,id:3},[a]),/重叠/);
    assert.match(problem({...a,z:4.2},[]),/门口/);
    assert.match(problem({...a,x:5},[]),/边界/);
    const layout=layoutFrom({version:2,objects:[a,b]});
    assert.deepEqual(layout.objects,[a,b]);
    assert.equal(walkable(0,0,layout),false);
    assert.equal(walkable(b.x/2,b.z/2,layout),false);
  }
});
test('kelp reaches nine metres, adapts to all tanks and respects raised sand, anemones default to small',()=>{
  for(const type of Object.keys(tanks)){
    const tank={...obj(type),items:[]};
    const kelp={...obj('giantKelp'),...reefSize(tank,'giantKelp')};
    assert.equal(problem(kelp,[],tank),'',type);
    if(type==='ocean'){
      close(modelScale(kelp),9);
      setZone(tank,tanks[type],-1,200);
      assert.match(problem(kelp,[],tank),/缸盖/);
      assert.equal(problem({...kelp,...reefSize(tank,kelp.type)},[],tank),'');
    }
    if(type==='abyss')close(modelScale(kelp),6.84);
    for(const name of ['bubbleTip','violetTip','mintCarpet']){
      const small={...obj(name),...reefSize(tank,name)};
      assert.equal(small.tier,'small');close(shape(small).width,.19);
      assert.equal(problem(small,[],tank),'');
    }
  }
});
test('riverbed decorations and broadleaf plants fit larger stone mounts and survive reload',()=>{
  for(const type of ['anubias','dragonRidge','tangledRoots','pebbleBar','tigerLotus']){
    const host={...obj('slate'),tier:'medium',scale:1};
    const child={...obj(type,0,0,.4,2),tier:'small',scale:1};
    const tank={...obj('wide'),items:[host,child],fill:100,bed:'sand'};
    mountItem(child,host);
    assert.equal(problem(child,tank.items,tank),'',type);
    assert.deepEqual(layoutFrom({version:2,objects:[tank]}).objects,[tank]);
    assert.ok(problem({...child,tier:'medium'},tank.items,tank),type);
    assert.ok(problem({...child,support:undefined,x:1.76},tank.items,tank),type);
  }
});
test('ten distinct aquatic plants and reef decorations stay in bounds while swaying',()=>{
  assert.equal(Object.keys(aquaticPlants).length,6);
  assert.equal(Object.keys(reefLife).length,4);
  for(const detail of [.45,.7,1]){
    const forms=new Set();
    for(const [type,spec] of Object.entries({...aquaticPlants,...reefLife})){
      const g=new THREE.Group();
      buildAquariumModel(g,type,{value:0},detail,true);
      assert.equal(g.children.length,1);
      const {geometry}=g.children[0],{position,motion,color}=geometry.attributes;
      forms.add(geometry.index.count);
      assert.equal(motion.count,position.count);assert.equal(color.count,position.count);
      let minY=Infinity,maxY=0;
      for(let i=0;i<position.count;i++){
        const sway=.025*Math.abs(motion.getY(i));
        minY=Math.min(minY,position.getY(i));
        maxY=Math.max(maxY,position.getY(i));
        if(position.getY(i)===0)assert.equal(sway,0);
        assert.ok(Math.hypot(Math.abs(position.getX(i))+sway,position.getZ(i))<=spec.width/2,type);
        if(isAnemone({type}))assert.ok((Math.hypot(Math.abs(position.getX(i))+sway,position.getZ(i))/spec.width+.034*Math.hypot(1,.64))*.4<.19,type);
      }
      assert.equal(minY,0);
      if(type==='giantKelp')close(maxY,1);
    }
    assert.equal(forms.size,10);
  }
});
test('tiered geometry stays above the bed and within the glass clearance at all detail levels',()=>{
  const point=new THREE.Vector3();
  for(const detail of [.45,.7,1])for(const [type,s] of Object.entries(decor)){
    const g=new THREE.Group();
    buildAquariumModel(g,type,{value:0},detail,true);
    g.updateMatrixWorld();
    let tallest=0;
    g.traverse(m=>{
      if(!m.isMesh)return;
      const positions=m.geometry.attributes.position;
      for(let i=0;i<positions.count;i++){
        const {x,y,z}=point.fromBufferAttribute(positions,i).applyMatrix4(m.matrixWorld);
        tallest=Math.max(tallest,y);
        assert.ok(y>=-1e-6&&y<=decorHeight[type]+1e-6,type);
        if(s.circle)assert.ok(Math.hypot(x,z)<=s.width/2+1e-6,type);
        else assert.ok(Math.abs(x)<=s.width/2+1e-6&&Math.abs(z)<=s.depth/2+1e-6,type);
      }
    });
    assert.ok(tallest>0,type);
  }
});
test('tier survives placement, copy and reload, with glass and bed clearance enforced',()=>{
  const mask=rectangle(30,28,12),tank={...obj('ocean',0,-12),items:[]};
  const beacon={...obj('beacon'),tier:'titan',scale:1};
  assert.equal(freePlace([],obj('nano'),{...beacon,scale:.4}),null);
  assert.match(problem(beacon,[],obj('abyss')),/缸盖/);
  const first=freePlace([],tank,beacon);
  const copy=freePlace([first],tank,first);
  assert.ok(copy&&copy.id!==first.id);assert.equal(copy.tier,'titan');
  tank.items=[first,copy];
  const layout=layoutFrom({version:2,mask,objects:[tank]});
  assert.deepEqual(layout.objects[0].items,tank.items);
  assert.deepEqual(layoutFrom(layout),layout);
  const medium={...beacon,tier:'medium',scale:.6};
  assert.equal(problem(medium,[],obj('nano')),'');
  assert.match(problem(medium,[],{...obj('nano'),levels:Array(16).fill(22)}),/缸盖/);
});
test('foliage shares space but not roots, and only low decorations fit beneath a gate',()=>{
  const tank=obj('cube'),plant=obj('meadow');
  assert.equal(problem(obj('ribbon',.2,0,0,2),[plant],tank),'');
  assert.match(problem(obj('ruby',.1,0,0,2),[plant],tank),/重叠/);
  for(const type of ['arch','torii']){
    const gate=obj(type),moss=obj('moss',0,0,0,2);
    assert.equal(problem(moss,[gate],tank),'');assert.equal(problem(gate,[moss],tank),'');
    assert.match(problem({...moss,x:.16},[gate],tank),/重叠/);
    assert.match(problem({...moss,type:'beacon'},[gate],tank),/重叠/);
  }
});
test('rotated tank stops walking and clipping, removal releases its footprint',()=>{
  for(const type of ['wide','round','bench','lantern']){
    const yaw=.71,a=obj(type,0,0,yaw),layout={objects:[a]};
    const p={x:3*Math.sin(yaw),z:3*Math.cos(yaw),yaw};
    walk(p,1,0,2.6,layout);
    assert.ok(walkable(p.x,p.z,layout));assert.ok(Math.hypot(p.x,p.z)>.4);
    assert.equal(walkable(0,0,layout),false);layout.objects.length=0;
    assert.ok(walkable(0,0,layout));
  }
});
test('rotated rectangles, discs, room walls and the doorway reject actual overlaps',()=>{
  const a=obj('wide',0,0,Math.PI/4);
  assert.equal(overlaps(a,obj('pot',1.22,1.22)),false);
  assert.equal(overlaps(a,obj('pot',1.22,-1.22)),true);
  assert.equal(overlaps(a,obj('bench',0,0,1.7)),true);
  assert.equal(overlaps(a,obj('bench',1,1,Math.PI/4)),false);
  assert.ok(problem(obj('wide',4,0),[]));assert.equal(problem(obj('wide',4,0,Math.PI/2),[]),'');
  assert.match(problem(obj('pot',0,4),[]),/门口/);
});
test('tank boundaries include wood corners and scaled footprints, copy is independent',()=>{
  const tank={...obj('round'),bed:'sand',items:[]},wood=obj('wood',.33,0);
  assert.ok(problem(wood,[],tank));wood.yaw=Math.PI/2;
  assert.equal(problem(wood,[],tank),'');
  assert.ok(problem(obj('rock',.58,0),[],tank));
  assert.equal(problem({...obj('rock',.58,0),scale:.4},[],tank),'');
  tank.items.push(wood);
  const copy=freePlace([tank],null,tank);
  assert.notEqual(copy.id,tank.id);assert.equal(problem(copy,[tank]),'');
  copy.items[0].z=1;assert.equal(wood.z,0);
});
test('relocate a blocked or enclosed player, reject a barricaded entrance',()=>{
  const p=spawn({mask:FULL}),layout={mask:FULL,objects:[obj('cube',p.x,p.z)]};
  assert.ok(walkable(0,safePosition(p,layout).z,layout));
  const walls=[obj('wide',0,-1.6),obj('wide',0,1.6),obj('cube',-1.28,0),obj('cube',1.28,0)];
  assert.ok(walkable(0,0,{objects:walls}));
  assert.ok(safePosition({...p,z:0},{objects:walls}).z>3.6);
  assert.ok(openEntrance(layout));
  assert.equal(openEntrance({objects:[obj('wide',0,2.53),obj('cube',1.96,4.14),obj('cube',-1.96,4.14)]}),false);
});
test('layout saves isolate slots and preserve inventory, discoveries and newer revisions',()=>{
  let value=null,blocked=false;
  const storage={getItem:k=>k===SAVE_SLOTS_KEY?value:null,setItem(k,v){if(blocked)throw Error('quota');value=v;}};
  const open=()=>createSaveSlots({storage});
  const a=open(),stale=open(),before=a.snapshot().slots[0].data;
  const layout=layoutFrom({wall:'sea'});
  assert.ok(a.aquarium.save(layout).ok);layout.wall='wood';
  assert.equal(a.aquarium.read().wall,'sea');
  assert.deepEqual(a.snapshot().slots[0].data,{...before,aquarium:layoutFrom({wall:'sea'})});
  const text=value;
  assert.equal(stale.aquarium.save(layout).ok,false);
  blocked=true;assert.equal(a.aquarium.save(layout).ok,false);assert.equal(value,text);blocked=false;
  assert.ok(a.create().ok);const b=open();assert.equal(b.aquarium.read(),undefined);
  assert.ok(b.aquarium.save(layout).ok);assert.ok(b.select('1').ok);assert.equal(open().aquarium.read().wall,'sea');
});
test('irregular land and hanging attachments follow the same edges',()=>{
  const m=START.split('');m[32]='1';m[31]='1';const mask=m.join('');
  assert.equal(validMask(mask),true);
  assert.equal(validMask('1'+START.slice(1)),false);
  const l={mask,objects:[]};
  assert.ok(walkable(-3.4,-1.5,l));assert.ok(!walkable(-3.4,-.5,l));
  assert.ok(problem(obj('round',-3.4,-1.5),[],null,mask));
  const o={...obj('clock'),...attach({type:'clock'},-3.4,-2,mask),y:1.8};
  l.objects.push(o);
  assert.equal(plotError(l,mask),'');assert.ok(plotError(l,START));
  assert.ok(problem({...o,y:3},[],null,mask));
  assert.equal(estateFrom({version:2,objects:[]}).plots[0].mask,FULL);
});
test('interpolated beds follow normalized zones and resize across tank types',()=>{
  const t={type:'cube',levels:Array.from({length:16},(_,i)=>i%4===0?22:2)};
  close(sandHeight(t,-.5,0),.22);close(sandHeight(t,.42,0),.02);
  close(sandHeight(t,-.25,0),.12);
  assert.equal(resizeBed({type:'wide'},t).length,32);
});
test('sand follows a soft brush in metres, relaxes slopes and restores terrain across all nine tank shapes',()=>{
  for(const [type,size] of Object.entries(tanks)){
    const t={...obj(type),items:[],bed:'sand',fill:82};
    const radius=size.depth*.36;
    assert.equal(brushSand(t,size,'raise',size.width,size.depth,radius,4),false);
    if(size.circle)assert.equal(brushSand(t,size,'raise',size.width*.45,size.depth*.4,radius,4),false);
    for(let i=0;i<14;i++)brushSand(t,size,'raise',0,0,radius,size.height*3);
    assert.ok(validBed(t,t.sculpt,true,size));
    const peak=sandHeight(t,0,0);
    assert.ok(peak>sandHeight(t,radius*.65/size.width,0));
    assert.ok(peak<=sandLimit(size)/100);
    if(type==='wide')assert.ok(peak>.22);
    const before=t.sculpt;
    brushSand(t,size,'smooth',0,0,radius,3);
    assert.ok(sandHeight(t,0,0)<=peak);
    assert.notEqual(before,t.sculpt);
    brushSand(t,size,'lower',0,0,radius,10);
    assert.ok(sandHeight(t,0,0)<peak);
    const mask=rectangle(36,34,12);t.z=-12;
    assert.deepEqual(layoutFrom({version:2,mask,objects:[t]}).objects,[t]);
    const resized=sampleSand({type:'wide'},t);
    assert.equal(sandHeight({type:'wide',sculpt:resized},0,0),sandHeight(t,0,0));
    setZone(t,size,-1,9999);assert.ok(!t.sculpt);assert.equal(t.levels[0],sandLimit(size));
  }
});
test('brushing leaves distant zones intact, rejects corrupt saves and protects the tank lid',()=>{
  const t={...obj('wide'),items:[],levels:Array.from({length:32},(_,i)=>i%8===0?70:5)};
  brushSand(t,tanks.wide,'raise',1,0,.24,6);
  close(sandHeight(t,-.5,0),.7);
  setZone(t,tanks.wide,1,38);close(sandHeight(t,-.5,0),.7);
  assert.ok(!layoutFrom({version:2,objects:[{...t,sculpt:[99]}]}).objects[0].sculpt);
  setZone(t,tanks.wide,-1,60);
  assert.match(problem({...obj('beacon'),tier:'medium'},[],t),/缸盖/);
});
test('a missing water setting means full, dry stays dry and invalid levels are bounded',()=>{
  const read=fill=>layoutFrom({version:2,objects:[{...obj('cube'),fill}]}).objects[0].fill;
  for(const [fill,expected] of [[undefined,100],[null,100],[NaN,100],[-1,0],[0,0],[24,24],[116,100]])assert.equal(read(fill),expected);
  const layout=layoutFrom(),t=layout.objects[0];
  t.fill=0;t.levels=Array(32).fill(22);
  assert.deepEqual(layoutFrom(layout),layout);
});
test('both miniature and oversized tanks fit an empty starter hall with room to enter',()=>{
  for(const type of ['nano','pearl','vista','tower']){
    const t=freePlace([],null,{...obj(type),id:undefined,bed:'sand',items:[],fill:55},START);
    assert.ok(t);assert.ok(STAND+tanks[type].height+.06<ROOM.height);
    assert.equal(problem(t,[],null,START),'');assert.ok(openEntrance({mask:START,objects:[t]}));
    assert.ok(!walkable(t.x,t.z,{mask:START,objects:[t]}));
    assert.ok(problem({...t,z:4},[],null,START));
    if(type==='vista'){close(t.yaw,Math.PI/2);assert.equal(resizeBed(t,t).length,32);}
    t.items.push({...obj('meadow'),scale:.4});
    assert.equal(problem(t.items[0],[],t),'');
    assert.ok(problem(obj('rock',tanks[type].width/2,0),[],t));
    const layout={...layoutFrom(),objects:[t]};
    assert.deepEqual(layoutFrom(layout),layout);
  }
});
test('tall tank and wall decoration collisions are symmetric',()=>{
  const clock={...obj('clock',0,0,0,2),...attach({type:'clock'},0,-5,FULL),y:2.1};
  const tower=obj('tower',0,-3.4);
  assert.match(problem(clock,[tower],null,FULL),/重叠/);
  assert.match(problem(tower,[clock],null,FULL),/重叠/);
  assert.equal(problem(clock,[obj('nano',0,-4.7)],null,FULL),'');
});
test('land lord is permanent per slot, never a coin or inventory reward',()=>{
  const p=new PlayerStorage();const coins=p.coins;
  assert.ok(p.redeemCode('land lord').ok);assert.equal(p.coins,coins);
  assert.ok(!p.redeemCode('land lord').ok);p.clearAll();
  assert.ok(!new PlayerStorage(p.serialize()).redeemCode('land lord').ok);
  let data=null;
  const storage={getItem:k=>k===SAVE_SLOTS_KEY?data:null,setItem(k,v){data=v;}};
  const slots=createSaveSlots({storage}),estate=estateFrom();
  assert.ok(slots.aquarium.save(estate).ok);
  estate.plots.push(layoutFrom());assert.equal(slots.aquarium.save(estate).ok,false);
  slots.storage.setItem('fisher-realm-inventory-v1',JSON.stringify(p.serialize()));
  assert.ok(slots.aquarium.unlocked);assert.ok(slots.aquarium.save(estate).ok);
  estate.plots.push(layoutFrom(),layoutFrom());assert.ok(!slots.aquarium.save(estate).ok);
  assert.ok(slots.create().ok);assert.equal(createSaveSlots({storage}).aquarium.unlocked,false);
});
