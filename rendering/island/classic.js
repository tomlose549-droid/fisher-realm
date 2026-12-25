import * as T from '../../vendor/three.module.js';
import {ResourceScope,ownTree} from '../resources.js';
import {classicPools,classicGrass,classicSky} from '../classic-outdoors.js';
import {classicGrove} from '../pond-grove.js';
import {bladeGeometry} from '../amazon/classic-grove.js';
import {MAP,classicHeight as height,classicSample,rng} from './config.js';
import {grid} from './coast.js';
import {classicWater} from './water.js';

const tau=2*Math.PI;
const origin=new T.Vector3(...MAP.spawn.position);
const ground=(x,z,dy=0)=>new T.Vector3(x,height(x,z)+dy,z);
const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.91,...extra});

function beach(scope,range){
  const g=grid(scope,false,classicSample),{position:p,color:c}=g.attributes;
  const sand=new T.Color(0xe4c89c),grass=new T.Color(0x76a032),tint=new T.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const dist=Math.hypot(x,z-origin.z);
    const turf=T.MathUtils.smoothstep(y,.43,1.14)*T.MathUtils.smoothstep(dist,1.2,4.2);
    tint.copy(sand).lerp(grass,turf).multiplyScalar(range(.81,1.04)*(.73+.27*T.MathUtils.smoothstep(y,-.08,.22)));
    c.setXYZ(i,tint.r,tint.g,tint.b);
  }
  const bed=new T.Mesh(g,scope.own(mat(0xffffff,{vertexColors:true,flatShading:true})));
  bed.name='island-beach';bed.receiveShadow=true;
  return bed;
}

function coastPlants(pool,range){
  const grove=classicGrove({pool,mat,range,height,origin});
  const {tree,bunch,branch,green,shade,understory,canopy,wood,leaves}=grove;
  const {grassPool,grassColors,vegetationTime}=classicGrass(pool,mat);
  const fans=pool(bladeGeometry(),mat(0xffffff,{vertexColors:true,side:T.DoubleSide}),false);
  const rocks=pool(new T.IcosahedronGeometry(1),mat(0xffffff,{flatShading:true}));
  const palette=[0xc9af84,0x9f9578,0xe6d4ad,0xa4825d,0x98846a];
  const fanColors=[0x378038,0x609933,0x91b432,0xc3c942];
  // Use the same folded leaves as the two rainforest maps, radiating from
  // the three separate tips on each side of the tidal beach.
  function fan(p,size){
    for(let i=0;i<13;i++){
      const r=size*range(.62,1.23);
      fans.add(p.toArray(),[r*range(.11,.21),r*range(.55,1.7),r],[0,i*2.4,range(-.2,.2),'YXZ'],fanColors[i%4]);
    }
  }
  const frame=[];
  for(const s of [-1,1]){
    const trunk=tree(s*6.72,21.94,s<0?7.4:7.8);
    frame.push(trunk);
    const fork=new T.Vector3(s*4.81,1.22,20.83);
    branch(ground(s*5,21,-.15),fork,.17);
    for(let j=0;j<3;j++){
      const tip=new T.Vector3(s*(4.34+.76*j),[1.76,2.32,1.93][j]+s*.08,20.35-.18*j);
      const elbow=fork.clone().lerp(tip,.62);elbow.y-=.21;
      branch(fork,elbow,.104);branch(elbow,tip,.08);
      fan(tip,.91+.1*j);
    }
    // Shore shrubs and prop roots sit outside the central casting lane.
    for(let j=0;j<4;j++){
      const x=s*(4.92+j*.87),z=20.52-.25*j;
      const p=ground(x,z,range(.6,.91));
      branch(ground(x,z,-.1),p,.085);
      for(let k=0;k<4;k++){
        const a=k*2.4;
        branch(p,ground(x+.48*Math.cos(a),z+.48*Math.sin(a),-.06),.04);
      }
      bunch(p,range(.54,.8),true,j%2?green:shade);
    }
  }
  // Unlike the pond, the open channel runs between two detached sand bars.
  // Place only a low belt of trees on the island beyond the bars.
  for(let i=0;i<24;i++){
    const x=-94+i*4.5,z=-71+range(-4,4);
    if(height(x,z)>.36)tree(x,z,range(4.5,8.7));
  }
  for(let i=0;i<150;i++){
    const x=-98+range(0,110),z=range(-81,-55);
    if(height(x,z)<.32)continue;
    const r=range(.92,2.1);
    canopy.add(ground(x,z,r*.44).toArray(),[r*1.39,r,r],[0,i*2.4,.13],(i%3?shade:green)[i%4]);
  }
  // Enclose the inland half of the station with the classic layered grove.
  for(let i=0;i<14;i++){
    const a=-.34+3.82*i/13,r=range(8,13);
    tree(Math.cos(a)*r,25+Math.sin(a)*r,range(6.8,11.6));
  }
  const fringe=[];
  for(let i=0;i<105;i++){
    const a=range(-.45,3.59),r=range(5.6,18),x=r*Math.cos(a),z=25+r*Math.sin(a);
    const size=range(.76,2.68)*T.MathUtils.smoothstep(r,2.9,10.6)+.14;
    const p=ground(x,z,size*.43);
    if(i<26)bunch(p,size*.84,true,shade);
    else fringe.push({p,size});
  }
  for(let i=0;i<285;i++){
    const a=range(-1.1,4.24),r=range(2.5,8.9),x=r*Math.cos(a),z=25+r*Math.sin(a);
    if(height(x,z)<.065||Math.abs(x)<2.8&&z<25)continue;
    const k=range(.34,1.27);
    grassPool.add(ground(x,z,-.018).toArray(),[k,k,k],[0,range(0,tau),0],grassColors[i%5]);
  }
  for(let i=0;i<174;i++){
    const x=range(-7,7),z=range(19,27),k=.023+range(0,1)**2*(Math.abs(x)<2?.073:.28);
    if(height(x,z)<-.035)continue;
    rocks.add(ground(x,z,-k*.15).toArray(),[k*1.25,k*.69,k],[.08,i*2.4,.12],palette[i%5]);
  }
  // Connect each overhanging limb to the actual fork of its shoreline tree.
  for(const trunk of frame){
    const s=Math.sign(trunk.x),joint=new T.Vector3(s*5.41,4.26,21.04);
    branch(trunk,joint,.126);
    for(let j=0;j<6;j++){
      const tip=new T.Vector3(s*range(3.44,5.2),range(4.08,4.93),range(20.2,21.4));
      branch(joint,tip,.063);
      bunch(tip,range(.45,.72),true,j%3?green:shade);
    }
    for(let j=0;j<47;j++){
      const x=s*range(1.04,3.6),z=range(21.6,23.6);
      if(height(x,z)<.05)continue;
      const k=range(.36,1.04)*T.MathUtils.smoothstep(Math.abs(x),.48,2.24);
      grassPool.add(ground(x,z,-.016).toArray(),[k,k,k],[0,range(0,tau),0],grassColors[j%5]);
    }
  }
  for(const {p,size} of fringe)bunch(p,size*.76,false,shade);
  return {wood,canopy,understory,leaves,fans,grassPool,rocks,vegetationTime,treeCount:grove.count+2};
}

