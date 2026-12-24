// NT Place Names Register, feature 11450. The pixel anchor follows the illustrated coast.
// https://www.ntlis.nt.gov.au/placenames/print_extract.jsp?id=11450
const classicCenter=z=>-5.8+5.8*Math.cos((z-25)*.094)+.58*Math.sin((z-25)*.38);
const classicBank=(z,s)=>classicCenter(z)+s*(8+.72*Math.sin(z*.35+.2*s)+.2*Math.sin(z*1.6)+.09*Math.sin(z*3.7+s))+(s===1?2.9*Math.exp(-(((z-17)/3.6)**2))-.92*Math.exp(-(((z-23)/1.7)**2)):0);

// Expand each cross-section away from the fishing station on the right bank.
export function riverBank(z,side){
  const right=classicBank(z,1);
  return side===1?right:right-1.25*(right-classicBank(z,-1));
}
export const riverCenter=z=>(riverBank(z,-1)+riverBank(z,1))*.5;
const bounds={level:0,minZ:-105,maxZ:90};

export const BYNOE_HARBOUR=Object.freeze({
  id:'bynoe-harbour',name:'澳大利亚·拜诺港',
  spawn:Object.freeze({position:Object.freeze([9.35,2.08,25]),yaw:.68,pitch:-.38}),
  water:Object.freeze({...bounds,riverBank,riverCenter}),
  classicWater:Object.freeze({...bounds,riverBank:classicBank,riverCenter:classicCenter}),
  quality:Object.freeze({fine:Object.freeze({reflectionEvery:6})}),
  labels:Object.freeze({spot:'红树林泥岸',castHint:'请面向潮沟水面，再按空格抛竿',reset:'已回到拜诺港泥岸钓位'})
});

export function isBynoeWater(x,z,margin=1,water=BYNOE_HARBOUR.water){
  const {riverBank,riverCenter}=water;
  if(!(z>water.minZ&&z<water.maxZ))return false;
  if(margin===1)return x>riverBank(z,-1)&&x<riverBank(z,1);
  const center=riverCenter(z);
  return x>center+(riverBank(z,-1)-center)*margin&&x<center+(riverBank(z,1)-center)*margin;
}
