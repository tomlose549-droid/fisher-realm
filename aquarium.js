import {chooseLand} from './aquarium-land-ui.js';
import {residents,stocked} from './aquarium-stock.js';
import {habitat} from './aquarium-swim.js';
import {anemoneTier,coralCapacity,exhibitLimit,exhibitMax,isAnemone,isCoral,mountItem,moveWithLoad,occupant,placeExhibit,showpieces,snapPartition,supportOf,mountedOn,moveWallArt,wallPose} from './aquarium-layout.js';
import {assetUrl} from './release-assets.js';
import {bedGrid,bedValues,brushSand,hangings,paintings,plot,resizeBed,sampleSand,sandHeight,sandLimit,setZone,wallArt,wallItem} from './aquarium-plots.js';
import {createRenderSettings,nextFrameTime} from './render-settings.js';
import {createGallery} from './rendering/aquarium.js';
import {createFishLibrary} from './rendering/aquarium-fish.js';
import {furnitureControls} from './aquarium-furniture.js';
import {STAND,capacity,contains,decor,decorTiers,door,exhibits,finishes,footprintOf,freePlace,furniture,headroom,isTank,estateFrom,openEntrance,problem,safePosition,seascapes,riverbed,shape,sizes,spawn,tanks,walk,isStone,stackingStones,stonePile,limits,nextPartition,aquaticPlants,reefLife,reefSize} from './aquarium-layout.js';

const drawings={
  wide:'M2 6h28v15H2z M2 10h28 M5 21v3h22v-3',
  ocean:'M1 2h30v21H1z M1 6h30 M1 19h30 M3 23v3h26v-3 M6 2v21 M26 2v21',
  abyss:'M5 5a11 3 0 1 0 22 0a11 3 0 1 0-22 0v18a11 3 0 0 0 22 0V5 M5 9a11 3 0 0 0 22 0 M5 20a11 3 0 0 0 22 0',
  nano:'M9 9h14v12H9z M9 13h14 M11 21v3h10v-3',
  pearl:'M10 10a6 2 0 1 0 12 0a6 2 0 1 0-12 0v11a6 2 0 0 0 12 0V10 M10 14a6 2 0 0 0 12 0',
  vista:'M1 4h30v17H1z M1 8h30 M2 21v4h28v-4 M11 21v4 M21 21v4',
  tower:'M4 5a12 3 0 1 0 24 0a12 3 0 1 0-24 0v17a12 3 0 0 0 24 0V5 M4 10a12 3 0 0 0 24 0',
  cube:'M7 3h18v19H7z M7 8h18 M9 22v3h14v-3',
  round:'M7 6a9 3 0 1 0 18 0a9 3 0 1 0-18 0v15a9 3 0 0 0 18 0V6 M7 11a9 3 0 0 0 18 0',
  meadow:'M16 25Q4 24 4 10Q15 11 16 25Q16 11 28 9Q27 22 16 25M13 11Q12 6 16 3Q21 7 19 12',
  ribbon:'M10 25C11 15 2 10 9 4M16 25C9 14 24 12 16 2M22 25C19 19 30 11 24 6',
  ruby:'M16 25V6M16 21Q5 21 5 13Q14 13 16 21M16 16Q17 8 27 8Q27 15 16 16M16 12Q9 11 10 3Q17 4 16 12',
  edit:'M4 7h6m5 0h13M4 20h14m5 0h5M12 4a3 3 0 1 0 .01 6A3 3 0 0 0 12 4M21 17a3 3 0 1 0 .01 6A3 3 0 0 0 21 17',
  back:'M14 5l-9 9 9 9M5 14h22'
};
const icon=id=>'<svg viewBox="0 0 32 28" aria-hidden="true"><path d="'+drawings[id]+'"/></svg>';
Object.assign(drawings,{
  bench:'M3 12h26v5H3z M6 17v6h3v-6 M23 17v6h3v-6 M3 12l3-5h20l3 5',
  pot:'M9 14h14l-2 11H11z M16 14Q4 12 6 5Q16 5 16 14Q27 12 26 4Q16 4 16 14 M16 12V3',
  lantern:'M10 3h12l4 10H6z M16 13v11 M10 25h12',
  rock:'M3 23l3-12 9-8 7 6 2 7 5 7z M6 11l9 4 7-6 M15 15l-4 8',
  moss:'M3 22Q1 14 7 12Q8 5 17 7Q26 6 26 14Q30 16 29 22z M6 13Q13 17 16 12Q23 16 26 14',
  wood:'M2 23l12-9 3-9 1 8 11-7-8 9-8 4 8 4-11-2-6 5z'
});
const titles={bed:'底砂',wall:'墙面',light:'灯光'};
const action=(id,text)=>'<button data-action="'+id+'">'+text+'</button>';
const choices=key=>'<fieldset><legend>'+titles[key]+'</legend>'+
  Object.entries(finishes[key]).map(([id,name])=>'<button data-key="'+key+'" data-choice="'+id+'"><i></i>'+name+'</button>').join('')+'</fieldset>';
const footprint=s=>s.circle?'直径 '+s.width:s.width+' × '+s.depth;
const lengthLabel=m=>m<1?Number((m*100).toFixed(1))+' cm':Number(m.toFixed(2))+' m';
const tierOptions=Object.entries(decorTiers).map(([id,t])=>
  '<button data-tier="'+id+'">'+t.label+'<small>'+lengthLabel(t.span)+'</small></button>').join('');
// Opening a tab must not build models or synchronously read from the live WebGL canvas.
function loadPreviews(tab){
  for(const button of tab.querySelectorAll('[data-add]')){
    const type=button.dataset.add;
    if(isTank({type})||button.querySelector('img'))continue;
    const image=document.createElement('img');
    image.alt='';image.decoding='async';
    image.onerror=()=>image.remove();
    image.src=assetUrl('./aquarium-images/'+type+'.webp');
    button.querySelector('svg')?.remove();
    button.prepend(image);
  }
}
const catalog=(list,additions)=>'<label class="aq-new"><input type="checkbox">只看新增 · '+Object.keys(additions).length+' 件</label>'+
  '<div class="aq-catalog">'+Object.entries(list).map(([type,s])=>
  '<button '+(Object.hasOwn(additions,type)?'data-fresh ':'')+'data-add="'+type+'" title="添加'+s.name+'">'+ (drawings[type]?icon(type):'')+s.name+
  (s.tier?'<small>'+decorTiers[s.tier].label+' · 最大 '+lengthLabel(decorTiers[s.tier].span*exhibitMax/100)+'</small>':
    isTank({type})?'<small>'+footprint(s)+' m'+(s.height>=7?' · 高'+s.height+'m':'')+'</small>':'')+'</button>').join('')+'</div>';
