import {FISH_DATA} from './fish-data.js';
import {GIFT_COMMANDS,GIFT_QUESTS,validReward} from './gift-options.js';
import {WEATHER} from './weather-rules.js';
export function rewardForm(root,onSubmit){
 const form=document.createElement('form');form.className='reward-form';form.innerHTML='<h4>发放兑换码效果</h4><label>目标存档<select name="slot"><option>1</option><option>2</option><option>3</option></select></label><label>效果<select name="command"></select></label><label data-field="fish">鱼种<select name="fish"></select></label><label data-field="amount">金币金额<input name="amount" type="number" min="0" max="9007199254740991" step="1" value="0"></label><label data-field="quest">任务<select name="quest"></select></label><label data-field="weather">天气<select name="weather"></select></label><button type="submit">确认发放</button><p role="status"></p>';
 const option=(select,value,label=value)=>{const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);};
 GIFT_COMMANDS.forEach(c=>option(form.elements.command,c));FISH_DATA.forEach(f=>option(form.elements.fish,f.name));GIFT_QUESTS.forEach(q=>option(form.elements.quest,q.owner+':'+q.id,q.owner+' · '+q.title));WEATHER.forEach(w=>option(form.elements.weather,w.id,w.name));
 function draw(){const c=form.elements.command.value;for(const field of ['fish','amount','quest','weather'])form.querySelector('[data-field='+field+']').hidden=!(field==='fish'?['give','realm owner'].includes(c):field==='amount'?c==='rich':field==='quest'?c==='owner hack':c==='weather');}form.elements.command.onchange=draw;draw();
 form.onsubmit=e=>{e.preventDefault();const p=Object.fromEntries(new FormData(form));p.amount=Number(p.amount);[p.owner,p.quest]=p.quest.split(':');if(!validReward(p))return;if(!globalThis.confirm('确认发放 '+p.command+' 到目标存档 '+p.slot+'？'))return;const note=form.querySelector('[role=status]');note.textContent='正在发放…';void onSubmit(p,note);};root.append(form);return form;
}
