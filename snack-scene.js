import * as T from './vendor/three.module.js';
import {SNACK_ROOM} from './maps/snack-room.js';
import {ResourceScope,ownTree} from './rendering/resources.js';
import {classicWater} from './rendering/island/water.js';
import {opticalWater} from './rendering/water.js';
import {wrapper,surface} from './rendering/snack/bag.js';
import {packs} from './rendering/snack/packaging.js';

const voidColor=0x566780;
const stats={waterMeshes:1,waterMeshCount:1,reflectionTargetCount:1,decorationColliders:0};
export function createMap(scene,camera,renderer){
  const scope=new ResourceScope(),root=new T.Group(),background=scene.background;
  function dispose(){
    if(scope.closed)return;
    root.removeFromParent();scene.background=background;scope.dispose();root.clear();
  }
  try{
    scene.background=new T.Color(voidColor);
    const fill=new T.HemisphereLight(0xe3efff,0xb6cadc,1.33);
    const key=new T.DirectionalLight(0xffefd8,2.05);
    key.position.set(-4,6,3);
    const packets=packs('low');
    root.add(fill,key,packets,wrapper('low'));
    ownTree(scope,root);
    const tide=classicWater(scope,scene,camera,renderer,[],surface(scope));
    tide.mesh.name='bag-water';root.add(tide.mesh);scene.add(root);
    return {
      update:tide.update,setQuality(){},renderReflection:tide.renderReflection,
      getDiagnostics:()=>({...stats,ambientFish:0,...packets.userData.counts,disposed:scope.closed,chairs:[],treeCount:0,backend:'classic'}),
      dispose
    };
  }catch(e){dispose();throw e;}
}

function water(scope,profile){
  return opticalWater(scope,profile,surface(scope),0,`
    vec3 tr=exp(-vec3(.67,.265,.21)*path);
    vec3 body=mix(vec3(.012,.123,.167),texture2D(sceneColor,uv).rgb,tr);
  `,'1.',{slope:'d*=1.25;'});
}

export async function createRealistic(options){
  const {createRealistic:shared}=await import('./rendering/scene.js');
  options.signal?.throwIfAborted();
  const tier=options.quality;
  const view=await shared({...options,visual:{
    MAP:SNACK_ROOM.config,CHAIRS:[],groundMaterial:false,
    lighting:{exposure:.94,environment:.57,intensity:2.25,sun:[-25,46,6],
      target:[0,0,-20],hemisphere:['#e7f1ff','#826948',.56]},
    fog:[voidColor,56,145],water,
    terrain:scope=>ownTree(scope,wrapper(tier)),
    vegetation:({scope})=>{
      const root=ownTree(scope,packs(tier));
      return {root,diagnostics:{...root.userData.counts,...stats,treeCount:0,batches:root.children.length}};
    },
    // Keep the shared film and tackle without adding the lake's animal life.
    habitat:()=>()=>{},
    diagnostics:(_,root)=>({ambientFish:root.getObjectByName('ambient-shoal')?.count??0})
  }});
  // Use HDR lighting on the foil without drawing the outdoor sky or weather.
  view.scene.background=new T.Color(voidColor);
  view.setLight('day');
  return view;
}
