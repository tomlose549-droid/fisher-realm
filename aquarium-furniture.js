// Interactions only live for this visit. They never write the saved layout.
const actions={
  whaleSong:'环看鲸雕',clipper:'环看帆船',mapleGarden:'赏枫',orrery:'细看星仪',pearlShell:'赏珠',seaNettle:'细看琉璃',
  bench:'坐下',lounge:'坐下',lantern:'开灯',radio:'播放海浪声',telescope:'使用望远镜',
  bookcase:'翻阅造景手册',pot:'环看盆栽',porcelain:'细看插花',bonsai:'赏盆景',tea:'细看茶具'
};
const pages=[
  ['砂坡','用大笔刷打底，在缸后侧堆出缓坡，留出前方的浅滩。切到俯视后，用小笔刷挖出弯曲的砂沟。'],
  ['层次','将高草放在后景，前景选微型苔石或扇贝壳。在石拱门下放一块小苔石，试试从正面看过去。'],
  ['光线','切换月光或暮紫，再打开落地灯。把单椅正面朝向鱼缸，坐下检查眼前的水位与造景。']
];

// A short, filtered noise loop with a slow swell. No external audio requests.
function surf(){
  const ctx=new AudioContext();
  try{
    const buffer=ctx.createBuffer(1,ctx.sampleRate*8,ctx.sampleRate),samples=buffer.getChannelData(0);
    let seed=1413,low=0;
    for(let i=0;i<samples.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      low=.91*low+.09*(seed/2147483648-1);
      samples[i]=low*(.12+.42*Math.sin(Math.PI*i/samples.length)**2);
    }
    const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;
    source.connect(ctx.destination);source.start();return ctx;
  }catch(error){void ctx.close();throw error;}
}

export function furnitureControls(el,{name,pose,view,edit,light,say,focus}){
  const bar=document.createElement('section');
  bar.className='aq-interact';bar.hidden=true;
  bar.innerHTML='<b></b><p hidden></p><div><button data-use></button><button data-rearrange>布置</button><button data-dismiss>关闭</button></div>';
  el.append(bar);
  const find=s=>bar.querySelector(s),primary=find('[data-use]'),arrange=find('[data-rearrange]'),dismiss=find('[data-dismiss]');
  let target,standing,page,radio,lamp,audio;
  function label(){
    if(target.type==='lantern'&&lamp===target.id)return '关灯';
    if(target.type==='radio'&&radio===target.id)return '关闭海浪声';
    return actions[target.type];
  }
  function clear(){
    if(standing)view(standing);
    standing=target=null;bar.hidden=true;
    el.classList.remove('using','magnifying');
  }
  function stop(){
    clear();light(null);lamp=radio=null;
    if(audio){void audio.close();audio=null;}
  }
  function offer(o){
    if(standing)return;
    clear();
    if(!o)return;
    if(!actions[o.type]){edit(o.id);return;}
    target=o;bar.hidden=false;el.classList.add('using');
    find('b').textContent=name(o);find('p').hidden=true;
    primary.hidden=arrange.hidden=false;
    primary.textContent=label();dismiss.textContent='关闭';
  }
  function read(){
    const [heading,copy]=pages[page];
    find('b').textContent='造景手册 · '+heading+'  '+(page+1)+' / '+pages.length;
    find('p').textContent=copy;find('p').hidden=false;
    primary.textContent=page===pages.length-1?'回到首页':'下一页';
  }
  primary.onclick=()=>{
    const o=target;
    if(!o)return;
    focus();
    if(o.type==='lantern'){
      lamp=lamp===o.id?null:o.id;light(lamp);primary.textContent=label();return;
    }
    if(o.type==='radio'){
      if(audio){void audio.close();audio=null;}
      if(radio===o.id)radio=null;
      else{
        try{audio=surf();radio=o.id;}
        catch{radio=null;say('当前浏览器无法播放海浪声');}
      }
      primary.textContent=label();return;
    }
    if(o.type==='bookcase'){
      page=find('p').hidden?0:(page+1)%pages.length;read();return;
    }
    standing={...pose()};
    primary.hidden=arrange.hidden=true;
    const {x,z,yaw}=o;
    if(o.type==='bench'||o.type==='lounge'){
      const front=Math.cos(standing.yaw-yaw)<0;
      view({x,z,eye:o.type==='bench'?1.14:1.17,yaw:yaw+(o.type==='lounge'||front?Math.PI:0),pitch:-.08});
      find('b').textContent='已入座 · 拖动环顾';dismiss.textContent='起身';
    }else if(o.type==='telescope'){
      view({x,z,eye:1.64,yaw:yaw-Math.PI/2,pitch:-.06,zoom:2.5});
      el.classList.add('magnifying');
      find('b').textContent='望远镜 · 拖动转向，滚轮变焦';dismiss.textContent='放下';
    }else{
      view({x,z,yaw,pitch:-.27,inspect:o.id,zoom:1});
      find('b').textContent=name(o)+' · 拖动环看，滚轮缩放';dismiss.textContent='返回';
    }
  };
  arrange.onclick=()=>edit(target.id);
  dismiss.onclick=()=>{clear();focus();};
  return {offer,clear,stop,get active(){return !!target;},get locked(){return !!standing;},
    state:()=>({target:target?.id,seated:!!standing&&['lounge','bench'].includes(target?.type),lamp,radio})};
}
