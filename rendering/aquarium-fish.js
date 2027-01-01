import {residents} from '../aquarium-stock.js';
import {assetUrl} from '../release-assets.js';
import {createResourceScope} from '../scene-resources.js';

// A narrow reflection of the overhead fixture. Use the actual light colour,
// the bent surface normal and the view direction, including close-up ortho.
function reflectFixture(material){
  const eye=material.name.endsWith(' Eye');
  // Only the thin, exposed edges of scales catch the strip.
  // Pleco scutes are matte. Their raised keels use the PBR lighting alone.
  if(!eye&&(!material.name.endsWith(' Skin')||material.name==='leopard-pleco Skin'))return;
  material.customProgramCacheKey=()=>eye?'gallery-eye':'gallery-scales';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        vec3 ray=reflect(-geometryViewDir,normal);
        vec3 lightDir=directionalLights[0].direction;
        vec3 axis=normalize(cross(lightDir,abs(lightDir.z)>.999?vec3(0.,1.,0.):vec3(0.,0.,1.)));
        vec3 crossAxis=cross(axis,lightDir);
        float along=dot(axis,ray),across=dot(crossAxis,ray);
        float gloss=1.-smoothstep(.23,.435,roughnessFactor);
        float mask=smoothstep(.61,.92,dot(ray,lightDir));
        float line=exp(-across*across*${eye?'133.':'64.'}-along*along*${eye?'19.':'9.'});
        vec3 fixture=directionalLights[0].color*mask*line;
        outgoingLight+=fixture*gloss*${eye?'0.34':'0.059'};
      #endif
      #include <opaque_fragment>`);
  };
}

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
  const carp=spec.motion==='carp',nile=spec.motion==='nile',crappie=spec.motion==='crappie';
  const cat=spec.motion==='bullhead'||spec.motion==='whitecat',grass=spec.motion==='grass';
  const blue=spec.motion==='bluegill',disc=blue||spec.motion==='redear';
  const {motion}=spec;
  const pike=motion==='redfin'||motion==='chain',gar=motion==='florida'||motion==='longnose';
  const eel=motion==='eel',walking=motion==='walking',bow=motion==='bowfin',oscar=motion==='oscar';
  const channel=motion==='channel',bass=motion==='bass',sucker=motion==='sucker';
  const spine=eel||walking?Array.from({length:17},(_,i)=>bones['Wave'+(i+1)]):null;
  const ribbon=bow||oscar?Array.from({length:bow?13:7},(_,i)=>bones['Ribbon'+i]):null;
  const skirt=oscar?Array.from({length:7},(_,i)=>bones['Skirt'+i]):null;
  const fans=crappie?[0,1,2].map(i=>[bones['Sail'+i],bones['Anal'+i]]):null;
  function animate(q){
    const a=q.amplitude,t=q.tail,bend=q.curve;
    // A turning fish leads with its head. The plates restrict movement in
    // the pleco's trunk, so most of the trailing curve is in its peduncle.
    Back.rotation.z=a*(flat?.18:carp?.51:nile?.24:.39)*Math.sin(t)-bend*(flat?.095:.31);
    Peduncle.rotation.z=a*.82*Math.sin(t-.82)-bend*(flat?.39:.32);
    Caudal.rotation.z=a*.92*Math.sin(t-1.69)-bend*.23;
    if(pike){
      const c=q.coil;
      Back.rotation.z=.72*c+.51*a*Math.sin(t)-.22*bend;
      Peduncle.rotation.z=-1.32*c+1.14*a*Math.sin(t-1.2)-.37*bend;
      Caudal.rotation.z=.92*c+1.2*a*Math.sin(t-2.4)-.27*bend;
    }else if(gar){
      Back.rotation.z=-.62*q.snap-.12*bend+.049*a*Math.sin(t);
      Peduncle.rotation.z=-.33*q.snap-.31*bend+.84*a*Math.sin(t-.67);
      Caudal.rotation.z=.29*q.snap-.33*bend+1.26*a*Math.sin(t-1.73);
    }else if(motion==='dempsey'||motion==='peacock'){
      Back.rotation.z=.19*a*Math.sin(t)-.24*bend;
      Peduncle.rotation.z=a*Math.sin(t-.99)-.37*bend;
      Caudal.rotation.z=1.17*a*Math.sin(t-2.13)-.28*bend;
    }else if(cat||channel){
      // A long travelling S, from the shoulder to the tail. Each pair
      // of barbels trails the head, with a small independent probing stroke.
      Back.rotation.z=a*(channel?.41:.79)*Math.sin(t)-bend*.22;
      Peduncle.rotation.z=a*1.19*Math.sin(t-1.83)-bend*.34;
      Caudal.rotation.z=a*1.13*Math.sin(t-3.38)-bend*.25;
      const sweep=.088*Math.sin(q.stroke*1.17)+.09*bend;
      bones.WhiskerL.rotation.z=sweep+.047*Math.sin(t*.8);
      bones.WhiskerR.rotation.z=sweep-.047*Math.sin(t*.8+.66);
      bones.WhiskerL.rotation.x=.031*Math.sin(q.stroke);
      bones.WhiskerR.rotation.x=.031*Math.cos(q.stroke);
    }else if(disc||grass||spec.motion==='perch'){
      Back.rotation.z=a*(grass?.46:.12)*Math.sin(t)-bend*.21;
      Peduncle.rotation.z=a*(grass?1.14:.94)*Math.sin(t-1.15)-bend*.34;
      Caudal.rotation.z=a*1.18*Math.sin(t-2.3)-bend*.26;
    }
    if(spine){
      // The local rotations are differences of adjacent tangent headings.
      // Integrating raw sine offsets would rotate the whole tail as one rod.
      let previous=0;
      for(let i=0;i<spine.length;i++){
        const u=(i+1)/spine.length;
        const gain=eel?.53+.85*q.drive:.28+.62*q.drive;
        const heading=gain*(.13+.87*u)*Math.sin(q.wave-u*(eel?13.3:9.1))-.72*bend*u;
        spine[i].rotation.z=heading-previous;
        previous=heading;
      }
      if(walking){
        bones.WhiskerL.rotation.z=.088*Math.sin(q.stroke)+.095*bend;
        bones.WhiskerR.rotation.z=.09*Math.cos(q.stroke)+.095*bend;
        bones.WhiskerL.rotation.x=.047*Math.cos(t);
        bones.WhiskerR.rotation.x=.047*Math.sin(t);
      }
    }
    if(ribbon){
      for(let i=0;i<ribbon.length;i++){
        const phase=bow?q.wave-i*.94:q.stroke*1.67-i*.75;
        ribbon[i].rotation.x=(bow?.43:.19)*Math.sin(phase);
        ribbon[i].scale.z=1+(bow?.23:.066)*Math.cos(phase);
        if(skirt)skirt[i].rotation.x=-.18*Math.sin(phase+.65);
      }
      if(bow){
        Back.rotation.z*=.42;
        Peduncle.rotation.z*=.73;
        Caudal.rotation.z*=.79;
      }
    }
    Peduncle.rotation.y=flat?-.043-.019*Math.sin(t*.61):.026*Math.sin(t*.76);
    Dorsal.scale.z=1-.8*q.fold;
    Dorsal.rotation.x=.032*Math.sin(t-.57)+.085*bend;
    Dorsal.position.x=home+spec.length*q.fold*.084;
    // Pass a small travelling wave from the leading rays to both fan edges.
    if(fans)for(let i=0;i<fans.length;i++){
      const [upper,lower]=fans[i],phase=q.stroke*2.7-i*1.39;
      const flex=(.042+.025*q.settle)*(1+i*.22);
      upper.rotation.x=flex*Math.sin(phase);
      lower.rotation.x=-flex*Math.sin(phase+.64);
    }
    const spread=cat||channel||walking||sucker?.071:eel?.092:bass?.139:oscar?.214:grass?.134:disc?.36-.19*q.drive:spec.motion==='perch'?.165:flat?.047+.18*q.drive:crappie?.11:carp?.15:nile?.23:.29+.09*q.settle-.14*q.drive;
    const offset=blue?.73+.73*Math.sin(t*.63):.37+.19*Math.sin(t*.48);
    const left=Math.sin(q.stroke-offset),right=Math.sin(q.stroke+offset);
    const flare=cat?.031:flat?0:carp?.18:crappie?.09:.11*q.settle-.095*q.drive;
    PectoralL.rotation.z=-(flare+spread*left)+.13*bend;
    PectoralR.rotation.z=flare+spread*right+.13*bend;
    if(flat){
      // Brace the paired fins against the substrate, then lift them on the
      // power stroke. The jaw stays sealed until the fish pushes off.
      const brace=.052*q.settle-.095*q.drive;
      PectoralL.rotation.x=brace+.016*Math.cos(q.stroke-offset);
      PectoralR.rotation.x=-brace-.016*Math.cos(q.stroke+offset);
      VentralL.rotation.x=.036*q.settle-.06*q.drive;
      VentralR.rotation.x=-VentralL.rotation.x;
    }else{
      const lift=cat||channel||walking||sucker?.037:disc?.235:crappie?.048:carp?.078:nile?.11:.14;
      PectoralL.rotation.x=lift*Math.cos(q.stroke-offset)+.052*bend;
      PectoralR.rotation.x=-lift*Math.cos(q.stroke+offset)+.052*bend;
    }
    VentralL.rotation.z=-.06*left;
    VentralR.rotation.z=.06*right;
    Jaw.rotation.y=-.17*q.gulp-(flat?.014*(1-q.settle):.066)*(.5+.5*q.breathing);
    if(carp)Jaw.rotation.y=-q.jaw;
    if(sucker)Jaw.rotation.y=-.074*q.gulp;
    if(bass)Jaw.rotation.y=-.49*q.gulp-.042*(.5+.5*q.breathing);
    if(pike||gar){
      // Keep the body and paired fins nearly motionless between strikes.
      const flutter=(pike?.13:.22)+.45*Math.abs(bend);
      for(const fin of [PectoralL,PectoralR,VentralL,VentralR]){
        fin.rotation.x*=flutter;
        fin.rotation.z*=flutter;
      }
      Peduncle.rotation.y*=.13;
      Jaw.rotation.y=-.013*(.5+.5*q.breathing)-.146*q.gulp;
    }
    if(motion==='peacock')Jaw.rotation.y-=.18*q.gulp;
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
        const m=o.material;
        for(const map of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap]))map?.image?.close?.();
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
      scene.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        if(o.material.transparent)o.material.forceSinglePass=true;
        reflectFixture(o.material);
      });
    }));
    if(results.some(r=>r.status==='rejected'))throw Error('水族馆鱼只模型加载失败，请重试。');
    return {create:spec=>poseFish(clone(templates.get(spec.image)),spec),dispose};
  }catch(error){dispose();throw error;}
  finally{clearTimeout(timer);}
}
