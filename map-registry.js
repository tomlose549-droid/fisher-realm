import {ROOM_ID,SNACK_ROOM} from './maps/snack-room.js';
import {mapEntryFee} from './map-entry.js';
import {SUMMER_POND,isSummerPondWater} from './maps/summer-pond.js';
import {SUMMER_POND_ENCOUNTERS} from './maps/summer-pond-fish.js';
import {AMAZON_CONFLUENCE,isAmazonWater} from './maps/amazon-confluence.js';
import {AMAZON_CONFLUENCE_ENCOUNTERS} from './maps/amazon-confluence-fish.js';

import {AMAZON_FLOODED_FOREST,isFloodedForestWater} from './maps/amazon-flooded-forest.js';
import {FLOODED_FOREST_ENCOUNTERS} from './maps/amazon-flooded-forest-fish.js';

import {SAC_ACTUN,isSacActunWater} from './maps/sac-actun.js';
import {SAC_ACTUN_ENCOUNTERS} from './maps/sac-actun-fish.js';

import {INDIAN_ISLAND_ENCOUNTERS} from './maps/indian-island-fish.js';
import {INDIAN_ISLAND,isIslandWater} from './maps/indian-island.js';
import {BYNOE_HARBOUR_ENCOUNTERS} from './maps/bynoe-harbour-fish.js';
import {BYNOE_HARBOUR,isBynoeWater} from './maps/bynoe-harbour.js';

export const DEFAULT_MAP_ID=SUMMER_POND.id;
const definitions=Object.freeze({[ROOM_ID]:SNACK_ROOM,[DEFAULT_MAP_ID]:Object.freeze({config:SUMMER_POND,
    isWater:isSummerPondWater,encounters:SUMMER_POND_ENCOUNTERS,load:()=>import('./pond-scene.js'),loadRealistic:()=>import('./rendering/scene.js')}),
  [AMAZON_CONFLUENCE.id]:Object.freeze({config:AMAZON_CONFLUENCE,isWater:isAmazonWater,encounters:AMAZON_CONFLUENCE_ENCOUNTERS,load:()=>import('./amazon-scene.js'),loadRealistic:()=>import('./rendering/amazon/scene.js'),renderDpr:{low:1.4,medium:1,high:1.1}}),
  [AMAZON_FLOODED_FOREST.id]:Object.freeze({config:AMAZON_FLOODED_FOREST,isWater:isFloodedForestWater,encounters:FLOODED_FOREST_ENCOUNTERS,loadLow:()=>import('./amazon-scene.js'),load:()=>import('./flooded-forest-scene.js'),loadRealistic:()=>import('./rendering/amazon/forest.js'),renderDpr:{low:1.4,medium:1,high:1.1}}),
  [INDIAN_ISLAND.id]:Object.freeze({
    config:INDIAN_ISLAND,isWater:isIslandWater,encounters:INDIAN_ISLAND_ENCOUNTERS,
    load:()=>import('./rendering/island/classic.js'),loadRealistic:()=>import('./rendering/island/scene.js'),
    renderDpr:{low:1,medium:1,high:1.15}
  }),
  [BYNOE_HARBOUR.id]:Object.freeze({
    config:BYNOE_HARBOUR,isWater:isBynoeWater,encounters:BYNOE_HARBOUR_ENCOUNTERS,
    load:()=>import('./rendering/bynoe/classic.js'),loadRealistic:()=>import('./rendering/bynoe/scene.js'),
    renderDpr:{low:1,medium:1,high:1.35}
  }),
  [SAC_ACTUN.id]:Object.freeze({config:SAC_ACTUN,isWater:isSacActunWater,encounters:SAC_ACTUN_ENCOUNTERS,load:()=>import('./cenote-scene.js'),loadRealistic:()=>import('./rendering/cenote/scene.js'),renderDpr:{low:1.4,medium:1,high:1.05}})});
export function getMapDefinition(id=DEFAULT_MAP_ID){
  if(!Object.hasOwn(definitions,id))throw new RangeError('Unknown map: '+id);
  return definitions[id];
}
export function getMapFishPool(id=DEFAULT_MAP_ID){
  return getMapDefinition(id).encounters.fishPool;
}
export function getMapEncounterTable(id=DEFAULT_MAP_ID){return getMapDefinition(id).encounters;}
export function getMapContext(id=DEFAULT_MAP_ID,getQuality=()=>'high'){
  const {config,isWater,encounters}=getMapDefinition(id);
  const water=()=>config.classicWater&&getQuality()==='low'?config.classicWater:config.water;
  return Object.freeze({id:config.id,name:config.name,entryFee:mapEntryFee(config.id),spawn:config.spawn,waterLevel:config.water.level,
    labels:config.labels,get water(){return water();},isWater:(x,z,margin)=>isWater(x,z,margin,water()),fishPool:getMapFishPool(id),encounters});
}
export function listMaps(){return Object.values(definitions).filter(d=>!d.hidden).map(d=>({id:d.config.id,name:d.config.name}));}
