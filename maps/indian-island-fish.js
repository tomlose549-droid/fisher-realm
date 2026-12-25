import {FISH_DATA} from '../fish-data.js';
import {createEqualEncounterTable} from '../fish-encounters.js';

const mapId='indian-island';
const ids=FISH_DATA.filter(f=>f.seaFish&&f.naturalMap===mapId&&!f.commandOnly).map(f=>f.id);
export const INDIAN_ISLAND_ENCOUNTERS=createEqualEncounterTable(ids,{mapId});
