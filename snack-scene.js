import * as THREE from './vendor/three.module.js';

// No scenery, sky, ground mesh, water mesh or collision boundaries.
// The normal rods, landing net and transient water cues still use world coordinates.
export function createMap(scene){
  const background=scene.background;
  scene.background=new THREE.Color('#566780');
  const fill=new THREE.HemisphereLight(0xf4f8ff,0xb6cadc,1.8);
  const key=new THREE.DirectionalLight(0xfff2d9,2.1);
  key.position.set(-4,6,3);
  scene.add(fill,key);
  let disposed=false;
  return {
    update(){},setQuality(){},renderReflection(){},
    getDiagnostics:()=>({disposed,chairs:[],treeCount:0,backend:'empty'}),
    dispose(){
      if(disposed)return;
      disposed=true;scene.remove(fill,key);scene.background=background;
    }
  };
}
