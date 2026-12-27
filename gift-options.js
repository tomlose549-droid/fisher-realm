import {FISH_DATA} from './fish-data.js';
import {MAIN_QUESTS,SIDE_QUEST} from './quest-rules.js';
import {SHOP_TRACKS} from './shop-progression.js';
import {REDEEM_CODES} from './redeem-codes.js';
import {WEATHER} from './weather-rules.js';
// Account cosmetics are issued by public Searcher only. Keep them out of
// the save gift inbox and the game's manual redemption table.
export const PROFILE_COMMANDS=Object.freeze(['creator','special fisher']);
export const GIFT_COMMANDS=['give','rich','clear','owner hack','realm owner','weather',...Object.keys(REDEEM_CODES).filter(key=>!REDEEM_CODES[key].localUnlock)];
export const GIFT_QUESTS=[...MAIN_QUESTS.map(q=>({owner:'starter',...q})),{owner:'starter',...SIDE_QUEST},...Object.values(SHOP_TRACKS).flat().map(q=>({owner:'shop',...q}))];
export function validReward(p){
 if(!p||!GIFT_COMMANDS.includes(p.command)||!['1','2','3'].includes(p.slot))return false;
 if(['give','realm owner'].includes(p.command))return FISH_DATA.some(f=>f.name===p.fish);
 if(p.command==='rich')return Number.isSafeInteger(p.amount)&&p.amount>=0;
 if(p.command==='weather')return WEATHER.some(w=>w.id===p.weather);
 if(p.command==='owner hack')return GIFT_QUESTS.some(q=>q.owner===p.owner&&q.id===p.quest);
 return true;
}
