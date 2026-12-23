import * as T from './vendor/three.module.js';
import {SNACK_ROOM} from './maps/snack-room.js';
import {ResourceScope,ownTree} from './rendering/resources.js';
import {wrapper} from './rendering/snack/bag.js';
import {packs} from './rendering/snack/packaging.js';

const voidColor=0x566780;
const stats={waterMeshes:0,waterMeshCount:0,reflectionTargetCount:0,decorationColliders:0};
export function createMap(scene){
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
    scene.add(root);
    return {
      update(){},setQuality(){},renderReflection(){},
      getDiagnostics:()=>({...stats,ambientFish:0,...packets.userData.counts,disposed:scope.closed,chairs:[],treeCount:0,backend:'classic'}),
      dispose
    };
  }catch(e){dispose();throw e;}
}

export async function createRealistic(options){
  const {createRealistic:shared}=await import('./rendering/scene.js');
  options.signal?.throwIfAborted();
  const tier=options.quality;
  const view=await shared({...options,visual:{
    MAP:SNACK_ROOM.config,CHAIRS:[],groundMaterial:false,
    lighting:{exposure:.94,environment:.57,intensity:2.25,sun:[-25,46,6],
      target:[0,0,-20],hemisphere:['#e7f1ff','#826948',.56]},
    fog:[voidColor,56,145],water:false,
    terrain:scope=>ownTree(scope,wrapper(tier)),
    vegetation:({scope})=>{
      const root=ownTree(scope,packs(tier));
      return {root,diagnostics:{...root.userData.counts,...stats,treeCount:0,batches:root.children.length}};
    },
    diagnostics:(_,root)=>({ambientFish:root.getObjectByName('ambient-shoal')?.count??0})
  }});
  // Use HDR lighting on the foil without drawing the outdoor sky or weather.
  view.scene.background=new T.Color(voidColor);
  return view;
}
