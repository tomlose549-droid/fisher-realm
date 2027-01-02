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
  const photo=m.userData.photoProjection===true;
  const coat=skin&&!spec.bottom;
  if(photo){
    if(m.map)m.map.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()??1);
    // The pupil is recessed geometry under a separate glossy dome.
    if(part==='Cornea'){
      m.depthWrite=false;m.envMapIntensity=.55;
      m.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
          float edge=1.-abs(dot(normal,isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition)));
          float glint=length(reflectedLight.directSpecular+reflectedLight.indirectSpecular);
          diffuseColor.a=.008+.23*pow(edge,3.)+.78*smoothstep(.16,.72,glint);
          #include <opaque_fragment>`);
      };
      return;
    }
    if(part==='Eye'){
      m.roughness=.46;m.envMapIntensity=.035;
      m.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
          outgoingLight*=smoothstep(.001,.04,length(diffuseColor.rgb));
          #include <opaque_fragment>`);
      };
      return;
    }
    if(fins)m.depthWrite=false;
  }
  if(coat){
    const physical=new T.MeshPhysicalMaterial();
    T.MeshStandardMaterial.prototype.copy.call(physical,m);
    physical.defines={STANDARD:'',PHYSICAL:''};
    const gar=spec.motion==='florida'||spec.motion==='longnose';
    const smooth=['channel','bullhead','whitecat','walking','eel'].includes(spec.motion);
    physical.clearcoat=photo?.18:gar?.19:smooth?.32:.44;
    physical.clearcoatRoughness=photo?.315:gar?.34:smooth?.295:.21;
    if(photo)physical.envMapIntensity=.57;
    physical.clearcoatNormalMap=m.normalMap;
    physical.clearcoatNormalScale.copy(m.normalScale).multiplyScalar(.29);
    m.dispose();m=mesh.material=physical;
  }
  const packed=skin&&detailMap(renderer,m,targets);
  if(fins)m.forceSinglePass=true;
  if(face)m.roughness=spec.bottom?.54:.37;
  if(part==='Eye'){cornea(m);return;}
  m.customProgramCacheKey=()=>['gallery',part,coat,packed,photo].join('-');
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
        float tip=${photo?'0.':'fract(2.*(1.-vMapUv.y))'};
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
    if(photo){
      // The gallery itself is untone-mapped. Apply Three's ACES curve only
      // to these de-lit textures, before the renderer's sRGB conversion.
      shader.uniforms.toneMappingExposure={value:1};
      if(skin)fs=fs.replace('#include <opaque_fragment>',`
        // Limit the reflected veil over the low-albedo ocelli and bars.
        outgoingLight*=mix(.52,1.,smoothstep(.012,.20,length(diffuseColor.rgb)));
        #include <opaque_fragment>`);
      fs='#ifndef TONE_MAPPING\n#include <tonemapping_pars_fragment>\n#endif\n'+fs;
      fs=fs.replace('#include <tonemapping_fragment>',`
        #ifdef TONE_MAPPING
          #include <tonemapping_fragment>
        #else
          vec3 aces=ACESFilmicToneMapping(gl_FragColor.rgb*1.05);
          gl_FragColor.rgb=max(vec3(0.),mix(vec3(dot(aces,vec3(.213,.715,.072))),aces,1.13));
        #endif`);
    }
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
  const axis=Loin?[Back,Loin,Peduncle,Wrist,Caudal,FanTip]:[Back,Peduncle,Caudal];
  const stations=Loin?[0,1,2,3,4,5]:[1,3,5];
  // Tangent envelopes from shoulder to caudal margin. The front of a gar
  // stays stiff, while catfish send a longer S wave through the trunk.
  const sweep=gar?[.025,.09,.35,.98,1.76,2.24]:
    flat?[.08,.21,.58,1.04,1.56,1.9]:
    pike?[.35,.56,.94,1.46,2.02,2.46]:
    cat||channel?[.48,.87,1.22,1.51,1.76,2.1]:
    grass||carp?[.29,.56,.91,1.36,1.84,2.13]:
    motion==='dempsey'||motion==='peacock'||bass?[.13,.38,.81,1.26,1.92,2.46]:
    [.16,.39,.73,1.19,1.69,2.02];
  const flex=gar?[.042,.13,.29,.56,.86,1.04]:
    flat?[.065,.16,.4,.66,.92,1.09]:[.24,.48,.71,.92,1.09,1.18];
  const lag=cat||channel?4.35:pike?3.6:gar?2.34:grass?3.24:2.91;
  const coilShape=[.62,.73,-.12,-.61,-.16,.32];
  const strikeShape=[-.41,-.68,-.84,-.87,-.79,-.62];
  function animate(q){
    const a=q.amplitude,t=q.tail,bend=q.curve;
    const mid=q.midBend??bend,trail=q.trailing??bend,brake=q.brake??0;
    if(!spine){
      let previous=0;
      for(let i=0;i<axis.length;i++){
        const j=stations[i];
        const u=j/5;
        const phase=t-lag*u-.24*u*u;
        const wave=Math.sin(phase)+.083*Math.sin(2*phase+.34*q.stroke);
        // Each rotation is relative to the previous tangent. Interpolating
        // steering separately lets the tail finish a turn after the head.
        const steering=(1-u)*(1-u)*bend+2*u*(1-u)*mid+u*u*trail;
        let heading=a*sweep[j]*wave-flex[j]*steering;
        if(pike)heading+=q.coil*coilShape[j];
        if(gar)heading+=q.snap*strikeShape[j];
        if(bow)heading*=.67;
        axis[i].rotation.z=heading-previous;
        previous=heading;
      }
    }
    if(cat||channel){
      const probe=.088*Math.sin(q.stroke*1.17)+.09*bend;
      bones.WhiskerL.rotation.z=probe+.047*Math.sin(t*.8);
      bones.WhiskerR.rotation.z=probe-.047*Math.sin(t*.8+.66);
      bones.WhiskerL.rotation.x=.031*Math.sin(q.stroke);
      bones.WhiskerR.rotation.x=.031*Math.cos(q.stroke);
    }
    if(spine){
      // The local rotations are differences of adjacent tangent headings.
      // Integrating raw sine offsets would rotate the whole tail as one rod.
      let previous=0;
      for(let i=0;i<spine.length;i++){
        const u=(i+1)/spine.length;
        const gain=eel?.53+.85*q.drive:.28+.62*q.drive;
        const steering=(1-u)*(1-u)*bend+2*u*(1-u)*mid+u*u*trail;
        const heading=gain*(.13+.87*u)*Math.sin(q.wave-u*(eel?13.3:9.1))-1.26*u*steering;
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
    }
    // Small pitch at the wrist exposes a different part of the fin on
    // each sweep. Keep the armoured fish's lower tail off the substrate.
    Peduncle.rotation.y=flat?-.043-.019*Math.sin(t*.61):
      (pike||gar?.009:.021)*Math.sin(t*.76)+a*.115*Math.sin(t-1.23);
    if(Wrist)Wrist.rotation.y=.088*a*Math.sin(t-2.2);
    if(FanTip)FanTip.rotation.x=.12*a*Math.sin(t-2.75);
    Dorsal.scale.z=1-.66*q.fold;
    Dorsal.rotation.x=.032*Math.sin(t-.57)+.085*bend;
    Dorsal.position.x=home+spec.length*q.fold*.049;
    // Pass a small travelling wave from the leading rays to both fan edges.
    if(fans)for(let i=0;i<fans.length;i++){
      const [upper,lower]=fans[i],phase=q.stroke*2.7-i*1.39;
      const flex=(.042+.025*q.settle)*(1+i*.22);
      upper.rotation.x=flex*Math.sin(phase);
      lower.rotation.x=-flex*Math.sin(phase+.64);
    }
    const spread=cat||channel||walking||sucker?.071:eel?.092:bass?.139:oscar?.214:grass?.134:disc?.36-.19*q.drive:spec.motion==='perch'?.165:flat?.047+.18*q.drive:crappie?.11:carp?.15:nile?.23:.29+.09*q.settle-.14*q.drive;
    const offset=blue?.73+.73*Math.sin(t*.63):.37+.19*Math.sin(t*.48);
    // The recovery stroke folds close to the flank. Both fins cup out to
    // brake, but only the inside fin opens widely when steering.
    const l=q.stroke-offset,r=q.stroke+offset;
    const left=Math.sin(l+.24*Math.sin(l)),right=Math.sin(r+.24*Math.sin(r));
    const flare=(cat?.031:flat?0:carp?.18:crappie?.09:.11*q.settle-.095*q.drive)
      +brake*(flat?.043:disc?.31:.23);
    const rudder=flat?.08:disc?.26:.18;
    PectoralL.rotation.z=-(flare+spread*left)+rudder*bend;
    PectoralR.rotation.z=flare+spread*right+rudder*bend;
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
      PectoralL.rotation.x=lift*Math.cos(l)+.052*bend+.086*brake;
      PectoralR.rotation.x=-lift*Math.cos(r)+.052*bend-.086*brake;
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
      const softness=flat||pike||gar?.11:.34;
      PectoralLTip.rotation.z=softness*spread*(left-Math.sin(q.stroke-offset-.84));
      PectoralRTip.rotation.z=softness*spread*(Math.sin(q.stroke+offset-.84)-right);
      PectoralLTip.rotation.x=.048*softness*Math.sin(q.stroke-1.1);
      PectoralRTip.rotation.x=-.048*softness*Math.sin(q.stroke-.42);
    }
  }
  return {root,animate,release(){
    root.removeFromParent();
    for(const s of skeletons)s.dispose();
  }};
}