export function createMap(parent,camera,renderer){
  const scope=new ResourceScope(),root=new T.Group(),{fog,background}=parent;
  const previous=renderer?.shadowMap&&[renderer.toneMappingExposure,renderer.shadowMap.autoUpdate,renderer.shadowMap.needsUpdate];
  const random=rng(17329),range=(lo,hi)=>lo+random()*(hi-lo);
  function dispose(){
    if(scope.closed)return;
    root.removeFromParent();scope.dispose();root.clear();parent.background=background;parent.fog=fog;
    if(previous)[renderer.toneMappingExposure,renderer.shadowMap.autoUpdate,renderer.shadowMap.needsUpdate]=previous;
  }
  try{
    root.name='map-indian-island';
    const sun=new T.DirectionalLight(0xfff0c7,2.8);
    sun.position.set(-38,62,24);sun.target.position.set(0,0,-9);sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00025;sun.shadow.normalBias=.045;
    Object.assign(sun.shadow.camera,{left:-49,right:49,top:49,bottom:-49,near:1,far:155});
    scope.own(sun.shadow);
    if(previous){
      renderer.toneMappingExposure=1;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    }
    root.add(sun,sun.target,new T.HemisphereLight(0xd1ecff,0xb6a376,1.77),beach(scope,range));
    const {pool,pools}=classicPools(root);
    const {sky,cloudPool}=classicSky(root,pool,range);
    const plants=coastPlants(pool,range);
    for(const batch of pools){batch.finish();batch.entries.length=0;}
    sky.userData.weatherSky=true;cloudPool.mesh.userData.weatherCloud=true;
    // Keep untextured shadow draws separate from the renderer's cached
    // depth uniforms for the textured trees on the realistic tiers.
    const depth=scope.own(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}));
    const details=[];
    for(const key of ['wood','canopy','understory','leaves','fans','grassPool','rocks']){
      const mesh=plants[key].mesh;
      mesh.name='island-'+key;
      if(mesh.castShadow)mesh.customDepthMaterial=depth;
      else details.push(mesh);
    }
    ownTree(scope,root);
    const tide=classicWater(scope,parent,camera,renderer,details);
    root.add(tide.mesh);
    parent.background=new T.Color(0x49a4ef);parent.fog=new T.Fog(0x97cbd4,65,216);parent.add(root);
    return {setQuality(){},update(t){plants.vegetationTime.value=t;tide.update(t);},renderReflection:tide.renderReflection,
      getDiagnostics:()=>({treeCount:plants.treeCount,batches:pools.length,backend:'classic',reflectionTargetCount:1,
        waterMeshes:1,waterMeshCount:1,decorationColliders:0,disposed:scope.closed}),dispose};
  }catch(e){dispose();throw e;}
}
