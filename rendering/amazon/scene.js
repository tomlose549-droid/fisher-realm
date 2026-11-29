import {createRealistic as createShared} from '../scene.js';
import {MAP,PROFILES,CHAIRS} from './config.js';
import {riverTerrain,riverProps} from './river-terrain.js';
import {vegetation} from './vegetation.js';
import {createWater} from './water.js';
const visual={manifest:'map-assets/amazon-confluence/manifest.json',MAP,PROFILES,CHAIRS,terrain:riverTerrain,props:riverProps,vegetation,water:createWater,lighting:{environment:.48,sun:[-38,72,-20],hemisphere:['#d7e7f3','#47432c',.5]},fog:['#afbd9e',70,220],shadowInterval:.24,
 diagnostics:profile=>({platformBounds:{...MAP.water.platform},basin:{...MAP.water.basin,width:MAP.water.basin.rightX-MAP.water.basin.leftX},waterMeshCount:1,reflectionTargetCount:1,reflectionSize:profile.reflection,decorationColliders:0,surfacePlantCount:220,landmarks:['wood-platform','buttress-roots','hanging-vines','right-water-basin']})};
export const createRealistic=options=>createShared({...options,visual});