function createPanel(){
  const el=document.createElement('section');
  el.id='aquarium';el.setAttribute('aria-label','水族馆');
  el.innerHTML=`
    <canvas tabindex="0" aria-label="水族馆展厅，使用 WASD 移动，鼠标拖动转向"></canvas>
    <svg class="aq-guides" aria-hidden="true"></svg>
    <header>
      <button data-action="exit">${icon('back')}世界地图</button>
      <div><b>水族馆</b><small></small></div>
      <button data-action="land">地皮</button>
      <button data-action="edit">${icon('edit')}布置水族馆</button>
    </header>
    <div class="aq-help"><span><kbd>W A S D</kbd> 步行</span><span>拖动转向</span><span>点击家具互动或布置</span><span><kbd>Esc</kbd> 返回</span></div>
    <div class="aq-tip"></div>
    <aside hidden aria-label="布置水族馆">
      <div class="aq-scroll">
        <div class="aq-heading"><h2></h2>${action('up','← 展厅')}</div>
        <nav>${action('undo','↶ 撤销')}${action('redo','↷ 重做')}${action('preview','步行预览')}</nav>
        <div class="aq-hint"></div>
        <div class="aq-controls">
          <div class="aq-heading"><b></b><output></output></div>
          <div class="aq-angle">${action('left','↶')}<input aria-label="旋转角度" type="range" min="-180" max="180" step="1">${action('right','↷')}</div>
          <nav>${action('copy','复制')}${action('remove','删除')}${action('inside','缸内造景')}</nav>
          <label class="aq-size"><b></b><input type="range" aria-label="造景大小" min="40" max="100"><span></span></label>
          <div class="aq-stack" hidden>
            <div class="aq-heading"><strong></strong>${action('layer','切换层')}</div>
            <small>点下方石头叠到顶部，或拖动单块到另一组</small>
            <div>${Object.entries(stackingStones).map(([key,s])=>'<button data-stack="'+key+'" title="叠放'+s.name+'">'+s.name+'</button>').join('')}</div>
          </div>
          <nav class="aq-support" hidden>
            ${action('cap','石面添加')}${action('nest','枝间添加海葵')}
            ${action('host','选中底座')}${action('child','选中上层')}
            ${action('detach','移回底砂')}${action('seat','移入枝间')}
          </nav>
          <nav class="aq-animal" hidden>海葵体型 ${action('micro','微型')}${action('small','小型')}</nav>
          <nav class="aq-extend" hidden>${action('extendLeft','← 接长 1 米')}${action('extendRight','接长 1 米 →')}</nav>
          <section class="aq-finishes" hidden>
            <label class="aq-new"><input type="checkbox" name="joinWalls" checked> 横向自动拼接</label>
            <div class="aq-heading"><strong>本段墙面</strong><button data-paint="auto"></button></div>
            <fieldset aria-label="隔墙颜色">${Object.entries(finishes.wall).map(([id,name])=>
              '<button data-paint="'+id+'"><i></i>'+name+'</button>').join('')}</fieldset>
          </section>
          <label class="aq-mount">挂高<input type="range" min="60" max="240"><span></span></label>
          <nav class="aq-wall-side" hidden>${action('flipArt','移到隔墙另一面')}</nav>
          <label class="aq-type">更换缸型<select aria-label="更换缸型">${Object.entries(tanks).map(([k,v])=>'<option value="'+k+'">'+v.name+'</option>').join('')}</select></label>
        </div>
        <section class="aq-stock" hidden>
          <div class="aq-heading"><strong>缸内鱼只</strong><small></small></div>
          <select aria-label="从仓库选择鱼只"></select>
          <div class="aq-specimen" hidden><img alt=""><div><b></b><span></span></div></div>
          <p></p>
          <nav>${action('watch','观察游姿')}${action('returnFish','放回仓库')}</nav>
        </section>
        <div class="aq-water" hidden>
          <div class="aq-heading"><b></b><span></span></div>
          <input aria-label="鱼缸水位" type="range" min="0" max="100" step="1">
          <div class="aq-heading"><small class="aq-low">空缸</small><small class="aq-datum"></small><small>满水</small></div>
          ${action('waterView','正面调水位')}
        </div>
        <div class="aq-heading"><div class="aq-caption"></div><label><input type="checkbox" name="snap"> 网格吸附</label></div>
        <div data-library="room"><nav class="aq-tabs">${action('furniture','家具')}${action('walls','墙饰')}${action('styles','墙面与灯光')}</nav>
          <div data-tab="furniture">${catalog(furniture,{...showpieces,...exhibits,partition:furniture.partition,ocean:tanks.ocean,abyss:tanks.abyss})}</div><div data-tab="walls">${catalog(hangings,{...paintings,...wallArt})}</div>
          <div data-tab="styles">${choices('wall')}${choices('light')}</div></div>
        <div data-library="tank"><nav class="aq-tabs">${action('ornaments','造景')}${action('sand','底砂与地形')}</nav>
          <div data-tab="ornaments">
            <div class="aq-tier-title"><b>添加体型</b><small>参考长边 · 仅影响新造景</small></div>
            <div class="aq-tiers" role="group" aria-label="添加造景的体型">${tierOptions}</div>
            ${catalog(decor,{...seascapes,...stackingStones,...aquaticPlants,...reefLife,...riverbed})}
          </div>
          <div data-tab="sand">
            <section class="aq-brush">
              <div class="aq-heading"><b>地形画笔</b>${action('tilt','切换俯视')}</div>
              <nav><button data-brush="raise">堆砂</button><button data-brush="lower">挖低</button><button data-brush="smooth">抹平</button></nav>
              <label>半径<input type="range" aria-label="画笔半径" min="12" max="65" value="30"><span></span></label>
              <label>力度<input type="range" aria-label="画笔力度" min="10" max="100" value="55"><span></span></label>
              <p>按住或拖动砂面，松开完成一笔。Esc 取消当前笔画。</p>
            </section>
            ${choices('bed')}
            <div class="aq-caption">底砂高度 · 厘米</div>
            <label class="aq-sand"><input aria-label="底砂高度" type="range" min="2" step="0.5"><span></span></label>
            <p>选择分区调高。整缸调节会把砂面铺平，可撤销。</p>
            <div class="aq-zones"></div>${action('allSand','调节整个鱼缸')}
          </div></div>
      </div>
      <footer>${action('cancel','取消全部')}${action('save','保存布置')}</footer>
    </aside>
    <div role="status" hidden></div>`;
  return el;
}

// Guides and pointer hit testing use the same metres-to-pixels transform as the camera.
function drawGuides(el,area,parent,list,selected,p,scale,w,h,error,snapStep,view){
  const line=(x,z,a,b)=>`<path d="M${x} ${z}L${a} ${b}"/>`;
  function outline(o,stroke,fill,width,arrow=false){
    const s=shape(o),a=s.width/2,b=s.depth/2;
    const path=s.circle?`<circle r="${a}"/>`:`<rect x="${-a}" y="${-b}" width="${2*a}" height="${2*b}" rx="${Math.min(.04,a/5)}"/>`;
    const tip=Math.min(a*.45,10/scale);
    return `<g transform="translate(${o.x} ${o.z}) rotate(${-o.yaw*180/Math.PI})" stroke="${stroke}" stroke-width="${width/scale}" fill="${fill}">${path}
      ${arrow?`<path fill="${stroke}" d="M${-tip} ${b}h${tip*2}l${-tip} ${tip}z"/>`:''}</g>`;
  }
  const plate=parent?sizes[parent.type]:area;
  const boundary={...plate,x:0,z:0,yaw:0},a=plate.width/2,b=plate.depth/2;
  let grid='';
  const step=snapStep||(parent ? .1 : .5);
  const spacing=step*Math.max(1,Math.ceil(7/(scale*step)));
  const gridLines=(center,radius,extent,draw)=>{
    const lo=Math.ceil(Math.max(-extent,center-radius)/spacing),hi=Math.floor(Math.min(extent,center+radius)/spacing);
    for(let i=lo;i<=hi;i++)grid+=draw(i*spacing);
  };
  gridLines(view.x,w/(2*scale),a,x=>line(x,-b,x,b));
  gridLines(view.z,h/(2*scale),b,z=>line(-a,z,a,z));
  const clip=parent?'<circle r="'+a+'"/>':area.runs.map(({x,z,width,depth})=>
    '<rect x="'+(x-width/2-area.x)+'" y="'+(z-depth/2-area.z)+'" width="'+width+'" height="'+depth+'"/>').join('');
  const border=area.edges.map(e=>{
    const x=Math.cos(e.yaw)*e.width/2,z=-Math.sin(e.yaw)*e.width/2;
    return line(e.x-x,e.z-z,e.x+x,e.z+z);
  }).join('');
  const player=`<g transform="translate(${p.x} ${p.z}) rotate(${-p.yaw*180/Math.PI})">
    <circle r=".19" fill="#123d41" stroke="white" stroke-width=".035"/><path fill="white" d="M0 -.135 L.098 .084 L0 .045 L-.098 .084Z"/></g>`;
  el.setAttribute('viewBox',`0 0 ${w} ${h}`);
  el.innerHTML=`<g transform="translate(${w/2-view.x*scale} ${h/2-view.z*scale}) scale(${scale})">
    <defs><clipPath id="aq-board">${clip}</clipPath></defs>
    <g stroke="#15443d" opacity=".18" stroke-width="${.82/scale}" clip-path="${!parent||plate.circle?'url(#aq-board)':'none'}">${grid}</g>
    <g transform="translate(${parent?0:-area.x} ${parent?0:-area.z})">
    ${parent?outline(boundary,'#f4edd6','none',3):'<g stroke="#f4edd6" stroke-width="'+3/scale+'">'+border+'</g>'}
    ${parent?'':outline(door,'#f9f3de','#225d5abb',1)+`<text text-anchor="middle" y="4.32" fill="white" font-size="${Math.min(.35,13/scale)}">出口</text>`+player}
    ${list.filter(o=>o!==selected).map(o=>outline(footprintOf(o),'#fff9','none',1)).join('')}
    ${selected?outline(footprintOf(selected),'#17383daa','none',6)+outline(footprintOf(selected),error?'#ff655c':'#7cffdf',error?'#ff503c59':'#5fffce20',3,true):''}</g></g>`;
}

