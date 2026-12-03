export const WEATHER=Object.freeze([
 Object.freeze({id:'day',name:'白天',percent:60}),Object.freeze({id:'night',name:'晚上',percent:20}),
 Object.freeze({id:'rain',name:'雨天',percent:10}),Object.freeze({id:'dusk',name:'傍晚',percent:10})
]);
export const WEATHER_ICONS=Object.freeze({day:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',night:'<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>',rain:'<path d="M5 15a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 2 9H5Zm2 3-1 3m6-3-1 3m6-3-1 3"/>',dusk:'<path d="M3 16h18M6 16a6 6 0 0 1 12 0M12 2v3M3 7l2 2m16-2-2 2M5 20h14"/>'});
// Visual randomness has its own entropy source; never consume fishing's Math.random stream.
export function weatherUnit(){return crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;}
export function chooseWeather(random=weatherUnit){const n=random();if(!Number.isFinite(n)||n<0||n>=1)throw new RangeError('Invalid weather random');let sum=0;for(const w of WEATHER){sum+=w.percent;if(n*100<sum)return w;}return WEATHER.at(-1);}
export function weatherRng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export const WEATHER_STYLE=Object.freeze({
 night:Object.freeze({top:'#08172f',horizon:'#405a7d',ground:'#1c2d43',sun:'#b9d6ff',ambient:'#aac4e8',direct:.28,fill:.55,environment:.55,water:[.38,.54,.78],beams:.2,direction:[-14,17,-60]}),
 dusk:Object.freeze({top:'#564777',horizon:'#edab87',ground:'#b07971',sun:'#ffb375',ambient:'#e3b7ba',direct:.86,fill:.70,environment:.82,water:[1.02,.81,.70],beams:.65,direction:[-60,12,-40]}),
 rain:Object.freeze({top:'#536878',horizon:'#a6b5b9',ground:'#5d777b',sun:'#cbdce5',ambient:'#c0d1d7',direct:.30,fill:.85,environment:.78,water:[.74,.86,.89],beams:.25,direction:[-38,62,24]})
});
