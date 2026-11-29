import test from 'node:test';
import assert from 'node:assert/strict';
import {MAP,elevation,riverBank,inPlatform} from '../rendering/amazon/config.js';
import {AMAZON_CONFLUENCE,isAmazonWater} from '../maps/amazon-confluence.js';
import {placements} from '../rendering/amazon/vegetation.js';
import {getMapDefinition} from '../map-registry.js';
test('Amazon visual uses original map context, bank at water level, dry and wet signs agree',()=>{assert.equal(MAP,AMAZON_CONFLUENCE);for(let z=MAP.water.minZ+.1;z<MAP.water.basin.maxZ;z+=.7)for(const side of [-1,1]){const edge=riverBank(z,side,MAP.water);assert.equal(elevation(edge,z),MAP.water.level);for(const d of [-.001,.001]){const x=edge+side*d;assert.equal(elevation(x,z)<MAP.water.level,d<0);if(!inPlatform(x,z))assert.equal(isAmazonWater(x,z),d<0);}}});
test('Amazon grounded placements are deterministic without consuming gameplay randomness',()=>{const random=Math.random;Math.random=()=>{throw Error('gameplay RNG used')};try{const items=placements();assert.deepEqual(items,placements());assert.ok(items.length>300);for(const i of items){assert.equal(inPlatform(i.x,i.z,1),false);assert.equal(isAmazonWater(i.x,i.z),false);assert.ok(i.y>=0);}}finally{Math.random=random;}});
test('Flooded forest retains classic renderer while Amazon and cave declare realistic backends',()=>{assert.equal(typeof getMapDefinition('amazon-confluence').loadRealistic,'function');assert.equal(typeof getMapDefinition('sac-actun').loadRealistic,'function');for(const id of ['amazon-flooded-forest'])assert.equal(getMapDefinition(id).loadRealistic,undefined);assert.equal(typeof getMapDefinition('summer-pond').loadRealistic,'function');});