// One cache per visit. Inventory entries are metadata only. Start the loader
// and download a species only for a visible resident or a placement request.
export function createFishLibrary(){
  const templates=new Map(),pending=new Map(),controllers=new Set(),queue=[];
  let closed=false,addons;
  function release({model,targets}){
    model.traverse(o=>{
      if(!o.isSkinnedMesh)return;
      o.skeleton.dispose();
      const m=o.material;
      for(const map of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap,m.aoMap]))map?.image?.close?.();
    });
    createResourceScope(model,{targets}).dispose();
  }
  async function fetchModel(file){
    const controller=new AbortController(),{signal}=controller;
    controllers.add(controller);
    const timer=setTimeout(()=>controller.abort(),20000);
    try{
      addons??=Promise.all([
        import('../vendor/addons/loaders/GLTFLoader.js'),
        import('../vendor/addons/utils/SkeletonUtils.js')
      ]);
      const [response,[{GLTFLoader},{clone}]]=await Promise.all([
        fetch(assetUrl('aquarium-models/'+file+'.glb'),{signal}),addons
      ]);
      if(!response.ok)throw Error('鱼只模型加载失败');
      const buffer=await response.arrayBuffer();
      signal.throwIfAborted();
      const {scene:model}=await new GLTFLoader().parseAsync(buffer,'');
      const template={model,clone,targets:[],finished:false};
      // Image decoding and GLTF parsing cannot be interrupted by abort().
      if(signal.aborted){release(template);signal.throwIfAborted();}
      templates.set(file,template);
    }finally{
      clearTimeout(timer);controllers.delete(controller);
    }
  }
  function pump(){
    while(!closed&&controllers.size<2&&queue.length){
      const {file,resolve,reject}=queue.shift();
      fetchModel(file).finally(()=>{pending.delete(file);pump();}).then(resolve,reject);
    }
  }
  function load(name){
    const file=residents[name].image;
    if(closed)return Promise.reject(new DOMException('Gallery closed','AbortError'));
    if(templates.has(file))return Promise.resolve();
    if(!pending.has(file)){
      pending.set(file,new Promise((resolve,reject)=>queue.push({file,resolve,reject})));
      pump();
    }
    return pending.get(file);
  }
  function dispose(){
    if(closed)return;
    closed=true;
    for(const c of controllers)c.abort();
    for(const job of queue)job.reject(new DOMException('Gallery closed','AbortError'));
    queue.length=0;pending.clear();
    for(const template of templates.values())release(template);
    templates.clear();
  }
  return {load,has:name=>templates.has(residents[name].image),dispose,
    create(spec,renderer,time={value:0}){
      const template=templates.get(spec.image);
      const {model,targets,clone}=template;
      if(!template.finished){
        model.traverse(o=>{if(o.isSkinnedMesh)finishFish(o,spec,renderer,time,targets);});
        template.finished=true;
      }
      return poseFish(clone(model),spec);
    }};
}

// Explicit batch loading for the model viewer and animation checks.
export async function loadFishModels(stock){
  const names=stock.map(item=>item.name).filter(name=>Object.hasOwn(residents,name));
  if(!names.length)return null;
  const models=createFishLibrary();
  try{await Promise.all(names.map(models.load));return models;}
  catch(error){models.dispose();throw error;}
}
