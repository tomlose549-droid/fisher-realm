import {mapEntryFee} from './map-entry.js';
// Preview labels are independent of the current encounter table and reel slots.
const riverFish=Object.freeze(['河鱼']);
const mixedFish=Object.freeze(['河鱼','海鱼']);
// Normalized anchors are calibrated to the illustrated landmasses, not a flat projection.
export const WORLD_LOCATION=Object.freeze({id:'summer-pond',fishTypes:riverFish,entryFee:mapEntryFee('summer-pond'),name:'美国奥基乔比湖',region:'美国 · 佛罗里达州',x:.224,y:.426,preview:'map-images/okeechobee-realistic-preview.webp',markerId:'world-lake-point'});
// Approx. geographic anchor: Negro/Solimões confluence near Manaus, Brazil.
// Source: https://sigep.eco.br/sitio054/Poligonal_area_protecao_Sitio054_Ponta_das_Lajes_e_o_Encontro_das_Aguas_AM.pdf
export const AMAZON_LOCATION=Object.freeze({id:'amazon-confluence',fishTypes:riverFish,entryFee:mapEntryFee('amazon-confluence'),name:'亚马逊 · 河道交汇区',region:'巴西 · 玛瑙斯附近',latitude:-3.14,longitude:-59.91,x:.303,y:.553,preview:'map-images/amazon-preview.png',markerId:'world-amazon-point'});
// Illustrated Amazon-region anchor, deliberately offset from the existing marker.
export const FLOODED_FOREST_LOCATION=Object.freeze({id:'amazon-flooded-forest',fishTypes:riverFish,entryFee:mapEntryFee('amazon-flooded-forest'),name:'亚马逊 · 沉木水草区',region:'亚马逊 · 林间缓水钓点',x:.323,y:.603,preview:'map-images/flooded-forest-preview.png',markerId:'world-flooded-forest-point'});
// Geographic anchor: IUGS Sac Actun site, calibrated to the illustrated Yucatan coast.
// https://iugs-geoheritage.org/geoheritage_sites/sac-actum-underwater-cave-system/
export const SAC_ACTUN_LOCATION=Object.freeze({id:'sac-actun',fishTypes:riverFish,entryFee:mapEntryFee('sac-actun'),name:'墨西哥·萨克阿克通水下洞穴系统',region:'墨西哥 · 尤卡坦半岛',latitude:20.2464,longitude:-87.4642,x:.201,y:.463,preview:'map-images/sac-actun-preview.png',markerId:'world-sac-actun-point'});
// https://www.ntlis.nt.gov.au/placenames/print_extract.jsp?id=11450
export const BYNOE_LOCATION=Object.freeze({
  id:'bynoe-harbour',fishTypes:riverFish,entryFee:mapEntryFee('bynoe-harbour'),name:'澳大利亚·拜诺港',region:'澳大利亚 · 北领地',
  latitude:-12.6821,longitude:130.5582,x:1407/1672,y:611/941,
  preview:'map-images/bynoe-preview.png',markerId:'world-bynoe-point'
});
// NT marine turtle survey, section 2.11. Anchor immediately NW of Bynoe.
// https://environment.nt.gov.au/media/docs/flora-and-fauna/flora-and-fauna-publications/before-2003/marine_turtle_nesting.pdf.pdf#page=59
export const ISLAND_LOCATION=Object.freeze({
  id:'indian-island',fishTypes:mixedFish,entryFee:mapEntryFee('indian-island'),name:'澳大利亚·印第安岛近海区',region:'澳大利亚 · 北领地',
  latitude:-(12+34.6/60),longitude:130.5,x:1406/1672,y:609.5/941,
  preview:'map-images/indian-island-preview.webp',markerId:'world-indian-island-point'
});
export const WORLD_LOCATIONS=Object.freeze([WORLD_LOCATION,AMAZON_LOCATION,FLOODED_FOREST_LOCATION,SAC_ACTUN_LOCATION,BYNOE_LOCATION,ISLAND_LOCATION]);
export const WORLD_IMAGE='map-images/world.png';
