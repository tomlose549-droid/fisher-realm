import {FISH_DATA,DEFAULT_CATCH_COLOR} from './fish-data.js';
import {getMapEncounterTable} from './map-registry.js';
import {FISHING} from './fishing-rules.js';

const colors={'#d3d3d3':'浅灰色','#808080':'灰色','#008000':'绿色','#90ee90':'浅绿色','#ffffff':'白色','#0000ff':'蓝色','#4c9fff':'蓝色','#301934':'深紫色','#40e0d0':'青绿色','#4b0082':'紫罗兰色','#00008b':'靛蓝色','#ff3898':'粉色','#ffff00':'黄色','#ffa500':'橙色','#ff0000':'红色','#8b0000':'深红色'};
const colorText=value=>colors[value.toLowerCase()]??value;

// Pure formatting makes additions and tuning use the same data as the game.
export function buildFishHelp(entries=FISH_DATA,encounters=getMapEncounterTable()){
  const count=entries.length;
  const summary=count?`目前有${count}种鱼：${entries.map(f=>f.name).join('、')}。普通抛竿按当前地图的鱼池独立随机遇鱼。错过咬钩、拉鱼或抄网失败时，淡水鱼中，黄色及以上的鱼，以及图鉴未解锁的深紫色及以上的鱼，有22%概率在四周徘徊。海鱼只有黄色及以上才有40%概率徘徊，低于黄色即使图鉴未解锁也不会徘徊。本次留在钓点期间，接下来六竿的重遇概率依次为60%、50%、40%、30%、20%、10%。重遇时鱼恢复全部耐力，徘徊结束。无论是否钓获，下次抽到同品质或更高品质的鱼时，都会从当前地图全鱼池重抽一次，可能抽到更低品质。`:'目前暂无鱼种。';
  const profiles=entries.map(f=>{
    const s=f.struggle,times=s.durations??[s.firstDuration,s.secondDuration];
    const angle=s.minAngle===s.maxAngle?`${s.minAngle}°`:`${s.minAngle}°–${s.maxAngle}°`;
    const movement=times.length===1?`游动${times[0]}秒，轮内不换边。`:`依次交替游动${times.join('、')}秒，共${times.length}段；每次换边重新随机角度。`;
    const pause=times.length>1&&s.switchPause>0?`换边前停顿${s.switchPause}秒，最后一段结束后直接休息。`:'';
    const probability=encounters.probabilityFor(f.id);
    const probabilityText=f.commandOnly?'暂未开放自然钓获':probability===null?'未配置（需先确认分配）':Number(probability.toFixed(4))+'%';
    return {id:f.id,name:f.name,quality:f.quality,probability,probabilityText,catchColor:f.catchColor??DEFAULT_CATCH_COLOR,inventoryColor:f.inventory.color,lines:[
      `力量：挣扎中收线时，每${f.strength.interval}秒降低${f.strength.amount}点线韧性。休息：每轮${f.restDuration}秒。速度：挣扎时每秒${f.speed}米。耐力：${f.stamina}。`,
      `挣扎：每轮随机先左或右，从横向朝本轮正前方转${angle}，${movement}${pause}全部挣扎结束后休息${f.restDuration}秒。`,
      `特殊属性：${f.specials.length?f.specials.join('；'):'无'}。背包：高${f.inventory.h}格×宽${f.inventory.w}格，不支持旋转。`,
      `当前地图遇鱼概率：${probabilityText}。${f.seaFish?`海鱼，超过${FISHING.seaMaxDistance}米时逃脱。`:''}`,
      `钓获文字色：${colorText(f.catchColor??DEFAULT_CATCH_COLOR)}；背包底色：${colorText(f.inventory.color)}。`
    ]};
  });
  return {count,summary,profiles};
}

export function renderFishHelp(doc=document,entries=FISH_DATA,encounters=getMapEncounterTable()){
  const content=buildFishHelp(entries,encounters);
  doc.querySelector('#help-species-summary').textContent=content.summary;
  const cards=content.profiles.map(f=>{
    const card=doc.createElement('details');card.className='help-fish-entry';card.dataset.helpFishId=f.id;
    const title=doc.createElement('summary');title.textContent=f.name;card.append(title);
    for(const line of f.lines){const p=doc.createElement('p');p.textContent=line;card.append(p);}
    return card;
  });
  doc.querySelector('#help-fish-profiles').replaceChildren(...cards);
  // Cached entries predate this slot but keep the resource paragraph directly
  // after the generated profiles. Update that paragraph too, without a reload.
  const rules=doc.querySelector('#help-resource-rules')??doc.querySelector('#help-fish-profiles').nextElementSibling;
  if(rules?.tagName==='P'){rules.id='help-resource-rules';rules.textContent=`通常鱼耐力为零后永久休息；具有特殊属性的鱼以鱼种说明为准。鱼挣扎且收线时扣线韧性并削减鱼耐力；离玩家大于${FISHING.landGraceDistance}米撞岸还会独立扣${FISHING.shoreHitDamage}点线韧性。鱼耐力耗尽后，撞岸只扣一次。继续收线时，鱼会绕过岸边障碍，从水中靠近你。仍在挣扎时撞岸会立即换边，保留当前段剩余时间，不跳段、不插入停顿。还有耐力且持续撞岸时，每${FISHING.shoreHitInterval}秒可再次扣除并换边；每次撞岸后的${FISHING.shoreStaminaGrace}秒内收线不削减鱼耐力，再次撞岸会重新计时。松开左键或鱼休息时可等待线韧性恢复。线韧性为零、淡水鱼超过${FISHING.maxDistance}米或海鱼超过${FISHING.seaMaxDistance}米时钓鱼失败。`;}
}