export function openAquarium(store,onExit){
  const el=createPanel(),find=s=>el.querySelector(s),canvas=find('canvas'),panel=find('aside'),message=find('[role=status]');
  const settings=createRenderSettings().value,keys=new Set(),events=new AbortController();
  const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal});
  const btn=id=>find('[data-action="'+id+'"]'),slider=find('[type=range]'),snap=find('[name=snap]');
  const sizeSlider=find('.aq-size input');
  const joinWalls=find('[name=joinWalls]');
  const history=[],future=[];
  let estate=estateFrom(store.read()),saved=estate.plots[estate.active],roomTab='furniture',tankTab='ornaments',zone=-1;
  let visibleTab=null,planDirty=false,layoutDirty=true,guidesDirty=false,guideError='';
  let tier='medium',suggestReef=true,seatMode='',coralTier=null;
  function chooseTier(id,suggest=false){
    if(coralTier)coralTier=anemoneTier(id);
    else{tier=id;suggestReef=suggest;}
    find('.aq-tier-title small').textContent=coralTier?'海葵 · 预留触手和移动空间':suggest?'海带按缸高 · 海葵仅微型或小型':'海葵仅微型或小型 · 其余按所选体型';
    for(const b of panel.querySelectorAll('[data-tier]')){
      b.hidden=!!coralTier&&anemoneTier(b.dataset.tier)!==b.dataset.tier;
      b.setAttribute('aria-pressed',String(b.dataset.tier===(coralTier??tier)));
    }
  }
  function setSurface(mode,o){
    seatMode=mode;
    for(const id of ['cap','nest'])btn(id).setAttribute('aria-pressed',String(id===mode));
    if(!coralTier&&!(mode&&isCoral(o)))return;
    coralTier=mode&&isCoral(o)?(coralCapacity(o)<decorTiers.small.span?'micro':anemoneTier(tier)):null;
    const tab=find('[data-tab=ornaments]');
    tab.querySelector('.aq-new').hidden=!!coralTier;
    for(const b of tab.querySelectorAll('[data-add]'))b.hidden=!!coralTier&&!isAnemone({type:b.dataset.add});
    chooseTier(coralTier??tier,suggestReef);
  }
  const mount=find('.aq-mount input'),sand=find('.aq-sand input');
  // Repair an underfilled legacy display only on the working copy. Its
  // physical resident stays in the tank, and disk writes still require Save.
  function workingLayout(source){
    const draft=structuredClone(source);
    for(const tank of draft.objects)if(tank.resident){
      const {minFill}=habitat(tank);
      if(minFill<=100&&tank.fill<minFill)tank.fill=minFill;
    }
    return draft;
  }
  let layout=workingLayout(saved),p=safePosition(spawn(layout),layout),beforePreview;
  let mode='walk',tankId=null,selectedId=null,scale=1,drag,rotation,activeSlider;
  const view={x:0,z:0,zoom:1};
  let tool='raise',brush=null,tilted=true,hover=null;
  const radius=find('[aria-label="画笔半径"]'),strength=find('[aria-label="画笔力度"]');
  const sculpting=()=>mode==='edit'&&parent()&&tankTab==='sand';
  const brushRadius=()=>sizes[parent().type].depth*Number(radius.value)/100;
  const fit=()=>Object.assign(view,{x:0,z:0,zoom:1,follow:false});
  function clampView(){
    const s=parent()?sizes[parent().type]:plot(layout.mask);
    view.x=Math.max(-s.width/2,Math.min(s.width/2,view.x));
    view.z=Math.max(-s.depth/2,Math.min(s.depth/2,view.z));
  }
  let gallery,request,notice,disposed=false,next=0,last=0,time=0;
  // Hold only outstanding pointer travel, so starting a second drag while
  // the first settles never pulls the view back to the previous heading.
  let yawLeft=0,pitchLeft=0,turnSpeed=0;
  function resetLook(){yawLeft=pitchLeft=turnSpeed=0;}
  function turnView(dt,direction){
    const target=1.7*direction,decay=direction?.09:.055;
    const delta=(target-turnSpeed)*-Math.expm1(-dt/decay);
    const keyboard=target*dt-delta*decay;
    turnSpeed+=delta;
    const blend=-Math.expm1(-dt/.045);
    const fraction=Math.min(blend,8*dt/Math.max(.00001,Math.hypot(yawLeft,pitchLeft)));
    const yaw=yawLeft*fraction,pitch=pitchLeft*fraction;
    p.yaw+=keyboard+yaw;
    p.pitch=Math.max(-1.4,Math.min(1.4,p.pitch+pitch));
    yawLeft-=yaw;pitchLeft-=pitch;
  }
  const furnitureUI=furnitureControls(el,{name:o=>sizes[o.type].name,pose:()=>p,edit,say,focus,
    view:position=>{keys.clear();resetLook();p=position;if(!disposed)draw();},light:id=>gallery?.illuminate(id)});
  const parent=()=>layout.objects.find(o=>o.id===tankId);
  const list=()=>parent()?.items??layout.objects;
  const selected=()=>list().find(o=>o.id===selectedId);
  const water=find('.aq-water input');
  const currentTank=()=>parent()??(isTank(selected())?selected():null);
  const viewTank=()=>mode==='front'?currentTank():parent();
  const picker=find('.aq-stock select');
  const fishModels=createFishLibrary(),loading=new Set(),failed=new Set();
  let selection=0;
  // Show the hall immediately. A completed request can only redraw the
  // current layout, never restore an old placement or change inventory.
  async function displayResident(name){
    loading.add(name);failed.delete(name);
    try{
      await fishModels.load(name);
    }catch{
      if(disposed)return;
      failed.add(name);
    }finally{loading.delete(name);}
    if(disposed||!stocked(layout).some(f=>f.name===name))return;
    if(failed.has(name))say(name+'加载失败，选中鱼缸后可重试。');
    else layoutDirty=planDirty=true;
    const tank=currentTank();
    if(tank?.resident?.name===name)showStock(tank,habitat(tank));
  }
  function showStock(t,pool){
    const ref=t.resident;
    const taken=new Set(estate.plots.flatMap((plot,i)=>stocked(i===estate.active?layout:plot).map(f=>f.id)));
    const choices=store.stock().filter(f=>!taken.has(f.id));
    const spec=ref&&residents[ref.name];
    find('.aq-stock small').textContent=ref?'1 / 1':'0 / 1';
    picker.hidden=!!ref||!choices.length;
    picker.replaceChildren(new Option('从仓库放入鱼只…',''),...choices.map(f=>new Option(
      f.name+' · 箱 '+(f.box+1)+' · '+(f.x+1)+','+(f.y+1)+(f.giftOrigin?' · 赠礼':''),f.id)));
    find('.aq-specimen').hidden=!ref;
    find('.aq-stock nav').hidden=!ref;
    if(ref){
      const image=find('.aq-specimen img'),url=assetUrl('fish-images/thumbnails/cutouts/'+spec.image+'.webp');
      if(image.getAttribute('src')!==url)image.src=url;
      find('.aq-specimen b').textContent=ref.name;
      find('.aq-specimen span').textContent=Math.round(spec.length*100)+' cm · '+spec.layer;
      btn('watch').textContent=view.follow&&mode==='front'?'查看全缸':'观察游姿';
    }
    const error=pool?.error;
    if(ref&&!fishModels.has(ref.name)){
      const retry=failed.has(ref.name);
      btn('watch').textContent=retry?'重新加载':'模型加载中…';
      btn('watch').disabled=!retry;
      find('.aq-stock p').textContent=retry?'加载失败，鱼仍保留在缸中。':'正在加载'+ref.name+'…';
      return;
    }
    btn('watch').disabled=!!error;
    find('.aq-stock p').textContent=error||(ref?'保存后生效，取出时归还仓库。':
      choices.length?'每缸一条，保存后从仓库移入。':'请先在仓库存入可饲养的鱼。支持'+Object.keys(residents).join('、')+'。');
  }
  function showWater(t){
    const s=tanks[t.type];
    water.value=t.fill;
    const text=t.fill+'% · '+Number((s.height*t.fill).toFixed(1))+' cm';
    water.setAttribute('aria-valuetext',text);
    find('.aq-water b').textContent=s.name+'水位';
    find('.aq-water span').textContent=text;
    const bed=bedValues(t),cm=s.height*t.fill;
    find('.aq-low').textContent=+water.min>0?'最低 '+water.min+'%':'空缸';
    find('.aq-datum').textContent=t.resident&&t.fill===+water.min?'取出鱼后可排空':!cm?'已排空':cm<=Math.min(...bed)?'水位未超过底砂':
      cm<Math.max(...bed)?'部分底砂露出水面':'从缸底量起';
    btn('waterView').hidden=!!parent()||mode!=='edit';
  }
  const grid=()=>parent() ? .05 : .1;
  const frame=()=>({layout:structuredClone(layout),tankId,selectedId});
  function record(old){
    layoutDirty=true;
    if(JSON.stringify(old.layout)===JSON.stringify(layout))return;
    history.push(old);if(history.length>40)history.shift();future.length=0;
  }
  function restore(from,to){
    if(!from.length)return;
    message.hidden=true;
    to.push(frame());
    ({layout,tankId,selectedId}=from.pop());layoutDirty=true;fit();refresh();
  }
  function say(text){
    clearTimeout(notice);message.textContent=text;message.hidden=false;
    notice=setTimeout(()=>{message.hidden=true;},3200);
  }
  function close(error){
    if(disposed)return;
    disposed=true;clearTimeout(notice);cancelAnimationFrame(request);events.abort();furnitureUI.stop();
    try{gallery?.dispose();}finally{el.remove();onExit(error);}
  }
  function resetInput(){
    keys.clear();resetLook();last=0;canvas.removeAttribute('data-target');
    const old=drag?.old??rotation;
    drag=rotation=activeSlider=null;
    if(old){layout=old.layout;layoutDirty=true;refresh();}
  }
  function draw(){
    if(layoutDirty){
      for(const {name} of stocked(layout)){
        if(!fishModels.has(name)&&!loading.has(name)&&!failed.has(name))void displayResident(name);
      }
      gallery.apply(layout);layoutDirty=false;
    }
    gallery.render(p,mode,viewTank(),scale,time,view,sculpting()?brush:null);
  }
  function placementError(o){
    const items=list(),tank=parent();
    let error=problem(o,items,tank,layout.mask);
    if(o.type==='partition'&&!error){
      for(const art of items){
        if(wallItem(art)&&(error=problem(art,items,null,layout.mask)))return error;
      }
    }
    // At most two dependent levels, even during a pointer gesture.
    for(let i=0;tank&&!error&&i<2;i++){
      o=occupant(o,items);
      if(!o)break;
      error=problem(o,items,tank);
    }
    return error;
  }
  function update(){
    const o=selected(),inside=parent(),edit=mode==='edit';
    const problemText=o?placementError(o):'';
    const tip=find('.aq-tip');
    tip.classList.toggle('invalid',!!problemText);
    tip.textContent=problemText?problemText+' · 松开撤回':edit&&wallItem(o)?'拖向任意墙面  ·  滑杆调节挂高':edit?'拖动放置 · Q/E 旋转 · 滚轮缩放 · 右键平移 · 0 复位':
      mode==='front'?'正面预览  ·  Esc 继续布置':'步行预览  ·  Esc 继续布置';
    if(edit&&!problemText&&o?.type==='partition'&&joinWalls.checked){
      tip.textContent=drag?.joined?'已对齐墙端 · 松开拼接':'拖近墙端自动拼接 · Alt 自由放置 · 选择墙饰可直接挂上';
    }
    if(o){
      if(isStone(o)){
        const pile=stonePile(o,list());
        find('.aq-stack strong').textContent='叠石 · 第 '+(pile.indexOf(o)+1)+' / '+pile.length+' 层';
        btn('layer').disabled=pile.length===1;
      }
      if(wallItem(o)){
        mount.value=Math.round(o.y*100);
        find('.aq-mount span').textContent=mount.value+' cm';
      }
      const degrees=Math.round(o.yaw*180/Math.PI);
      slider.value=((degrees+540)%360)-180;
      if(inside||showpieces[o.type]){
        sizeSlider.max=inside?100:exhibitLimit(o.type,layout.mask);
        sizeSlider.value=Math.round((o.scale??1)*100);
        const spec=decorTiers[showpieces[o.type]?.tier??o.tier];
        find('.aq-size b').textContent=spec?.label??'原尺寸';
        find('.aq-size span').textContent=sizeSlider.value+'%'+(spec?' · '+lengthLabel(spec.span*sizeSlider.value/100):'');
      }
      const fmt=n=>(Math.round(n*100)/100).toFixed(2);
      find('output').textContent=fmt(o.x)+' / '+fmt(o.z)+' m  ·  '+slider.value+'°';
    }
    if(sculpting())tip.textContent='左键绘制 · 右键平移 · 滚轮缩放 · Ctrl + Z 撤销';
    if(seatMode&&!problemText)tip.textContent=(isStone(o)?'从目录选择比顶层石头小的造景':'从目录选择海葵')+' · 再点一次取消';
    // Dragging and range inputs may report several positions before a paint.
    // Only build the SVG for the last one, alongside the matching 3D frame.
    guideError=problemText;guidesDirty=edit&&!sculpting();
    if(!guidesDirty)find('.aq-guides').replaceChildren();
    if(edit)planDirty=true;
    else draw();
  }
  function resize(){
    if(mode!=='edit')gallery.resize();
    const inside=viewTank(),s=inside?sizes[inside.type]:plot(layout.mask);
    view.tilt=sculpting()&&tilted ? .62 : 0;
    const vertical=mode==='front'?STAND+s.height+.06+s.depth*.125:
      view.tilt?s.depth*Math.cos(view.tilt)+s.height*Math.sin(view.tilt):s.depth;
    scale=Math.min(canvas.clientWidth/(s.width*1.15),canvas.clientHeight/(vertical*1.18));
    if(mode==='edit')scale*=view.zoom;
    update();
  }
  function zones(t){
    const values=t.sculpt?resizeBed(t,t):bedValues(t),{cols}=bedGrid(t);
    sand.max=sandLimit(sizes[t.type]);
    for(const button of panel.querySelectorAll('[data-brush]'))button.setAttribute('aria-pressed',String(button.dataset.brush===tool));
    radius.nextElementSibling.textContent=lengthLabel(brushRadius());
    strength.nextElementSibling.textContent=strength.value+'%';
    btn('tilt').textContent=tilted?'切换俯视':'切换斜视';
    if(zone>=values.length)zone=-1;
    sand.value=zone===-1?values.reduce((a,b)=>a+b,0)/values.length:values[zone];
    find('.aq-sand span').textContent=zone===-1&&new Set(values).size>1?'分区':sand.value+' cm';
    const grid=find('.aq-zones');
    grid.style.setProperty('--cols',cols);
    if(grid.children.length!==values.length){
      grid.innerHTML=values.map((_,i)=>'<button data-zone="'+i+'"></button>').join('');
    }
    values.forEach((v,i)=>{
      const cell=grid.children[i];
      if(cell.textContent!==String(v))cell.textContent=v;
      cell.style.setProperty('--depth',String(v/sand.max));
      cell.setAttribute('aria-pressed',String(i===zone));
    });
    btn('allSand').setAttribute('aria-pressed',String(zone===-1));
  }
  function showTab(tab){
    if(visibleTab===tab)return;
    for(const section of panel.querySelectorAll('[data-tab]')){
      const active=section.dataset.tab===tab;
      section.hidden=!active;
      btn(section.dataset.tab).setAttribute('aria-pressed',String(active));
      if(active)loadPreviews(section);
    }
    visibleTab=tab;
  }
  function refresh(){
    selection++;
    btn('save').disabled=false;
    if(seatMode)setSurface('');
    brush=hover=null;
    const area=plot(layout.mask);
    find('header small').textContent=area.width+' × '+area.depth+' 米 · 层高 '+area.height+' 米';
    mount.max=Math.round((area.height-.6)*100);
    btn('land').textContent='地皮 '+(estate.active+1);
    const o=selected(),inside=parent(),edit=mode==='edit',preview=mode==='preview'||mode==='front';
    panel.hidden=mode==='walk';el.classList.toggle('editing',!panel.hidden);
    el.classList.toggle('planning',edit);
    find('.aq-tip').hidden=panel.hidden;
    if(!panel.hidden){
      if(inside&&tankTab==='sand')zones(inside);
      snap.parentElement.hidden=!!sculpting();
      find('h2').textContent=mode==='front'?'正面预览':inside?'缸内造景':'布置展厅';
      btn('up').hidden=!inside;btn('up').disabled=preview;
      btn('preview').textContent=preview?'继续布置':inside?'正面预览':'步行预览';
      btn('undo').disabled=preview||!history.length;btn('redo').disabled=preview||!future.length;
      find('.aq-controls').hidden=!o||preview;
      const tank=currentTank();
      find('.aq-stock').hidden=!tank||mode==='preview'||!!sculpting();
      let pool=tank?.resident?habitat(tank):null;
      // Raising the sand or adding a stone can displace the last deep spot.
      if(pool?.minFill<=100&&tank.fill<pool.minFill){
        tank.fill=pool.minFill;layoutDirty=true;
        say('已为'+tank.resident.name+'将水位调至安全下限 '+tank.fill+'%');
        pool=habitat(tank);
      }
      water.min=pool&&!pool.error?pool.minFill:0;
      if(!find('.aq-stock').hidden)showStock(tank,pool);
      find('.aq-water').hidden=!tank;
      if(tank)showWater(tank);
      find('.aq-hint').hidden=!!o&&!preview;
      find('.aq-hint').textContent=preview?'预览中，布置尚未保存。':'点击选中物件，或从下方添加。';
      if(o){
        find('.aq-stack').hidden=!isStone(o);
        const host=supportOf(o,list()),child=occupant(o,list());
        const canLoad=isStone(o)&&stonePile(o,list()).at(-1)===o;
        find('.aq-support').hidden=!inside||!(canLoad||host||child);
        btn('host').hidden=btn('detach').hidden=!host;
        btn('child').hidden=!child;
        btn('cap').hidden=!canLoad||!!child;
        btn('cap').textContent=isCoral(o)?'顶部添加海葵':'石面添加造景';
        btn('nest').hidden=true;
        btn('seat').hidden=!isCoral(host);
        btn('seat').textContent=o.nest?'移到珊瑚顶':'移入枝间';
        find('.aq-animal').hidden=!isAnemone(o);
        for(const id of ['micro','small'])btn(id).setAttribute('aria-pressed',String(o.tier===id));
        find('.aq-extend').hidden=o.type!=='partition';
        find('.aq-finishes').hidden=o.type!=='partition';
        if(o.type==='partition'){
          find('[data-paint=auto]').textContent='跟随展厅 · '+finishes.wall[layout.wall];
          for(const b of panel.querySelectorAll('[data-paint]')){
            b.setAttribute('aria-pressed',String(b.dataset.paint===(o.finish??'auto')));
          }
        }
        find('.aq-mount').hidden=!wallItem(o);
        find('.aq-wall-side').hidden=!wallItem(o)||!list().some(p=>mountedOn(o,p));
        find('.aq-angle').hidden=wallItem(o);
        find('.aq-size').hidden=!inside&&!showpieces[o.type];
        find('.aq-controls b').textContent=sizes[o.type].name+'  '+String(o.id).padStart(2,'0');
        btn('inside').hidden=find('.aq-type').hidden=!isTank(o);
        if(isTank(o))find('.aq-type select').value=o.type;
      }
      find('.aq-caption').textContent=sculpting()?'砂面上限 · '+sand.max+' cm':
        inside?'造景 · '+list().length+' / '+limits.items:'添加物件 · '+list().length;
      find('.aq-caption').parentElement.hidden=preview;
      find('[data-library=room]').hidden=!!inside||preview;
      find('[data-library=tank]').hidden=!inside||preview;
      if(edit)showTab(inside?tankTab:roomTab);
      for(const button of panel.querySelectorAll('[data-choice]')){
        const {key,choice}=button.dataset;
        button.setAttribute('aria-pressed',String((key==='bed'?inside?.bed:layout[key])===choice));
      }
    }
    resize();
  }
  function focus(){canvas.focus({preventScroll:true});}
  function edit(id=null,inside=null){
    furnitureUI.stop();
    zone=-1;tankTab='ornaments';
    resetInput();fit();mode='edit';tankId=inside;selectedId=id;
    if(parent())chooseTier(sizes[parent().type].width<1?'small':'medium',true);
    refresh();focus();
  }
  function preview(front=false){
    view.follow=false;
    resetInput();
    if(mode==='edit'){
      beforePreview={...p};p=safePosition(p,layout);mode=front||parent()?'front':'preview';
    }else{p=beforePreview;mode='edit';}
    refresh();focus();
  }
  function finish(save){
    resetInput();
    if(save&&!openEntrance(layout)){say('入口被围住了，请先留出通往展厅的走道');return;}
    if(save&&JSON.stringify(layout)!==JSON.stringify(saved)){
      for(const tank of layout.objects)if(tank.resident){
        const {error}=habitat(tank);
        if(error){say(tank.resident.name+' · '+error);return;}
      }
      const next=structuredClone(estate);next.plots[next.active]=structuredClone(layout);
      const result=store.save(next);
      if(!result.ok){say(result.error);return;}
      estate=next;saved=estate.plots[estate.active];say('布置已保存');
    }else{layout=workingLayout(saved);layoutDirty=true;message.hidden=true;}
    if(mode==='preview'||mode==='front')p=beforePreview;
    selectedId=tankId=null;mode='walk';history.length=future.length=0;
    const safe=save?safePosition(p,layout):p;
    if(p!==safe)say('布置已保存，已回到入口的安全位置');
    p=safe;refresh();focus();
  }
  function add(source,exact=false){
    if(isTank(source)&&plot(layout.mask).height<headroom(source.type)){
      say('含底座和缸盖，层高至少需要 '+headroom(source.type)+' 米，请在地皮中调整');return;
    }
    const limit=capacity(layout,parent(),source);
    if(limit){say(limit);return;}
    const area=plot(layout.mask),cx=view.x+(parent()?0:area.x),cz=view.z+(parent()?0:area.z);
    const newExhibit=showpieces[source.type]&&!source.id;
    if(!exact&&view.zoom>1&&!source.id){source.x=cx;source.z=cz;}
    let o;
    if(exact){
      o={...source,id:1};while(list().some(b=>b.id===o.id))o.id++;
      const error=problem(o,list(),parent(),layout.mask);
      if(error){say(error);return;}
    }else if(newExhibit)o=placeExhibit(list(),source,layout.mask);
    else o=freePlace(list(),parent(),source,layout.mask,selected());
    // Keep copies exact. Only new pieces can shrink to fit the current plot or tank.
    if(!o&&parent()&&!source.id){
      for(const scale of [.8,.6,.4]){
        if(scale>=(source.scale??1))continue;
        o=freePlace(list(),parent(),{...source,scale},layout.mask);
        if(o)break;
      }
    }
    if(!o){
      if(wallItem(source)&&selected()?.type==='partition')say('隔墙空间不足，请接长或移开其他物件');
      else if(parent()&&source.tier&&!source.id)say(decorTiers[source.tier].label+'造景缩至 40% 仍放不下，请选更小体型或腾出空间');
      else say(isTank(source)?'需要 '+footprint(tanks[source.type])+' 米的空地，另请留出入口和墙边距离':'没有合适的空位，请先移开其他物件');
      return;
    }
    if(parent()||showpieces[o.type])o.scale??=1;
    if(newExhibit&&o.scale*100<exhibitMax)say('已按层高和可用空间调整至 '+Math.round(o.scale*100)+'%');
    if(parent()&&o.scale<(source.scale??1))say('已按剩余空间缩至 '+Math.round(o.scale*100)+'%');
    if(view.zoom>1&&(Math.abs(o.x-cx)*scale>canvas.clientWidth*.45||Math.abs(o.z-cz)*scale>canvas.clientHeight*.45)){
      view.x+=o.x-cx;view.z+=o.z-cz;clampView();
    }
    const old=frame();list().push(o);selectedId=o.id;
    record(old);refresh();focus();
  }
  function change(values,old=frame()){
    const o=selected();
    if(!o)return;
    Object.assign(o,values);
    if(o.type==='partition')moveWallArt(o,list(),old.layout.objects);
    if(parent())moveWithLoad(o,list());
    let error=placementError(o);
    if(!error&&isTank(o)&&o.items.some(child=>problem(child,o.items,o)))error='造景超出新缸边界，请先移到缸中央';
    if(error){layout=old.layout;layoutDirty=true;say(error);}
    else record(old);
    refresh();
  }
  // Chrome can omit change when a range finishes at its starting value.
  // End the gesture exactly once even when multiple release events arrive.
  function finishSlider(input){
    if(!rotation||activeSlider!==input)return;
    const old=rotation;
    rotation=activeSlider=null;
    if(input===water){record(old);refresh();}
    else change({},old);
  }
  async function chooseFish(id){
    const t=currentTank();
    if(!t||drag||rotation||!['edit','front'].includes(mode))return;
    const token=++selection;
    btn('save').disabled=false;
    let ref;
    if(id){
      const fish=store.stock().find(f=>f.id===id);
      if(!fish||t.resident)return;
      ref={id,name:fish.name};
      const {error}=habitat({...t,resident:ref});
      if(error){picker.value='';say(error);return;}
      if(!fishModels.has(ref.name)){
        btn('save').disabled=true;
        say('正在加载'+ref.name+'…');
        try{await fishModels.load(ref.name);}
        catch{
          if(!disposed&&token===selection){picker.value='';say('模型加载失败，鱼仍在仓库，请重新选择。');}
          return;
        }finally{if(!disposed&&token===selection)btn('save').disabled=false;}
        if(disposed||token!==selection||currentTank()!==t||t.resident||drag||rotation)return;
        failed.delete(ref.name);
      }
    }
    const old=frame();
    if(ref)t.resident=ref;
    else delete t.resident;
    view.follow=false;
    record(old);refresh();focus();
    say(id?'已放入'+t.resident.name+'，保存布置后移出仓库':'保存布置后将鱼放回仓库');
  }
  function select(button){
    if(drag)return;
    if(rotation)finishSlider(activeSlider);
    const {key,choice,action,add:type}=button.dataset,o=selected();
    if(action==='land'){
      furnitureUI.stop();
      resetInput();
      chooseLand(el,estate,store.unlocked,next=>{
        const result=store.save(next);
        if(result.ok){
          estate=next;saved=estate.plots[estate.active];layout=workingLayout(saved);
          layoutDirty=true;p=safePosition(spawn(layout),layout);refresh();say('地皮已保存');
        }
        return result;
      });
      return;
    }
    if(action==='exit')return close();
    if(action==='edit')return edit();
    if(action==='save'||action==='cancel')return finish(action==='save');
    if(action==='preview')return preview();
    if(action==='returnFish')return chooseFish('');
    if(action==='watch'){
      const t=currentTank();
      if(t?.resident&&!fishModels.has(t.resident.name)){
        void displayResident(t.resident.name);showStock(t,habitat(t));return;
      }
      message.hidden=true;
      if(mode==='edit')preview(true);
      view.follow=!view.follow;refresh();focus();return;
    }
    if(mode!=='edit')return;
    if(button.dataset.tier&&parent())return chooseTier(button.dataset.tier);
    if(sculpting()&&button.dataset.brush){tool=button.dataset.brush;zones(parent());focus();return;}
    if(sculpting()&&action==='tilt'){tilted=!tilted;fit();refresh();focus();return;}
    if(action==='waterView'&&isTank(o))return preview(true);
    // The gallery, camera and selection don't change with a catalogue tab.
    if(['furniture','walls','styles'].includes(action)){roomTab=action;showTab(action);return;}
    if(['sand','ornaments'].includes(action)){
      if(tankTab===action)return;
      tankTab=action;selectedId=null;refresh();return;
    }
    if(button.dataset.zone!==undefined||action==='allSand'){
      zone=Number(button.dataset.zone??-1);zones(parent());return;
    }
    if(action==='undo')return restore(history,future);
    if(action==='redo')return restore(future,history);
    if(action==='inside'&&isTank(o))return edit(null,o.id);
    if(action==='up')return edit(tankId);
    if(parent()&&o){
      const host=supportOf(o,list()),child=occupant(o,list());
      if(action==='remove'&&child)return say('请先移开上层造景');
      if(action==='host'||action==='child'){
        selectedId=(action==='host'?host:child)?.id;refresh();focus();return;
      }
      if(action==='cap'||action==='nest'){
        setSurface(seatMode===action?'':action,o);
        if(seatMode)find(coralTier?'[data-add=bubbleTip]':'.aq-tiers').scrollIntoView({block:'nearest'});
        update();return;
      }
      if(action==='seat'&&isCoral(host)){
        const old=frame();mountItem(o,host,!o.nest);return change({},old);
      }
      if(action==='detach'&&host){
        const free=freePlace(list().filter(b=>b!==o&&b!==child),parent(),o);
        if(!free)return say('砂面上没有足够的空间');
        const old=frame();mountItem(o,null);
        return change({x:free.x,z:free.z},old);
      }
      if(isAnemone(o)&&['micro','small'].includes(action))return change({tier:action});
    }
    if(isStone(o)){
      const pile=stonePile(o,list());
      if(action==='layer'){
        selectedId=pile[(pile.indexOf(o)+pile.length-1)%pile.length].id;refresh();focus();return;
      }
      if(button.dataset.stack){
        const top=pile.at(-1);
        return add({...top,type:button.dataset.stack,yaw:(top.yaw+.72)%(Math.PI*2)},true);
      }
    }
    if(o?.type==='partition'&&(action==='extendLeft'||action==='extendRight')){
      return add(nextPartition(o,action==='extendLeft'?-1:1,list()),true);
    }
    if(action==='copy'&&o){
      const {resident,...copy}=o;
      return add(copy);
    }
    if(action==='flipArt'&&wallItem(o)){
      const gap=sizes.partition.depth+sizes[o.type].depth;
      return change({x:o.x-gap*Math.sin(o.yaw),z:o.z-gap*Math.cos(o.yaw),yaw:o.yaw+(o.yaw>0?-Math.PI:Math.PI)});
    }
    if(action==='remove'&&o?.type==='partition'&&list().some(art=>mountedOn(art,o))){
      return say('请先移走这段隔墙上的墙饰');
    }
    if(type){
      const size=suggestReef&&parent()&&Object.hasOwn(reefLife,type)?reefSize(parent(),type):{tier};
      if(isAnemone({type}))size.tier=coralTier??anemoneTier(size.tier);
      if(parent()&&seatMode&&o){
        const item={type,...size,yaw:0};
        if(isStone(item))return say('请用「叠石」栏添加石头');
        if(coralTier&&shape(item).width>coralCapacity(o)){
          const scale=Math.floor(coralCapacity(o)/shape(item).width*100+1e-7);
          if(scale>=40){item.scale=scale/100;say('海葵已按珊瑚空间缩至 '+scale+'%');}
        }
        mountItem(item,o,seatMode==='nest');
        return add(item,true);
      }
      return add({type,x:0,z:0,yaw:0,...(parent()?size:Object.hasOwn(tanks,type)?{bed:'sand',fill:100,items:[]}:{})});
    }
    if(o&&!wallItem(o)&&(action==='left'||action==='right'))return change({yaw:(o.yaw+(action==='left'?1:-1)*Math.PI/12)%(2*Math.PI)});
    const old=frame();
    if(o?.type==='partition'&&button.dataset.paint){
      const id=button.dataset.paint;
      if(id==='auto')delete o.finish;
      else if(Object.hasOwn(finishes.wall,id))o.finish=id;
    }else if(action==='remove'&&o){list().splice(list().indexOf(o),1);selectedId=null;}
    else if(key)(key==='bed'?parent():layout)[key]=choice;
    else return;
    record(old);refresh();focus();
  }
  function step(now){
    if(disposed)return;
    request=requestAnimationFrame(step);
    // Coalesce rapid edits and never redraw an unchanged top-down plan.
    // First-person and front previews retain their normal animation clock.
    if(mode==='edit'){
      last=now;
      if(document.hidden)return;
      // Coalesce pointer reports. A high-polling-rate mouse must not deposit more sand.
      if(drag?.painting&&(drag.pending||now-drag.tick>=32))paintPending(performance.now());
      else if(hover&&sculpting()){brush=brushAt(hover);hover=null;}
      if(!planDirty||document.hidden)return;
      planDirty=false;
      gallery.resize();
      if(guidesDirty){
        guidesDirty=false;
        drawGuides(find('.aq-guides'),plot(layout.mask),parent(),list(),selected(),p,scale,
          canvas.clientWidth,canvas.clientHeight,guideError,snap.checked?grid():0,view);
      }
      draw();return;
    }
    if(now+.1<next||document.hidden)return;
    next=nextFrameTime(now,next,settings.maxFps);
    const dt=last?Math.min((now-last)/1000,.1):0;last=now;time+=dt;
    if(mode==='walk'||mode==='preview'){
      const pressed=(...codes)=>Number(codes.some(k=>keys.has(k)));
      turnView(dt,pressed('ArrowLeft')-pressed('ArrowRight'));
      if(!furnitureUI.locked)walk(p,pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown'),pressed('KeyD')-pressed('KeyA'),dt,layout);
    }
    draw();
  }
  function pointer(e){
    const b=canvas.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,z=e.clientY-b.top-b.height/2;
    if(mode!=='edit')return {id:gallery.pick(2*x/b.width,-2*z/b.height)};
    const area=plot(layout.mask);
    const X=x/scale+view.x+(parent()?0:area.x),Z=z/scale+view.z+(parent()?0:area.z);
    const core=parent()&&list().slice().reverse().filter(o=>contains(footprintOf(o),X,Z))
      .sort((a,b)=>shape(footprintOf(a)).width-shape(footprintOf(b)).width)[0];
    const current=selected();
    if(parent()&&current&&core?.support===current.id)return {x:X,z:Z,id:current.id};
    if(isStone(current)&&isStone(core)&&current.x===core.x&&current.z===core.z)return {x:X,z:Z,id:current.id};
    const hit=core??list().find(o=>contains(o,X,Z))??list().find(o=>wallItem(o)&&contains(o,X,Z+.05));
    return {x:X,z:Z,id:hit?.id??null};
  }
  function brushAt(e){
    const b=canvas.getBoundingClientRect();
    const point=gallery.sandPoint(parent(),2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height);
    planDirty=true;
    if(!point)return null;
    const s=sizes[parent().type];
    find('.aq-tip').textContent='砂高 '+lengthLabel(sandHeight(parent(),point.x/s.width,point.z/s.depth))+'   ·   右键平移   ·   滚轮缩放   ·   Ctrl + Z 撤销';
    return {...point,radius:brushRadius(),tool};
  }
  function stroke(point,seconds){
    const t=parent(),s=sizes[t.type],last=drag.point??point;
    const distance=Math.hypot(last.x-point.x,last.z-point.z);
    const n=Math.min(32,Math.max(1,Math.ceil(distance/(.35*point.radius))));
    const rate=tool==='smooth'?55:sandLimit(s)*.67;
    const amount=rate*strength.value/100*Math.max(seconds,.075*distance/point.radius)/n;
    for(let i=1;i<=n;i++){
      const x=last.x+(point.x-last.x)*i/n,z=last.z+(point.z-last.z)*i/n;
      brushSand(t,s,tool,x,z,point.radius,amount);
    }
    drag.point=point;layoutDirty=planDirty=true;
    find('.aq-tip').textContent='砂高 '+lengthLabel(sandHeight(t,point.x/s.width,point.z/s.depth))+'   ·   松开完成   ·   Esc 取消';
  }
  function paintPending(now){
    if(drag.pending){brush=brushAt(drag.pending);drag.pending=null;}
    if(brush)stroke(brush,Math.min(.12,(now-drag.tick)/1000));
    else drag.point=null;
    drag.tick=now;
  }
  function finishSand(old){
    const t=parent();
    if(t.items.some(o=>problem(o,t.items,t))){
      layout=old.layout;layoutDirty=true;say('造景重叠或超过缸盖，已撤回这次调整');
    }else record(old);
    refresh();
  }
  function move(e){
    if(!drag){
      if(sculpting()){hover=e;return;}
      if(mode==='walk'||mode==='edit')canvas.dataset.target=!furnitureUI.locked&&pointer(e).id!==null?'active':'';
      return;
    }
    if(drag.id!==e.pointerId)return;
    if(drag.painting){
      if(e.clientX!==drag.x||e.clientY!==drag.y){
        drag.pending=e;drag.x=e.clientX;drag.y=e.clientY;
      }
      if(e.type==='pointerup'&&drag.pending)paintPending(performance.now());
      return;
    }
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>3)drag.moved=true;
    if(!drag.moved)return;
    if(drag.pan){
      view.x=drag.pan.x-dx/scale;view.z=drag.pan.z-dy/scale/Math.cos(view.tilt);clampView();update();
    }else if(drag.old){
      layoutDirty=true;
      const round=n=>snap.checked?Math.round(n/grid())*grid():n;
      const x=round(drag.ox+dx/scale),z=round(drag.oz+dy/scale);
      Object.assign(selected(),wallItem(selected())?wallPose(selected(),x,z,layout.mask,list()):{x,z});
      if(selected().type==='partition'){
        const wall=selected();
        wall.yaw=drag.yaw;
        const joint=joinWalls.checked&&!e.altKey&&snapPartition(wall,list(),layout.mask);
        drag.joined=!!joint;
        if(joint)Object.assign(wall,joint);
        moveWallArt(wall,list(),drag.old.layout.objects);
      }
      if(isStone(selected())){
        const o=selected(),items=list();
        const target=items.find(b=>b!==o&&isStone(b)&&Math.hypot(b.x-x,b.z-z)<shape(b).width*.36);
        if(target){
          o.x=target.x;o.z=target.z;
          if(o.x!==drag.ox||o.z!==drag.oz){
            items.splice(items.indexOf(o),1);items.push(o);
          }
        }
      }
      if(parent()){
        const o=selected(),items=list();
        if(!isStone(o)){
          const near=b=>b!==o&&Math.hypot(b.x-x,b.z-z)<shape(b).width*.33;
          const host=items.findLast(b=>isStone(b)&&near(b));
          mountItem(o,host);
        }
        moveWithLoad(o,items);
      }
      update();
    }else{
      yawLeft-=(dx-drag.dx)*.004;
      pitchLeft=Math.max(-1.4,Math.min(1.4,p.pitch+pitchLeft-(dy-drag.dy)*.004))-p.pitch;
      drag.dx=dx;drag.dy=dy;
    }
  }
  function keydown(e){
    if(e.target===picker)return;
    if(document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){
      e.preventDefault();
      if(e.repeat)return;
      if(drag||rotation)return resetInput();
      if(seatMode){setSurface('');update();return;}
      if(furnitureUI.active){furnitureUI.clear();focus();return;}
      if(mode==='walk')return close();
      if(mode!=='edit')return preview();
      if(parent())return edit(tankId);
      return finish(false);
    }
    if(furnitureUI.active&&e.code==='KeyE'&&!e.repeat&&!furnitureUI.locked){find('[data-use]').click();return;}
    if(e.target===water)return;
    if(mode==='edit'){
      if(drag||rotation||e.target.matches?.('select,input'))return;
      if(e.code==='Digit0'||e.code==='Numpad0'){fit();resize();return;}
      if(e.ctrlKey||e.metaKey){
        if(e.code==='KeyZ'){e.preventDefault();select(btn(e.shiftKey?'redo':'undo'));}
        if(e.code==='KeyD'){e.preventDefault();select(btn('copy'));}
        return;
      }
      const command={KeyQ:'left',KeyE:'right',Delete:'remove'}[e.code];
      if(command){e.preventDefault();select(btn(command));return;}
      const o=selected(),dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[e.code];
      if(o&&dir){
        e.preventDefault();const delta=snap.checked?grid():e.shiftKey ? .1 : .01;
        const x=o.x+dir[0]*delta,z=o.z+dir[1]*delta;
        change(wallItem(o)?wallPose(o,x,z,layout.mask,list()):{x,z});
      }
      return;
    }
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault();
      if(furnitureUI.active&&!['ArrowLeft','ArrowRight'].includes(e.code)){furnitureUI.clear();focus();}
      keys.add(e.code);
    }
  }
  document.body.append(el);
  try{
    gallery=createGallery(canvas,settings,fishModels);refresh();
    on(el,'click',e=>{const button=e.target.closest('button');if(button)select(button);});
    on(picker,'change',()=>chooseFish(picker.value));
    on(find('.aq-type select'),'change',e=>{
      const type=e.target.value,old=selected();
      if(Math.max(...bedValues(old))>sandLimit(sizes[type])){
        e.target.value=old.type;say('砂面超过新缸高度上限，请先降低底砂');return;
      }
      change(old.sculpt?{type,sculpt:sampleSand({type},old)}:old.levels?{type,levels:resizeBed({type},old)}:{type});focus();
    });
    on(sand,'input',()=>{find('.aq-sand span').textContent=sand.value+' cm';});
    for(const input of [radius,strength])on(input,'input',()=>zones(parent()));
    on(sand,'change',()=>{
      const t=parent(),old=frame();
      if(!t)return;
      setZone(t,sizes[t.type],zone,Number(sand.value));finishSand(old);
    });
    on(snap,'change',()=>{say(snap.checked?'已开启吸附 · '+(grid()*100)+' cm':'已关闭吸附');update();focus();});
    on(joinWalls,'change',()=>{update();focus();});
    for(const input of [slider,sizeSlider,mount,water]){
      on(input,'input',()=>{
        const target=input===water?currentTank():selected();
        if(!target||drag)return;
        rotation??=frame();
        activeSlider=input;layoutDirty=true;
        if(input===water){
          target.fill=Math.max(+water.min,+water.value);showWater(target);
          if(mode==='edit')planDirty=true;
          else draw();
          return;
        }
        if(input===slider)target.yaw=+slider.value*Math.PI/180;
        else if(input===mount)target.y=+mount.value/100;
        else target.scale=+sizeSlider.value/100;
        if(target.type==='partition')moveWallArt(target,list(),rotation.layout.objects);
        update();
      });
      for(const event of ['change','pointerup','lostpointercapture','blur']){
        on(input,event,()=>finishSlider(input));
      }
      on(input,'pointercancel',()=>{if(activeSlider===input)resetInput();});
    }
    on(window,'keydown',keydown);
    on(window,'keyup',e=>keys.delete(e.code));
    on(window,'blur',resetInput);on(document,'visibilitychange',resetInput);
    on(window,'resize',()=>{resetInput();resize();});
    on(canvas,'contextmenu',e=>{if(mode==='edit')e.preventDefault();});
    on(canvas,'wheel',e=>{
      if(furnitureUI.locked&&p.zoom&&!e.ctrlKey){
        e.preventDefault();p.zoom=Math.max(p.inspect ? .6 : 1.5,Math.min(p.inspect?2.5:6,p.zoom*Math.pow(1.15,-Math.sign(e.deltaY))));return;
      }
      if(mode!=='edit'||drag||rotation||e.ctrlKey)return;
      e.preventDefault();
      const b=canvas.getBoundingClientRect(),old=view.zoom;
      view.zoom=Math.max(1,Math.min(Math.max(4,500*old/scale),old*Math.pow(1.32,-Math.sign(e.deltaY))));
      const k=(1-old/view.zoom)/scale;
      view.x+=(e.clientX-b.left-b.width/2)*k;view.z+=(e.clientY-b.top-b.height/2)*k/Math.cos(view.tilt);
      brush=null;
      if(view.zoom===1)fit();
      clampView();resize();
    });
    on(canvas,'pointerdown',e=>{
      const pan=mode==='edit'&&e.button===2;
      if(mode==='front'||(!pan&&e.button!==0)||drag||rotation)return;
      focus();
      hover=null;
      if(pan){brush=null;drag={pan:{...view}};}
      else if(sculpting()){
        brush=brushAt(e);if(!brush)return;
        drag={painting:true,old:frame(),tick:performance.now()};stroke(brush,.12);
      }
      else if(mode==='edit'){
        selectedId=pointer(e).id;refresh();
        const o=selected();if(!o)return;
        drag={old:frame(),ox:o.x,oz:o.z,yaw:o.yaw,support:o.support,nest:o.nest};
      }else drag={dx:0,dy:0};
      canvas.setPointerCapture(e.pointerId);
      Object.assign(drag,{id:e.pointerId,x:e.clientX,y:e.clientY,moved:false});
    });
    on(canvas,'pointermove',move);
    on(canvas,'pointerleave',()=>{hover=null;if(brush&&!drag){brush=null;planDirty=true;}});
    on(canvas,'pointerup',e=>{
      if(drag?.id!==e.pointerId)return;
      move(e);const {old,moved,painting}=drag;drag=null;
      if(painting)return finishSand(old);
      if(old){if(moved)change({},old);return;}
      if(moved){if(mode!=='edit')draw();return;}
      if(mode!=='walk'||furnitureUI.locked)return;
      const {id}=pointer(e);
      if(id==='exit')close();
      else furnitureUI.offer(layout.objects.find(o=>o.id===id));
    });
    for(const event of ['lostpointercapture','pointercancel']){
      on(canvas,event,e=>{if(drag?.id===e.pointerId)resetInput();});
    }
    on(canvas,'webglcontextlost',()=>close('水族馆画面已中断，请重新进入。'));
    on(window,'pagehide',()=>close());
    focus();request=requestAnimationFrame(step);
  }catch(error){
    events.abort();disposed=true;gallery?.dispose();fishModels.dispose();el.remove();throw error;
  }
  return {close,snapshot:()=>({position:{...p},interaction:furnitureUI.state(),mode,tankId,selectedId,scale,active:estate.active,count:estate.plots.length,unlocked:store.unlocked,layout:structuredClone(layout)})};
}
