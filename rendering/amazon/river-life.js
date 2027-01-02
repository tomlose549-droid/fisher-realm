import * as T from '../../vendor/three.module.js';
import {rng,riverBank,elevation,inPlatform} from './config.js';
import {shoal} from '../lake-habitat.js';
import {ownTree} from '../resources.js';

function pads(map,high,time,random){
 const p=[],c=[],uv=[],idx=[],n=high?23:14;
 for(let i=0;i<=n;i++){
   const a=.15+i/n*5.99;
   for(let j=0;j<=3;j++){
     const r=j/3*(1+.037*Math.sin(a*7)),k=p.length/3;
     p.push(Math.cos(a)*r,.025+.095*r**3+.045*Math.sin(3*a)*r,Math.sin(a)*r);
     c.push(.09+.029*r,.14+.07*r,.016+.012*r);uv.push(a,r);
     if(i&&j)idx.push(k-5,k-1,k,k-5,k,k-4);
   }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({roughness:.52,vertexColors:true,side:T.DoubleSide});
 mat.onBeforeCompile=s=>{
   s.uniforms.flowTime=time;
   s.vertexShader='varying vec2 leaf;uniform float flowTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     leaf=uv;transformed.y+=.023*sin(flowTime*1.32+instanceMatrix[3].z);
   `);
   s.fragmentShader='varying vec2 leaf;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float line=abs(sin(leaf.x*9.+.23*sin(leaf.y*7.)));
     diffuseColor.rgb*=.92+.46*exp(-line*18.)+.055*sin(leaf.y*83.+line*6.);
   `);
 };
 const pads=new T.InstancedMesh(g,mat,map.decorations?630:220),o=new T.Object3D();
 pads.name='surface-floating-leaves';pads.userData.leaf=true;pads.receiveShadow=true;
 let side,z0,offset;
 for(let i=0;i<pads.count;i++){
   if(i%9===0){side=random()<.51?-1:1;z0=41-random()*113;offset=.26+random()*2.2;}
   const z=z0+random()*2.3,x=riverBank(z,side,map.water)-side*(offset+random()*1.1);
   const r=.085+random()*.21;
   o.position.set(x,.012+random()*.014,z);o.scale.set(r,r,r*.86);o.rotation.y=random()*6.28;
   o.updateMatrix();pads.setMatrixAt(i,o.matrix);pads.setColorAt(i,new T.Color(.54+random(),.66+random()*.62,.74));
 }
 return pads;
}

export function riverLife(map,root,scope,high,time){
 const random=rng(43801),[sx]=map.spawn.position,flood=!!map.decorations;
 const group=new T.Group(),o=new T.Object3D(),p=[],c=[],indices=[],flow=[],steps=high?7:4;
 const patches=flood?[...map.decorations.backwaterGrass,[sx+2.2,23,1.5,5],[sx+4.6,22,2.2,5],
   [sx+7,16,3,6],[sx+11,19,3,7],[-5,7,3,6],[sx+3,29,3,6]]:
   [[sx+4,27,1.6,8],[sx+6,30,2.6,7],[sx+3,22,4,3],[sx+1,20,3,5]];
 for(const [cx,cz,w,d] of patches)for(let b=0;b<(high?29:16);b++){
   const x=cx+w*(random()-.5),z=cz+d*(random()-.5),y=elevation(x,z,map);
   if(y>-.16||inPlatform(x,z,0,map))continue;
   for(let j=0;j<(high?11:8);j++){
     const angle=random()*6.28,drift=.04+random()*.31,width=.012+random()*.019;
     const h=(-y-.054)*(.27+.73*random()),dx=Math.cos(angle),dz=Math.sin(angle);
     for(let i=0;i<=steps;i++){
       const t=i/steps,k=p.length/3,l=width*(1-t*t),r=.061+.18*t+.21*t*t;
       for(const s of [-1,1]){
         p.push(x+dx*r+s*l*Math.sin(angle+t)+drift*t*t,y-.055+t*h,z+dz*r+s*l*Math.cos(angle+t));
         c.push(.014+.058*t,.029+.112*t,.009+.019*t);flow.push(t*t);
       }
       if(i)indices.push(k-2,k-1,k,k-1,k+1,k);
     }
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('flow',new T.Float32BufferAttribute(flow,1));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,side:T.DoubleSide});
 mat.onBeforeCompile=s=>{
   s.uniforms.flowTime=time;s.vertexShader='attribute float flow;uniform float flowTime;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\ntransformed.x+=.095*flow*sin(flowTime*1.6+position.z+position.x);');
 };
 const grass=new T.Mesh(g,mat);grass.name='river-grass';grass.layers.set(1);grass.userData.leaf=true;
 const gravel=new T.InstancedMesh(new T.IcosahedronGeometry(1,high?1:0),new T.MeshStandardMaterial({roughness:.78}),high?760:390);
 gravel.name='gravel';gravel.layers.enable(1);gravel.receiveShadow=true;
 for(let i=0;i<gravel.count;i++){
   const x=sx-2+random()*9,z=21+random()*13,r=.013+random()**3*.056;
   o.position.set(x,elevation(x,z,map)-.012,z);o.scale.set(r*1.3,r*.57,r);o.rotation.set(random()*.4,random()*6,.1);
   o.updateMatrix();gravel.setMatrixAt(i,o.matrix);gravel.setColorAt(i,new T.Color().setHSL(.064+random()*.071,.17+random()*.28,.032+random()*.14));
 }
 const fish=shoal(high,time,flood?'forest':'river');
 group.add(gravel,pads(map,high,time,random),grass,fish);root.add(ownTree(scope,group));
 const paths=Array.from({length:fish.count},()=>({offset:random()*.86,phase:random()*2.1,size:.105+random()*.079}));
 return t=>{
   paths.forEach(({offset,phase,size},i)=>{
     const a=t*(.16+i*.002)+phase,x=sx+(flood?2.35:3.94)+offset+.59*Math.cos(a),z=27+3.26*Math.sin(a);
     o.position.set(x,elevation(x,z,map)*(.45+.12*Math.sin(a*2))-.075,z);
     o.rotation.set(0,Math.atan2(3.26*Math.cos(a),.59*Math.sin(a)),0);
     o.scale.setScalar(size);o.updateMatrix();fish.setMatrixAt(i,o.matrix);
   });
   fish.instanceMatrix.needsUpdate=true;
 };
}
