import {residents} from '../aquarium-stock.js';
import {assetUrl} from '../release-assets.js';
import {createResourceScope} from '../scene-resources.js';

// The Blender armature points along local Y. The exporter puts the conversion
// to the gallery's Y-up frame on Head, leaving the other joints in bind space.
export function poseFish(root,spec){
  const bones={};
  const skeletons=new Set();
  root.traverse(o=>{
    if(o.isBone)bones[o.name]=o;
    if(o.isSkinnedMesh)skeletons.add(o.skeleton);
  });
  const {Back,Peduncle,Caudal,Dorsal,Jaw,PectoralL,PectoralR,VentralL,VentralR}=bones;
  const home=Dorsal.position.x,flat=spec.bottom;
  function animate(q){
    const a=q.amplitude,t=q.tail;
    Back.rotation.z=a*(flat?.23:.37)*Math.sin(t);
    Peduncle.rotation.z=a*.82*Math.sin(t-.82);
    Caudal.rotation.z=a*.92*Math.sin(t-1.69);
    Dorsal.scale.z=1-.8*q.fold;
    Dorsal.position.x=home+spec.length*q.fold*.084;
    const left=Math.sin(q.stroke-.37),right=Math.sin(q.stroke+.37);
    PectoralL.rotation.z=-(flat?.061:.38)*left;
    PectoralR.rotation.z=(flat?.061:.38)*right;
    PectoralL.rotation.x=(flat?.023:.117)*Math.cos(q.stroke);
    PectoralR.rotation.x=-PectoralL.rotation.x;
    VentralL.rotation.z=-.06*left;
    VentralR.rotation.z=.06*right;
    Jaw.rotation.y=q.gulp?-.17:-(flat?.018:.059)*(.5+.5*Math.sin(q.stroke*1.27));
  }
  return {root,animate,release(){
    root.removeFromParent();
    for(const s of skeletons)s.dispose();
  }};
}

// Load at aquarium entry only for species in the active warehouse or tank.
// Instances own their skeletons. One set of geometry, images and materials
// lives until the gallery closes, including while a transfer is undone.
export async function loadFishModels(stock){
  const files=new Set(stock.map(item=>residents[item.name]?.image).filter(Boolean));
  if(!files.size)return null;
  const [{GLTFLoader},{clone}]=await Promise.all([
    import('../vendor/addons/loaders/GLTFLoader.js'),
    import('../vendor/addons/utils/SkeletonUtils.js')
  ]);
  const templates=new Map(),loader=new GLTFLoader();
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  function dispose(){
    for(const model of templates.values()){
      model.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        o.skeleton.dispose();
        for(const map of [o.material.map,o.material.normalMap])map?.image?.close?.();
      });
      createResourceScope(model).dispose();
    }
    templates.clear();
  }
  try{
    const results=await Promise.allSettled([...files].map(async file=>{
      const response=await fetch(assetUrl('aquarium-models/'+file+'.glb'),{signal:controller.signal});
      if(!response.ok)throw Error('鱼只模型加载失败');
      const {scene}=await loader.parseAsync(await response.arrayBuffer(),'');
      templates.set(file,scene);
      scene.traverse(o=>{if(o.isSkinnedMesh&&o.material.transparent)o.material.forceSinglePass=true;});
    }));
    if(results.some(r=>r.status==='rejected'))throw Error('水族馆鱼只模型加载失败，请重试。');
    return {create:spec=>poseFish(clone(templates.get(spec.image)),spec),dispose};
  }catch(error){dispose();throw error;}
  finally{clearTimeout(timer);}
}
