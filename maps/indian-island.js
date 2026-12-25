export const INDIAN_ISLAND=Object.freeze({
  id:'indian-island',name:'澳大利亚·印第安岛近海区',
  spawn:Object.freeze({position:Object.freeze([0,1.92,25]),yaw:0,pitch:-.002}),
  water:Object.freeze({level:0}),
  classicWater:Object.freeze({level:0,bars:true}),
  quality:Object.freeze({fine:Object.freeze({reflectionEvery:5})}),
  labels:Object.freeze({spot:'潮间带沙滩',castHint:'请面向近海水面，再按空格抛竿',reset:'已回到印第安岛沙滩钓位'})
});

const {sin,cos,hypot,min,max}=Math;
const clamp=(x,a,b)=>max(a,min(b,x));
// d increases seaward. The two detached bars are part of the classic view only.
function seabed(x,z,bars){
 const d=25-z;
 const ripple=.024*sin(x*3.3+z)*sin(z*2.8-x)+.05*sin(z+x*.9);
 const tide=4.17-.098*x+.08*cos(x*1.4)+1.91*sin(x*.17)**2+2.4*sin(x*.065)**2;
 const strand=clamp((tide-d)*.17,-4.4,2.5)+ripple;
 const west=.23-.41*((x+14)**2/91+(d-14+.12*x)**2/5)+ripple;
 const east=.31-.48*((x-20)**2/162+(d-19-.14*x)**2/11)+ripple;
 const flats=-.55-.011*(d-14+sin(x*.36))**2-.004*(x+6)**2+ripple;
 const island=hypot((x+47)/62,(d-110+sin(x*.21)*1.05)/31);
 const ridge=hypot((x-151)/92,(d-211)/38);
 const point=hypot((x+20)/46,(d-98)/9);
 const shoal=max(flats,.19-3.6*(point-1),bars?max(west,east):-Infinity);
 const land=min(1.32+.19*sin(x*.54),8*(1-island))+.14*sin(x*.34+z*.52)+ripple;
 const horizon=min(1.86+.74*sin(x*.13)+.64*cos(x*.28),15*(1-ridge));
 return max(strand,shoal,land,horizon);
}
// Non-uniform sampling retains centimetre-scale detail at the station.
// Collision queries interpolate the exact same triangles as the renderer.
function axis(stops){
 const values=[];
 for(let j=1;j<stops.length;j++){
   const [a]=stops[j-1],[b,n]=stops[j];
   for(let i=0;i<n;i++)values.push(a+(b-a)*i/n);
 }
 return Object.freeze([...values,stops.at(-1)[0]]);
}
export const X=axis([[-350],[-108,4],[-36,22],[-9,26],[9,60],[40,30],[120,16],[350,9]]);
export const Z=axis([[-330],[-135,10],[-57,18],[-9,9],[15,26],[30,56],[54,9],[105,3]]);
function makeSampler(bars){
 const data=new Float32Array(X.length*Z.length);
 for(let j=0;j<Z.length;j++)for(let i=0;i<X.length;i++)data[j*X.length+i]=seabed(X[i],Z[j],bars);
 return (i,j)=>data[j*X.length+i];
}
export const sample=makeSampler(false),classicSample=makeSampler(true);
function cell(a,v){
 let lo=0,hi=a.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(a[mid]>v)hi=mid;else lo=mid;}
 return lo;
}
function interpolate(x,z,sample){
 const i=cell(X,x),j=cell(Z,z);
 const u=(x-X[i])/(X[i+1]-X[i]),v=(z-Z[j])/(Z[j+1]-Z[j]);
 const a=sample(i,j),b=sample(i+1,j),c=sample(i,j+1),d=sample(i+1,j+1);
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
export const height=(x,z)=>interpolate(x,z,sample);
export const classicHeight=(x,z)=>interpolate(x,z,classicSample);
export function isIslandWater(x,z,margin=1,water=INDIAN_ISLAND.water){
 const read=water.bars?classicHeight:height;
 return x>X[0]&&x<X.at(-1)&&z>Z[0]&&z<Z.at(-1)&&read(x,z)<(margin-1)*.5;
}
