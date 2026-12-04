import {weatherRng} from './weather-rules.js';
// One lazily started ambient source per rainy map. No files, gameplay RNG or audio timers.
export function createRainAudio({cave=false,host=globalThis.window}={}){
 let context=null,source=null,gain=null,paused=true,closed=false;
 const apply=()=>{if(!gain||closed)return;try{const quiet=paused||host.document.hidden;gain.gain.setTargetAtTime(quiet?0:(cave?.035:.065),context.currentTime,.15);void (quiet?context.suspend():context.resume()).catch(()=>{});}catch{}};
 function start(){
  if(closed||paused||!host?.document||host.document.hidden)return;
  try{if(!context){const Audio=host.AudioContext??host.webkitAudioContext;if(!Audio)return;context=new Audio();const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate),data=buffer.getChannelData(0),random=weatherRng(91271);let brown=0;
    for(let i=0;i<data.length;i++){const white=random()*2-1;brown=(brown+.025*white)/1.025;data[i]=white*.35+brown*2;}
    source=context.createBufferSource();source.buffer=buffer;source.loop=true;const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=cave?1100:4200;gain=context.createGain();gain.gain.value=0;source.connect(filter).connect(gain).connect(context.destination);source.start();}
   void context.resume().catch(()=>{});apply();}catch{}
 }
 host?.addEventListener('pointerdown',start,{passive:true});host?.addEventListener('keydown',start);host?.document.addEventListener('visibilitychange',apply);
 return {setPaused(value){paused=value;if(!paused)start();else apply();},dispose(){if(closed)return;closed=true;host?.removeEventListener('pointerdown',start);host?.removeEventListener('keydown',start);host?.document.removeEventListener('visibilitychange',apply);try{source?.stop();source?.disconnect();void context?.close().catch(()=>{});}catch{}}};
}
