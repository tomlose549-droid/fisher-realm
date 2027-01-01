import {residents} from '../aquarium-stock.js';
import {assetUrl} from '../release-assets.js';
import {createResourceScope} from '../scene-resources.js';
import * as T from '../vendor/three.module.js';

// Reconstruct old exports once, on first display. Use the original full
// resolution relief for scale edges. Store metal/roughness in RG8, sharing
// one target among all instances of this species, including undo/redo.
function detailMap(renderer,m,targets){
  const old=m.roughnessMap;
  if(!renderer||!old||!m.normalMap||old.image.width>=1024&&old.image.height>=512)return false;
  const target=new T.WebGLRenderTarget(1024,512,{format:T.RGFormat,depthBuffer:false,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  targets.push(target);
  const scene=new T.Scene(),previous=renderer.getRenderTarget();
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{base:{value:old},relief:{value:m.normalMap}},
    vertexShader:'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D base,relief;
      varying vec2 at;
      void main(){
        vec2 mr=texture2D(base,at).bg;
        vec2 slope=texture2D(relief,at).rg*2.-1.;
        float rim=smoothstep(.02,.42,length(slope));
        gl_FragColor=vec4(mr.x*(1.15-.65*rim),clamp(mr.y+.12*rim-.038,.19,.92),0.,1.);
      }`
  }));
  quad.frustumCulled=false;
  scene.add(quad);
  try{
    renderer.setRenderTarget(target);
    renderer.render(scene,new T.OrthographicCamera(-1,1,1,-1,0,1));
  }finally{
    renderer.setRenderTarget(previous);
    quad.geometry.dispose();quad.material.dispose();
  }
  m.roughnessMap=target.texture;
  m.metalnessMap=null;
  old.dispose();old.image?.close?.();
  return true;
}

// Map the incident ray into the cornea's own UV frame, including the
// mirrored eye. Recess the iris while the outer reflection stays on the dome.
function cornea(m){
  m.roughness=.115;
  m.customProgramCacheKey=()=>'gallery-cornea';
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 dxEye=dFdx(-vViewPosition),dyEye=dFdy(-vViewPosition);
      vec2 duEye=dFdx(vMapUv),dvEye=dFdy(vMapUv);
      float hand=sign(duEye.x*dvEye.y-duEye.y*dvEye.x);
      vec3 axisU=hand*normalize(dxEye*dvEye.y-dyEye*duEye.y);
      vec3 axisV=hand*normalize(dyEye*duEye.x-dxEye*dvEye.x);
      vec3 viewEye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
      vec2 ray=vec2(dot(axisU,viewEye),dot(axisV,viewEye));
      float edge=length(vMapUv-.5)*2.;
      vec2 irisUV=vMapUv-ray*(.076+.027*edge)*(1.-smoothstep(.62,.95,edge));
      diffuseColor*=texture2D(map,irisUV);
    `);
  };
}

