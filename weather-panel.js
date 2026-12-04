import {WEATHER} from './weather-rules.js';
export function createWeatherPanel({getMap,onOpen,onClose,onChanged,toast}){
 const dialog=document.createElement('dialog');dialog.id='weather-dialog';dialog.className='account-dialog';
 dialog.innerHTML='<header><h2>选择天气</h2><button type="button" id="weather-close" aria-label="关闭天气选择">×</button></header><p>只切换当前钓点；下次入场仍按原概率随机。</p><p id="weather-current"></p><div id="weather-options"></div><p id="weather-status" role="status"></p>';
 document.body.append(dialog);const status=dialog.querySelector('#weather-status');let busy=false;
 function render(){const current=getMap()?.weather;dialog.querySelector('#weather-current').textContent=current?'当前：'+current.name:'请先进入钓点';for(const button of dialog.querySelectorAll('[data-weather]')){button.disabled=busy||!current;button.setAttribute('aria-pressed',String(button.dataset.weather===current?.id));}dialog.querySelector('#weather-close').disabled=busy;}
 for(const entry of WEATHER){const button=document.createElement('button');button.type='button';button.dataset.weather=entry.id;button.textContent=entry.name;dialog.querySelector('#weather-options').append(button);button.addEventListener('click',async()=>{
   if(busy)return;const map=getMap();if(!map)return;busy=true;render();status.textContent='正在切换天气…';
   try{await map.setWeather(entry.id);onChanged();dialog.close();toast('天气已切换为'+entry.name);}catch(error){status.textContent=error.message;}finally{busy=false;render();}
 });}
 dialog.querySelector('#weather-close').addEventListener('click',()=>{if(!busy)dialog.close();});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',onClose);
 return {open(){if(!getMap()){toast('请先进入钓点');return;}onOpen();status.textContent='';render();dialog.showModal();}};
}
