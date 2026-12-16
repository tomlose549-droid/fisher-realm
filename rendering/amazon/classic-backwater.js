import * as T from '../../vendor/three.module.js';
import {bankPlantHeight} from '../../foliage-support.js';

// Visual scenery only. The map definition remains the authority on fish movement.
export function buildBackwater({config,grove,range,beam,mesh,pool,standard}){
  const {trunk,limb,cord,vine,fan}=grove;
  const [bx]=config.spawn.position,d=config.decorations;
  const moss=pool(new T.IcosahedronGeometry(1),standard('#748632',{flatShading:true}),false);
  function log(a,b,r,ferns){
    beam(trunk,a,b,r);
    const point=t=>a.map((v,k)=>v+(b[k]-v)*t);
    for(let i=0;i<11;i++){
      const p=point(range(.06,.97));p[1]+=r*.71;
      moss.add(p,[r*1.8,r*.41,r],[0,range(0,6),0]);
      if(ferns&&i%3===0)fan(p,r*1.95,7);
    }
    for(const t of [.29,.84]){
      const p=point(t),q=[p[0]+r*2,p[1]+r*2.6,p[2]-r];
      beam(limb,p,q,r*.39);beam(limb,q,[q[0]+r,q[1]+r*2,q[2]+r],r*.21);
    }
  }
  const [start,end]=d.fallenTree,apex=[-7,6.35,-7];
  const foot=[-17,.08,-3];
  beam(trunk,foot,start,.96);log(start,apex,.83,true);log(apex,end,.58,true);
  beam(limb,end,[10,.02,-15],.29);
  beam(limb,[-7,6.3,-7],[-4,8.2,-8],.35);
  beam(limb,[-4,8.2,-8],[2,9.3,-9],.19);
  for(let i=0;i<16;i++){
    const a=i<7?start:apex,b=i<7?apex:end,t=range(0,1);
    vine(a.map((v,k)=>v+t*(b[k]-v)),range(1.3,4.6));
  }
  log(...d.floatingLog,.44,true);beam(trunk,...d.submergedLog,.29);
  log([bx+6,-.04,19],[bx+12,.31,22],.39,true);
  beam(limb,[bx+7.2,.12,19.6],[bx+6.5,.79,19.9],.12);
  beam(limb,[bx+6.5,.79,19.9],[bx+5.8,.96,19.85],.068);
  log([bx+9,-.06,20.5],[bx+13,.27,15],.21,false);
  for(const {from,to,radius} of d.backwaterLogs)log(from,to,radius,false);

  // A riverside trunk and short hook support the hanging lamp.
  const fork=[bx-2.6,3.25,24.2];
  beam(trunk,[bx-2.35,.06,24],fork,.64);
  beam(trunk,fork,[bx-3.1,9.5,23],.51);
  beam(limb,fork,[bx-.91,2.86,24.1],.14);
  beam(cord,[bx-1.31,3,24.1],[bx-1.31,2.32,24.1],.018);
  for(let i=0;i<16;i++){
    const x=bx-range(2.17,3.35),z=range(23,26);
    fan([x,bankPlantHeight(x,z,config.water)-.06,z],range(.4,.81));
  }
  // Bent ribbons form one underwater mesh. A depth gradient keeps their roots dim.
  const xyz=[],indices=[],colors=[];
  let submergedGrassTop=-Infinity;
  function grass([cx,cz,width,length],count){
    for(let i=0;i<count;i++){
      const x=cx+range(-.5,.5)*width,z=cz+range(-.5,.5)*length;
      const w=range(.03,.095),reach=range(.48,1.6),phase=range(0,6),tint=range(.46,1);
      for(let j=0;j<=5;j++){
        const t=j/5,u=x+.34*t+.12*Math.sin(phase+5*t),v=z+t*reach;
        const y=-.055-.67*(1-t)**2-.04*Math.sin(phase+3*t),n=xyz.length/3;
        submergedGrassTop=Math.max(submergedGrassTop,y);
        xyz.push(u-w*(1-t),y,v,u+w*(1-t),y,v);
        for(let k=0;k<2;k++)colors.push(tint*t*.62,tint*t*.81,.055);
        if(j)indices.push(n-2,n-1,n,n,n-1,n+1);
      }
    }
  }
  for(const patch of d.backwaterGrass)grass(patch,64);
  for(const patch of [[bx+2.2,23,1.5,5],[bx+4.6,22,2.2,5],[bx+7,16,3,6],[bx+11,19,3,7],[-5,7,3,6]])grass(patch,146);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  const weeds=mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  weeds.castShadow=weeds.receiveShadow=false;
  return {weeds,submergedGrassTop};
}