// Rest-space pores stay attached to lips and barbels. The two overlapping
// caustic fields are projected in world space, after skinning.
function finishFish(mesh,spec,renderer,time,targets){
  let m=mesh.material;
  const part=m.name.split(' ').at(-1);
  const skin=part==='Skin',face=part==='Face',fins=part==='Fins';
  const coat=skin&&!spec.bottom;
  if(coat){
    const physical=new T.MeshPhysicalMaterial();
    T.MeshStandardMaterial.prototype.copy.call(physical,m);
    physical.defines={STANDARD:'',PHYSICAL:''};
    const gar=spec.motion==='florida'||spec.motion==='longnose';
    const smooth=['channel','bullhead','whitecat','walking','eel'].includes(spec.motion);
    physical.clearcoat=gar?.19:smooth?.32:.44;
    physical.clearcoatRoughness=gar?.34:smooth?.295:.21;
    physical.clearcoatNormalMap=m.normalMap;
    physical.clearcoatNormalScale.copy(m.normalScale).multiplyScalar(.29);
    m.dispose();m=mesh.material=physical;
  }
  const packed=skin&&detailMap(renderer,m,targets);
  if(fins)m.forceSinglePass=true;
  if(face)m.roughness=spec.bottom?.54:.37;
  if(part==='Eye'){cornea(m);return;}
  m.customProgramCacheKey=()=>['gallery',part,coat,packed].join('-');
  m.onBeforeCompile=shader=>{
    shader.uniforms.rippleTime=time;
    const varying='varying vec3 waterPoint; varying vec3 restPoint;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      waterPoint=(modelMatrix*vec4(transformed,1.)).xyz;
      restPoint=position;`);
    let fs=varying+'uniform float rippleTime;\n'+shader.fragmentShader;
    if(packed)fs=fs.replace('#include <metalnessmap_fragment>','float metalnessFactor=metalness*texelRoughness.r;');
    if(face)fs=fs.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 pore=restPoint*1630.;
      float fade=1.-smoothstep(.85,3.2,length(fwidth(pore)));
      vec3 grain=sin(pore.zxy+1.7*sin(pore.yzx))*cos(pore.xyz*.69);
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 poreS=cross(dy,normal),poreT=cross(normal,dx);
      float det=dot(dx,poreS);
      vec3 slope=dot(grain,dFdx(restPoint))*poreS+dot(grain,dFdy(restPoint))*poreT;
      normal=normalize(normal-.11*fade*sign(det)*slope/max(1.e-12,abs(det)));
      roughnessFactor=clamp(roughnessFactor+.087*grain.y*fade
        +.06*sin(dot(restPoint,vec3(253.,437.,367.))),.24,.72);`);
    if(coat)fs=fs.replace('#include <lights_physical_fragment>',`
      float edge=1.-abs(dot(normal,isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition)));
      float shift=dot(normal,vec3(.38,.87,.32))+.25*edge;
      vec3 pearl=.5+.5*cos(5.*shift+vec3(3.1,.3,1.2));
      diffuseColor.rgb*=1.+(.11+.27*edge*edge)*(pearl-.32);
      #include <lights_physical_fragment>`);
    if(fins)fs=fs.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        float back=max(0.,-dot(normal,directionalLights[0].direction));
        // The atlas' alpha tapers towards the free margin. Compensate for
        // that taper to keep the supporting rays opaque all the way out.
        float tip=fract(2.*(1.-vMapUv.y));
        float web=1.-smoothstep(.885,.971,diffuseColor.a+.195*tip);
        outgoingLight+=directionalLights[0].color*diffuseColor.rgb*web*(.08+.59*back);
        diffuseColor.a=mix(.985,diffuseColor.a*(.91-.18*back),web);
      #endif
      #include <opaque_fragment>`);
    if(skin||face||fins)fs=fs.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        vec2 p=(waterPoint.xz+waterPoint.y*vec2(.32,-.44))*31.;
        float t=rippleTime*.68;
        vec2 w=p+1.02*sin(p.yx*.77+t)+.64*cos(p*.54-t);
        float seam=abs(sin(w.x+t)+cos(w.y-.62*t)+.61*sin(.73*w.x+.86*w.y-t));
        float line=1.-smoothstep(.0,.33+fwidth(seam),seam);
        float weight=max(0.,dot(normal,directionalLights[0].direction));
        outgoingLight*=1.+(line-.19)*weight*.34*vec3(.72,.97,1.);
      #endif
      #include <opaque_fragment>`);
    shader.fragmentShader=fs;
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
  const {Loin,Wrist,FanTip,GillL,GillR,PectoralLTip,PectoralRTip}=bones;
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
    if(sucker)Jaw.rotation.y=-.074*q.gulp-.009*(1+q.breathing);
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
    if(GillL){
      // Opposite pump phases. During a strike the opercula close to build suction.
      const pump=(1-q.breathing)*.5*(1-q.gulp);
      const open=(flat?.025:gar?.037:.079)*pump;
      GillL.rotation.z=-open;
      GillR.rotation.z=open;
      const softness=flat||pike||gar?.045:.24;
      PectoralLTip.rotation.z=softness*spread*(left-Math.sin(q.stroke-offset-.84));
      PectoralRTip.rotation.z=softness*spread*(Math.sin(q.stroke+offset-.84)-right);
      PectoralLTip.rotation.x=.048*softness*Math.sin(q.stroke-1.1);
      PectoralRTip.rotation.x=-.048*softness*Math.sin(q.stroke-.42);
      if(!spine){
        // Distribute the existing species-specific bend over six joints.
        // Preserve total turning angle and send the recoil into the fin tip.
        const back=Back.rotation.z,tail=Peduncle.rotation.z,fan=Caudal.rotation.z;
        const lag=a*(flat?.072:.16)*Math.cos(t-1.58);
        Back.rotation.z=.69*back;
        Loin.rotation.z=.31*back+.22*tail;
        Peduncle.rotation.z=.56*tail;
        Wrist.rotation.z=.22*tail+.15*fan+lag;
        Caudal.rotation.z=.62*fan;
        FanTip.rotation.z=.23*fan-lag+.15*a*Math.sin(t-2.77);
      }
    }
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
  const templates=new Map(),loader=new GLTFLoader(),finished=new Set();
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  function dispose(){
    for(const {model,targets} of templates.values()){
      model.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        o.skeleton.dispose();
        const m=o.material;
        for(const map of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap,m.aoMap]))map?.image?.close?.();
      });
      createResourceScope(model,{targets}).dispose();
    }
    templates.clear();finished.clear();
  }
  try{
    const results=await Promise.allSettled([...files].map(async file=>{
      const response=await fetch(assetUrl('aquarium-models/'+file+'.glb'),{signal:controller.signal});
      if(!response.ok)throw Error('鱼只模型加载失败');
      const {scene}=await loader.parseAsync(await response.arrayBuffer(),'');
      templates.set(file,{model:scene,targets:[]});
    }));
    if(results.some(r=>r.status==='rejected'))throw Error('水族馆鱼只模型加载失败，请重试。');
    return {create(spec,renderer,time={value:0}){
      const {model,targets}=templates.get(spec.image);
      if(!finished.has(model)){
        model.traverse(o=>{if(o.isSkinnedMesh)finishFish(o,spec,renderer,time,targets);});
        finished.add(model);
      }
      return poseFish(clone(model),spec);
    },dispose};
  }catch(error){dispose();throw error;}
  finally{clearTimeout(timer);}
}
