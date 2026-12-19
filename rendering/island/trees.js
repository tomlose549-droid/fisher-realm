import * as T from '../../vendor/three.module.js';
import {surface,limb,foliage} from '../lake-woodland.js';
import {shorelineTrees} from './shoreline-trees.js';
import {height,rng} from './config.js';

const V=(...p)=>new T.Vector3(...p),tau=2*Math.PI;
function reach(p,a,w,h){return p.clone().add(V(w*Math.cos(a),h,w*Math.sin(a)));}
function leaves(mat,time){
 mat.onBeforeCompile=shader=>{
   shader.uniforms.airTime=time;
   shader.vertexShader='uniform float airTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vec3 site=position;
     #ifdef USE_INSTANCING
       site=instanceMatrix[3].xyz;
     #endif
     transformed.x+=.012*uv.y*uv.y*sin(airTime*1.34+site.x+site.z*.56+position.y);
   `);
 };
}
// One small local spray for the classic tier. Repeating twice matches the
// four-tile UV layout of the detailed atlas, with no decoder or network work.
function classicBough(scope){
 const n=128,data=new Uint8Array(n*n*4),rand=rng(525);
 function dab(x,y,r,tone){
   for(let j=Math.floor(y-r);j<=y+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++){
     if(i<0||i>=n||j<0||j>=n||(i-x)**2+(j-y)**2>r*r)continue;
     const k=4*((n-1-j)*n+i);
     data[k]=163*tone;data[k+1]=187*tone;data[k+2]=99*tone;data[k+3]=255;
   }
 }
 for(let b=0;b<19;b++){
   const dx=rand()*97-7,dy=36+rand()*68,arch=22+rand()*24;
   for(let i=0;i<=74;i++){
     const t=i/74,x=18+dx*t,y=9+t*(dy+arch*(1-t));
     dab(x,y,1.45-t*.66,.49);
     if(t<.27||i%3)continue;
     const a=rand()*tau,w=3+rand()*9,l=.71+rand()*.57;
     for(let k=0;k<8;k++){
       const u=k/7;
       dab(x+Math.cos(a)*w*u,y+Math.sin(a)*w*u,1.1+2.3*Math.sin(u*Math.PI),l*(.85+.25*u));
     }
   }
 }
 const tex=scope.own(new T.DataTexture(data,n,n));
 tex.colorSpace=T.SRGBColorSpace;
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(2,2);
 tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.needsUpdate=true;
 return tex;
}

// Low dune grass.
function strap(batch,base,angle,span,rise,drop,width,n,color){
 for(let j=0;j<=n;j++){
   const u=j/n,run=span*u+width*.4*Math.sin(u*5);
   const q=reach(base,angle,run,u*(rise-u*drop));
   if(width<.02){
     q.x+=u*.077*Math.sin(3*u+base.z*22.);
     q.z+=u*.072*Math.cos(u*2+base.x*10.);
   }
   for(const side of [-1,1]){
     const pt=reach(q,angle+1.57,width*side*(1-u*.995),0);
     const k=batch.vertex(pt,side,u,color.clone().multiplyScalar(.53+.72*u+(side>0?.13:0)));
     if(side===1&&j)batch.join(k,2);
   }
 }
}

function mangroves(scope,root,detail,bark,leaf){
 const wood=surface(),sprays=surface(),r=rng(4258);
 const sides=[5,7,10][detail];
 function tree(x,z,h,spread){
   const base=V(x,height(x,z)-.1,z);
   const stem=base.clone().add(V(.16*h,.74*h,-.04*h));
   limb(wood,[base,base.clone().lerp(stem,.44),stem],[.071*h,.047*h,.023*h],sides);
   for(let i=0;i<[7,12,17][detail];i++){
     const a=i*2.4,d=.18+r()*.61,end=reach(base,a,d,0);
     end.y=height(end.x,end.z)-.08;
     const arch=reach(base,a,d*.58,.22+r()*.29);
     const start=base.clone().lerp(stem,.22+.47*r());
     arch.y=height(arch.x,arch.z)+.04+r()*.21;
     const elbow=start.clone().lerp(arch,.63).add(V(.05*r(),.09,.076*r()));
     const toe=arch.clone().lerp(end,.58).add(V(.07*r(),.04,.02));
     limb(wood,[start,elbow,arch,toe,end],[.029,.023,.016,.012,.007],6);
     for(let j=0;j<3;j++){
       const q=reach(arch,a+r()-.5,.09+r()*.25,0);
       q.y=height(q.x,q.z)-.04;limb(wood,[arch,q],[.011,.004],4);
     }
   }
   for(let j=0;j<(detail?11:10);j++){
     const a=j*2.4,q=base.clone().lerp(stem,.34+.65*r());
     const end=reach(q,a,spread*(.45+.46*r()),h*(.09+.19*r()));
     limb(wood,[q,end],[.024,.007],5);
     for(let k=0;k<3;k++){
       const b=a+k*2.1;
       foliage(sprays,end,b,.57*spread,.64*spread,3,.74+.43*r(),detail+1,.15);
     }
   }
 }
 for(const side of [-1,1]){
   tree(side*4.18,20.35,side===1?1.13:1.26,1.11);
   tree(side*5.09,19.74,1.4,1.13);
 }
 for(const [batch,mat,name] of [[wood,bark,'shore-roots'],[sprays,leaf,'mangrove-sprays']]){
   const obj=new T.Mesh(batch.geometry(scope),mat);
   obj.name=name;obj.userData.leaf=mat!==bark;obj.castShadow=true;obj.receiveShadow=true;root.add(obj);
 }
}

function stands(){
 const r=rng(37357),list=[];
 function add(x,z,h){
   if((z>26||Math.abs(x)>11||z<0)&&height(x,z)>.51)list.push({x,z,h:h*(.74+.47*r()),a:r()*tau,v:.51+.52*r()});
 }
 for(let i=0;i<710;i++){
   const x=r()*116-101,z=-107+r()*54;
   add(x,z,(1.85+.44*Math.sin(x*.32)+1.03*r())*(x>3?.58:1));
 }
 // Low salt-tolerant fringe along the irregular intertidal edge.
 for(let j=0;j<175;j++){
   const x=-94+j*.61;
   for(let z=-53;z>-99;z-=.5)if(height(x,z)>.35){
     list.push({x,z,h:.66+.97*r(),a:r()*tau,v:.48+.34*r()});
     break;
   }
 }
 for(let i=0;i<170;i++)add(78+156*r(),-211+52*r(),1.72);
 for(let i=0;i<340;i++){
   const a=r()*tau,rad=7+38*r();
   add(rad*Math.cos(a),27+rad*Math.sin(a),3.2+5*r());
 }
 for(let i=0;i<90;i++)add((r()-.5)*22,29+r()*11,2.1+3*r());
 // A graded understory along the trail behind the fishing spot.
 const low=rng(7483);
 for(let i=0;i<265;i++){
   const a=low()*tau,rad=3.5+low()*16,x=rad*Math.cos(a),z=25+rad*Math.sin(a);
   if(z<25.8&&Math.abs(x)<5||height(x,z)<.48)continue;
   list.push({x,z,h:.45+low()**2*1.6,a:low()*tau,v:.33+.43*low()});
 }
 return list;
}

export function grove({scope,profile,time,atlas,grain}){
 const root=new T.Group(),detail=profile.detail,list=stands();
 const make=props=>scope.own(new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide,...props}));
 const bark=make(grain?{map:grain,bumpMap:grain,bumpScale:.043,color:0xb1a690}:{color:0x8b7864});
 const green=make({}),leaf=make({map:atlas??classicBough(scope),alphaTest:detail?.34:.29});
 leaves(leaf,time);leaves(green,time);
 mangroves(scope,root,detail,bark,leaf);
 shorelineTrees(scope,root,detail,bark,leaf,green);
 const o=new T.Object3D(),color=new T.Color();
 for(const near of [true,false]){
   const items=list.filter(({x,z},i)=>near===(Math.hypot(x,z-25)<27)&&(detail||i%(near?3:4)===0));
   const wood=surface(),crowns=surface(),r=rng(943);
   const n=near?[8,12,17][detail]:[5,7,9][detail];
   const foot=V(0,-.045,0),fork=V(-.033,.39,0);
   if(!detail)limb(wood,[foot,fork],[.042,.019],4);
   else limb(wood,[foot,V(.014,.086,.012),fork,V(.04,.78,.01)],[.052,.028,.019,.008],near?7:4);
   if(near&&detail)for(let j=0;j<5;j++){
     const a=j*2.4;
     limb(wood,[V(.012,.11,.009),reach(foot,a,.056,.069),reach(foot,a,.14,.024)],[.014,.022,.007],5);
   }
   for(let i=0;i<n;i++){
     const a=i*2.4,u=i/n;
     const end=reach(fork,a,.15+.23*Math.sin(u*3.2),u*.5+.01);
     limb(wood,[fork,end],[.015,.003],detail?4:3);
     foliage(crowns,end,a,.43,.43,i%2?3:0,.62+.65*r(),near?detail+1:1,.27);
     foliage(crowns,end,a+1.76,.38,.29,3,.92,near&&detail?2:1,.21);
   }
   for(const [batch,mat] of [[wood,bark],[crowns,leaf]]){
     const trees=scope.own(new T.InstancedMesh(batch.geometry(scope),mat,items.length));
     trees.name=mat===bark?'tidal-trunks':'coastal-crowns';trees.userData.leaf=mat===leaf;
     trees.castShadow=near;trees.receiveShadow=near;
     items.forEach(({x,z,h,a,v},i)=>{
       o.position.set(x,height(x,z)-.035-h*(near&&h>2?.01:.245),z);
       const spread=detail?h:Math.min(1.22*h,.64*Math.hypot(x,z-25));
       o.scale.set(spread*1.32,h,spread*1.21);o.rotation.set(.14*Math.cos(a),a,.13*Math.sin(a));o.updateMatrix();
       trees.setMatrixAt(i,o.matrix);trees.setColorAt(i,color.setRGB(v,v*.96,v*.81));
     });
     root.add(trees);
   }
 }
 const blades=surface(),seed=rng(631);
 for(let i=0;i<[9,16,24][detail];i++){
   const a=seed()*tau,t=seed();
   const c=new T.Color().setHSL(.153+seed()*.09,.38+.22*seed(),.084+.153*seed());
   strap(blades,reach(V(0,-.024,0),a,.085*seed(),0),a,.08+.19*t,.25+.17*seed(),.04+.31*t,.011,2+detail,c);
 }
 const grass=scope.own(new T.InstancedMesh(blades.geometry(scope),green,[90,460,780][detail]));
 grass.name='dune-grasses';grass.receiveShadow=true;
 for(let i=0;i<grass.count;i++){
   const a=tau*seed(),rad=1.7+10*seed(),x=rad*Math.cos(a),z=25+rad*Math.sin(a);
   if(height(x,z)<.72||Math.abs(x)<1&&z<28){i--;continue;}
   const s=.27+seed()**2*.77;
   o.position.set(x,height(x,z)-.028,z);o.scale.set(s,s,s);o.rotation.set(0,seed()*tau,0);o.updateMatrix();
   grass.setMatrixAt(i,o.matrix);grass.setColorAt(i,color.setScalar(.5+.65*seed()));
 }
 root.add(grass);
 return {root,diagnostics:{treeCount:list.length+8,batches:root.children.length,lodLevels:3,collisionObjects:0}};
}

export async function vegetation(options){
 const {assets}=options;
 const [atlas,grain]=await Promise.all(['boughs','bark'].map(n=>assets.texture('map-assets/summer-pond/'+n+'.ktx2')));
 for(const tex of [atlas,grain]){tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;}
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 return grove({...options,atlas,grain});
}
