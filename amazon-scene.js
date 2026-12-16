import {growRainforest} from './rendering/amazon/classic-grove.js';
import {buildBackwater} from './rendering/amazon/classic-backwater.js';
import * as THREE from './vendor/three.module.js';
import {AMAZON_CONFLUENCE,riverBank,riverBankOffset,riverHalfWidth,amazonWaterMaxZ} from './maps/amazon-confluence.js';
import {createResourceScope} from './scene-resources.js';

// Real geometry at meter scale; the reference image is never used as a scene backdrop.
export function createMap(parent,camera,renderer,config=AMAZON_CONFLUENCE,{sharedResources=new Set()}={}){
  const root=new THREE.Group();root.name='map-'+config.id;root.userData.stationX=config.spawn.position[0];parent.add(root);
  const previous={background:parent.background,fog:parent.fog,exposure:renderer.toneMappingExposure,auto:renderer.shadowMap.autoUpdate,dirty:renderer.shadowMap.needsUpdate};
  const targets=[];const forest=config.id==='amazon-flooded-forest';
  try{
    let seed=621831;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const range=(a,b)=>a+random()*(b-a),Y=new THREE.Vector3(0,1,0),dummy=new THREE.Object3D(),color=new THREE.Color();
    const platformShift=riverBankOffset(28,-1,config.water),waterEnd=amazonWaterMaxZ(config.water),waterSegments=145;

    const background=new THREE.Color(config.environment.background),fog=new THREE.Fog(config.environment.fog.color,forest?13:24,forest?104:131);
    parent.background=background;parent.fog=fog;renderer.toneMappingExposure=config.environment.exposure;
    const hemi=new THREE.HemisphereLight('#ebf5ef','#bb9673',2.62),sun=new THREE.DirectionalLight('#fff0ba',3.4);
    sun.position.set(-18,34,16);sun.target.position.set(0,0,0);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{left:-46,right:46,top:45,bottom:-45,near:1,far:110});sun.shadow.bias=-.00025;sun.shadow.normalBias=.035;const ambient=new THREE.AmbientLight('#bdcbce',.74);root.add(hemi,sun,sun.target,ambient);
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    function texture(paint,w=512,h=512,repeat=[1,1]){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;paint(canvas.getContext('2d'),w,h);
      const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(...repeat);map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return map;
    }
    const bark=texture((c,w,h)=>{
      c.fillStyle='#6a6042';c.fillRect(0,0,w,h);
      for(let i=0;i<900;i++){const x=range(0,w),y=range(0,h),r=range(1,5);c.fillStyle=i%3?'rgba(29,32,19,.18)':'rgba(184,171,116,.24)';c.fillRect(x,y,r,range(3,44));}
      for(let i=0;i<170;i++){const x=range(0,w);c.strokeStyle=i%3?'#393d29':'#9c956a';c.globalAlpha=range(.15,.6);c.lineWidth=range(.5,2.6);c.beginPath();c.moveTo(x,0);for(let y=0;y<=h;y+=16)c.lineTo(x+Math.sin(y*.025+i)*range(1,8),y);c.stroke();}c.globalAlpha=1;
      for(let i=0;i<180;i++){c.fillStyle=i%2?'#63744366':'#b4b29144';c.beginPath();c.ellipse(range(0,w),range(0,h),range(2,13),range(1,7),random()*6,0,7);c.fill();}
    },512,512,[2,3]);
    const wood=texture((c,w,h)=>{
      c.fillStyle='#866344';c.fillRect(0,0,w,h);
      for(let i=0;i<1300;i++){const y=range(0,h);c.strokeStyle=i%3?'rgba(46,42,29,.18)':'rgba(197,186,148,.23)';c.lineWidth=range(.3,2);c.beginPath();c.moveTo(0,y);for(let x=0;x<=w;x+=16)c.lineTo(x,y+Math.sin(x*.02+i)*range(1,5));c.stroke();}
      for(let i=0;i<14;i++){c.strokeStyle='#3c352345';c.beginPath();c.ellipse(range(0,w),range(0,h),range(7,28),range(1,4),0,0,7);c.stroke();}
    });
    const litter=texture((c,w,h)=>{
      c.fillStyle='#51462b';c.fillRect(0,0,w,h);
      for(let i=0;i<1300;i++){c.fillStyle=['#2c351f','#768040','#7a6741','#30291e','#a28c52'][i%5];c.globalAlpha=range(.2,.65);c.beginPath();c.ellipse(range(0,w),range(0,h),range(.5,7),range(.5,2),range(0,7),0,7);c.fill();}c.globalAlpha=1;
    });
    const standard=(tint,extra={})=>new THREE.MeshStandardMaterial({color:tint,roughness:.88,...extra});
    const barkMat=standard('#d4ccb0',{map:bark}),woodMat=standard('#b9b49f',{map:wood}),darkWood=standard('#786747',{map:wood});
    const metal=standard('#454c3e',{metalness:.32,roughness:.42}),soil=standard('#c1b28c',{map:litter,vertexColors:true});
    function mesh(geo,mat,p,s,parentNode=root){const m=new THREE.Mesh(geo,mat);if(p)m.position.set(...p);if(s)m.scale.set(...s);m.castShadow=m.receiveShadow=true;parentNode.add(m);return m;}
    const cube=new THREE.BoxGeometry(1,1,1),cylinder=new THREE.CylinderGeometry(1,1,1,10),sphere=new THREE.SphereGeometry(1,10,7);
    const pools=[];
    function pool(geo,mat,shadow=true,parentNode=root){const entries=[];const result={entries,add(p,s,r=null,tint=null){entries.push({p,s,r,tint});},finish(){if(!entries.length)return;const inst=new THREE.InstancedMesh(geo,mat,entries.length);for(let i=0;i<entries.length;i++){const e=entries[i];dummy.position.set(...e.p);dummy.scale.set(...e.s);dummy.rotation.set(0,0,0,"XYZ");if(e.r?.isQuaternion)dummy.quaternion.copy(e.r);else if(e.r)dummy.rotation.set(...e.r);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);if(e.tint)inst.setColorAt(i,color.set(e.tint));}inst.castShadow=shadow;inst.receiveShadow=true;inst.computeBoundingSphere();parentNode.add(inst);result.mesh=inst;}};pools.push(result);return result;}
    function beam(target,a,b,radius,taper=1,tint=null){const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),delta=to.clone().sub(from);target.add(from.clone().add(to).multiplyScalar(.5).toArray(),[radius,delta.length(),radius*taper],new THREE.Quaternion().setFromUnitVectors(Y,delta.normalize()),tint);}
    // Continuous meandering banks share the exact boundary used by fishing rules.
    for(const side of [-1,1]){
      const pos=[],uv=[],tints=[],indices=[],strips=[0,.45,1.5,4,12,30,75],segments=waterSegments;
      for(let j=0;j<=segments;j++){const z=config.water.minZ+(waterEnd-config.water.minZ)*j/segments;
        for(let i=0;i<strips.length;i++){const x=riverBank(z,side,config.water)+side*strips[i],height=i===0?-.13:i===1?.14:.34+Math.min(2,strips[i]*.025)+.12*Math.sin(x*.9+z*.4);pos.push(x,height,z);uv.push(x/4,z/4);color.set(i<2?'#c0b18a':i<4?'#98a06b':'#6f8057').multiplyScalar(range(.83,1.08));tints.push(color.r,color.g,color.b);
          if(i&&j){const n=j*strips.length+i;if(side===1)indices.push(n,n-strips.length,n-1,n-1,n-strips.length,n-strips.length-1);else indices.push(n,n-1,n-strips.length,n-1,n-strips.length-1,n-strips.length);}}
      }
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));g.setIndex(indices);g.computeVertexNormals();mesh(g,soil);
    }

    const grove=growRainforest({config,forest,range,pool,beam,barkMat,standard,waterEnd});
    const backwater=forest?buildBackwater({config,grove,range,beam,mesh,pool,standard}):null;
    // Both camps use station-local coordinates with the player at (-13, 28).
    const platformRoot=new THREE.Group();platformRoot.name=forest?'amazon-shore':'amazon-platform';platformRoot.position.x=config.spawn.position[0]+13;root.add(platformRoot);
    const platformMesh=(geo,mat,p,s,g=platformRoot)=>mesh(geo,mat,p,s,g);
    const platformBox=(mat,p,s,g=platformRoot)=>mesh(cube,mat,p,s,g);
    if(!forest){
      // Weathered wooden platform and fishing station from the reference.
      for(let i=0;i<20;i++)platformBox(woodMat,[-16,.46,24+i*.48],[11.7,.17,.455]);
      for(const x of [-21,-16,-10.5]){platformBox(darkWood,[x,.22,28.6],[.18,.24,10.4]);for(const z of [24,33.2])platformMesh(cylinder,barkMat,[x,-.05,z],[.13,.9,.13]);}
      const nailPool=pool(sphere,metal,false,platformRoot);for(let i=0;i<20;i++)for(const x of [-21,-16,-10.5])nailPool.add([x,.552,24+i*.48],[.018,.007,.018]);
      for(const x of [-17.5,-10.5]){platformBox(darkWood,[x,.95,24],[.14,1.0,.14]);platformBox(woodMat,[x,1.47,24],[.23,.07,.23]);}
      platformBox(darkWood,[-14,.83,24],[7,.07,.07]);
      for(const x of [-16.8,-11.55]){const rest=platformMesh(new THREE.TorusGeometry(.12,.018,6,14,Math.PI),metal,[x,1.20,24]);rest.rotation.z=Math.PI;}
    }
    const tackle=standard('#727958'),trim=standard('#493d28',{metalness:.35}),cushion=standard('#77785b',{roughness:1}),brass=standard('#b4a77b',{metalness:.35,roughness:.5});
    const chest=new THREE.Group();chest.name='amazon-tackle-seat';chest.position.set(...(forest?[-14.02,.34,25.08]:[-12.64,.55,25.42]));
    chest.scale.setScalar(forest ? .66 : .62);chest.rotation.y=Math.PI-.32;platformRoot.add(chest);
    platformBox(tackle,[0,.40,0],[1.5,.80,1.15],chest);platformBox(cushion,[0,.88,0],[1.58,.18,1.2],chest);
    for(const x of [-.72,.72])platformBox(trim,[x,.41,0],[.085,.86,1.18],chest);
    for(let j=0;j<3;j++){platformBox(trim,[0,.17+j*.23,-.585],[1.36,.024,.018],chest);platformBox(brass,[0,.25+j*.23,-.61],[.27,.045,.04],chest);}
    for(const x of [-.6,.6])platformBox(brass,[x,.64,-.62],[.08,.17,.055],chest);

    if(forest){
      // Canvas stool with crossed legs and a vacuum flask on the tackle case.
      for(const x of [-13.74,-13.16])for(const sign of [-1,1]){
        platformBox(metal,[x,.56,25.99],[.038,.72,.038]).rotation.x=sign*.78;
      }
      platformBox(cushion,[-13.45,.84,25.99],[.71,.066,.55]);
      platformMesh(cylinder,standard('#809488'),[.37,1.31,.09],[.14,.66,.14],chest);
      platformMesh(cylinder,brass,[.37,1.68,.09],[.14,.09,.14],chest);
    }
    const glass=standard('#edb65d',{transparent:true,opacity:.58,roughness:.2});
    if(!forest){
      const shelf=new THREE.Group();shelf.name='amazon-wood-shelf';shelf.position.set(-13.22,.55,24.62);shelf.scale.setScalar(.69);platformRoot.add(shelf);
      for(const x of [-1.1,1.1])for(const z of [-.36,.36])platformBox(darkWood,[x,.56,z],[.11,1.18,.11],shelf);
      for(const y of [.16,1.04])platformBox(woodMat,[0,y,0],[2.5,.12,.92],shelf);
      const jarLid=standard('#403e2d');
      for(let i=0;i<2;i++){const x=-.70+i*.5;platformMesh(cylinder,glass,[x,1.32,0],[.16,.42,.16],shelf);platformMesh(cylinder,jarLid,[x,1.55,0],[.18,.05,.18],shelf);platformMesh(cylinder,standard(i%2?'#9c7745':'#a6883f'),[x,1.25,0],[.13,.24,.13],shelf);}
      const thermos=standard('#7b9180',{metalness:.55,roughness:.3});platformMesh(cylinder,thermos,[.88,1.43,.04],[.15,.64,.15],shelf);platformMesh(cylinder,metal,[.88,1.77,.04],[.16,.07,.16],shelf);
      platformBox(tackle,[-.3,.43,.02],[1.14,.4,.65],shelf);
    }
    const lantern=new THREE.Group();lantern.name='amazon-lantern';lantern.position.set(...(forest?[-14.31,1.84,24.1]:[-12.99,1.31,24.62]));platformRoot.add(lantern);
    platformMesh(cylinder,metal,[0,.06,0],[.15,.10,.15],lantern);platformMesh(cylinder,glass,[0,.24,0],[.11,.30,.11],lantern);platformMesh(cylinder,metal,[0,.44,0],[.16,.08,.16],lantern);
    platformMesh(cylinder,standard('#ffe8a6',{emissive:'#ffc45d',emissiveIntensity:1}),[0,.22,0],[.076,.245,.076],lantern);

    platformMesh(new THREE.TorusGeometry(.104,.011,5,12,Math.PI),metal,[0,.46,0],null,lantern);
    for(const x of [-.114,.114])platformBox(metal,[x,.246,0],[.018,.36,.022],lantern);
    platformMesh(cylinder,brass,[0,.395,0],[.125,.04,.125],lantern);
    if(!forest){
      const bucketMat=standard('#737958'),bucket=platformMesh(new THREE.CylinderGeometry(.28,.23,.49,20,1,true),bucketMat,[-11.56,.81,25.33]);bucket.material.side=THREE.DoubleSide;
      const bucketRim=platformMesh(new THREE.TorusGeometry(.28,.018,6,22),metal,[-11.56,1.06,25.33]);bucketRim.rotation.x=Math.PI/2;
      const bucketFill=platformMesh(new THREE.CircleGeometry(.24,22),standard('#2a3724',{roughness:.18}),[-11.56,.87,25.33]);bucketFill.rotation.x=-Math.PI/2;
      const handle=platformMesh(new THREE.TorusGeometry(.30,.009,6,20,Math.PI),metal,[-11.56,1.07,25.33]);handle.rotation.y=Math.PI/2;
    }
    // Landing net: a real hoop and sagging line mesh rather than a solid black disk.
    const net=new THREE.Group();net.name='amazon-landing-net';net.position.set(...(forest?[-13.24,1.18,23.85]:[-10.04,1.2,23.6]));
    net.rotation.set(...(forest?[.52,.05,1.04]:[.18,0,.13]));platformRoot.add(net);
    const hoop=platformMesh(new THREE.TorusGeometry(.43,.016,7,40),metal,null,null,net);hoop.rotation.x=Math.PI/2;
    const strings=[];for(let k=0;k<20;k++){const a=k*Math.PI/10;for(let j=0;j<5;j++){const r1=.43*(1-j/5),r2=.43*(1-(j+1)/5);strings.push(Math.cos(a)*r1,-.45*(j/5),Math.sin(a)*r1,Math.cos(a)*r2,-.45*((j+1)/5),Math.sin(a)*r2);}}
    for(let j=1;j<5;j++)for(let k=0;k<40;k++){const a=k*Math.PI/20,b=(k+1)*Math.PI/20,r=.43*(1-j/5);strings.push(Math.cos(a)*r,-.45*j/5,Math.sin(a)*r,Math.cos(b)*r,-.45*j/5,Math.sin(b)*r);}
    const ng=new THREE.BufferGeometry();ng.setAttribute('position',new THREE.Float32BufferAttribute(strings,3));net.add(new THREE.LineSegments(ng,new THREE.LineBasicMaterial({color:'#222b20',transparent:true,opacity:.8})));
    const netHandle=platformMesh(cylinder,woodMat,[-.9,0,0],[.025,1.0,.025],net);netHandle.rotation.z=Math.PI/2;

    // Batch the static planks, furniture and hardware in local camp space.
    platformRoot.updateMatrixWorld(true);
    const batches=new Map(),inverse=platformRoot.matrixWorld.clone().invert();
    platformRoot.traverse(o=>{
      if(o.geometry!==cube&&o.geometry!==cylinder)return;
      const key=o.geometry.id+'-'+o.material.id;
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(o);
    });
    for(const group of batches.values()){
      if(group.length<2)continue;
      const instances=new THREE.InstancedMesh(group[0].geometry,group[0].material,group.length);
      group.forEach((o,i)=>{
        instances.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
        o.removeFromParent();
      });
      instances.castShadow=instances.receiveShadow=true;
      platformRoot.add(instances);
    }
    // Same blue gradient and seeded white cloud banks as the first lake.
    // Sky randomness is independent of the bank and vegetation layout.
    let skySeed=17329;
    const skyRange=(a,b)=>{skySeed=(1664525*skySeed+1013904223)>>>0;return a+(b-a)*skySeed/4294967296;};
    const sky=mesh(new THREE.SphereGeometry(300,24,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 vDir;void main(){vec3 d=normalize(vDir);float h=clamp(d.y,0.,1.);vec3 c=mix(${forest?'vec3(.84,.89,.68),vec3(.19,.41,.42)':'vec3(1.,.90,.62),vec3(.052,.38,.78)'},smoothstep(0.,.35,h));float glow=pow(max(dot(d,normalize(vec3(-38.,62.,24.))),0.),32.);c+=vec3(.18,.13,.035)*glow;gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`}));sky.castShadow=false;sky.receiveShadow=false;sky.frustumCulled=false;
    const cloudPool=pool(new THREE.SphereGeometry(1,10,7),new THREE.ShaderMaterial({vertexShader:'varying vec3 cloudNormal;void main(){cloudNormal=normal;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 cloudNormal;void main(){float light=smoothstep(-.7,.65,normalize(cloudNormal).y-normalize(cloudNormal).x*.2);gl_FragColor=vec4(mix(vec3(.63,.77,.91),vec3(1.),light),1.);
      #include <colorspace_fragment>
    }`}),false);
    for(let i=0;i<14;i++){const a=skyRange(0,Math.PI*2),r=skyRange(105,170),x=Math.cos(a)*r,z=-15+Math.sin(a)*r,y=skyRange(34,56),s=skyRange(2.8,5.5);for(let j=0;j<7;j++)cloudPool.add([x+(j-3)*s*.95,y+Math.sin(j*.9)*s*.5,z+skyRange(-2,2)],[s*skyRange(.85,1.5),s*skyRange(.65,1.1),s*.8],null,'#ffffff');}

    // River water reflects the actual current scene. Reflection resolution/frequency are bounded.
    const reflectionTarget=new THREE.WebGLRenderTarget(...config.quality.fast.reflection,{depthBuffer:true});targets.push(reflectionTarget);
    const reflectionCamera=new THREE.PerspectiveCamera(),reflectionMatrix=new THREE.Matrix4(),lookDirection=new THREE.Vector3(),lookTarget=new THREE.Vector3();
    const uniforms={forest:{value:forest},time:{value:0},mirrorMap:{value:reflectionTarget.texture},mirrorMatrix:{value:reflectionMatrix}};
    const waterGeo=new THREE.BufferGeometry(),wp=[],wi=[];
    for(let j=0;j<=waterSegments;j++){const z=config.water.minZ+(waterEnd-config.water.minZ)*j/waterSegments;wp.push(riverBank(z,-1,config.water),0,z,riverBank(z,1,config.water),0,z);if(j){const n=j*2;wi.push(n,n+1,n-2,n+1,n-1,n-2);}}
    waterGeo.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));waterGeo.setIndex(wi);waterGeo.computeVertexNormals();
    const water=mesh(waterGeo,new THREE.ShaderMaterial({uniforms,transparent:forest,side:THREE.FrontSide,
      vertexShader:'varying vec3 vWorld;varying vec4 vMirror;uniform mat4 mirrorMatrix;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vMirror=mirrorMatrix*w;gl_Position=projectionMatrix*viewMatrix*w;}',

      fragmentShader:`
      uniform float time;
      uniform bool forest;
      uniform sampler2D mirrorMap;
      varying vec3 vWorld;
      varying vec4 vMirror;
      void main(){
        vec2 p=vWorld.xz;
        vec3 eye=normalize(cameraPosition-vWorld);
        float t=time*.63;
        float a=sin(p.y*3.8+p.x*1.89+t);
        float b=sin(p.x*3.6-p.y*6.2-t*1.8+.63*a);
        float ripple=a*.56+b*.27+sin(p.y*14.+p.x*6.2+2.3*t)*.17;
        vec2 uv=vMirror.xy/vMirror.w*.5+.5;
        uv+=vec2(.0021*b,.011*ripple)*(1.+eye.y);
        vec3 mirror=texture2D(mirrorMap,clamp(uv,.002,.998)).rgb;
        vec3 tea=forest?vec3(.039,.044,.016):vec3(.114,.051,.011);
        vec3 light=forest?vec3(.77,.82,.54):vec3(1.12,.66,.25);
        float path=pow(max(0.,dot(normalize(eye.xz),vec2(-.34,.94))),34.);
        vec3 color=mix(tea,mirror*light,.85-.44*eye.y);
        color+=light*path*(.085+.46*smoothstep(.64,.88,ripple))*(forest ? .34 : 1.);
        color+=light*.052*smoothstep(.8,.93,ripple);
        gl_FragColor=vec4(color,forest ? .87 : 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`}),[0,config.water.level,0]);water.castShadow=water.receiveShadow=false;
    if(forest){
      // Back the translucent surface with a dark riverbed, including the shoreline seam.
      const bed=mesh(new THREE.PlaneGeometry(470,490),new THREE.MeshBasicMaterial({color:'#191d0c',fog:false}),[35,-.95,0]);
      bed.rotation.x=-Math.PI/2;bed.castShadow=bed.receiveShadow=false;
    }
    const pads=pool(new THREE.CircleGeometry(1,14,.1,Math.PI*1.88),standard('#ffffff',{side:THREE.DoubleSide,roughness:.55}),false);

    for(let group=0;group<42;group++){
      const z=group===0?21:group===1?18:range(-77,42),side=group<2?-1:group%2?1:-1,inset=range(.65,2.8);
      for(let i=0;i<15;i++){
        const pz=z+range(-1.62,1.62),x=riverBank(pz,side,config.water)-side*Math.max(.24,inset+range(-.7,.7));
        const r=range(.086,.24);
        pads.add([x,.013+.001*i,pz],[r,r*.88,1],[-Math.PI/2,0,range(0,6)],['#799344','#acb950','#63863a'][i%3]);
      }
    }
    if(config.water.basin){
      // A low far bank closes the basin beyond the fog, rather than exposing another cut edge.
      const pos=[],uv=[],tints=[],indices=[],strips=[0,.45,2,8,30],steps=24;
      for(let j=0;j<strips.length;j++)for(let i=0;i<=steps;i++){
        const x=THREE.MathUtils.lerp(riverBank(waterEnd,-1,config.water),riverBank(waterEnd,1,config.water),i/steps),z=waterEnd+strips[j];
        pos.push(x,j===0?-.13:j===1?.14:.45,z);uv.push(x/4,z/4);color.set(j<2?'#c0b18a':'#6f8057');tints.push(color.r,color.g,color.b);
        if(i&&j){const n=j*(steps+1)+i;indices.push(n,n-steps-1,n-1,n-1,n-steps-1,n-steps-2);}
      }
      const cap=new THREE.BufferGeometry();cap.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));cap.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));cap.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));cap.setIndex(indices);cap.computeVertexNormals();mesh(cap,soil);
    }
    pools.forEach(p=>p.finish());
    sky.userData.weatherSky=true;cloudPool.mesh.userData.weatherCloud=true;

    const detail=[...grove.details.map(p=>p.mesh),pads.mesh,backwater?.weeds].filter(Boolean);
    const hidden=[];
    const resources=createResourceScope(root,{targets,shared:sharedResources});
    return {
      update(elapsed){if(resources.disposed)return;uniforms.time.value=elapsed;},
      setQuality(){}, // Low only. Higher tiers switch to a different scene.
      renderReflection({frame,fine,force=false,before=()=>{},after=()=>{}}){
        if(resources.disposed||(!force&&frame%config.quality[fine?'fine':'fast'].reflectionEvery!==0))return;
        reflectionCamera.copy(camera,false);reflectionCamera.position.y=2*config.water.level-camera.position.y;camera.getWorldDirection(lookDirection);lookTarget.copy(camera.position).add(lookDirection);lookTarget.y=2*config.water.level-lookTarget.y;reflectionCamera.up.set(0,-1,0);reflectionCamera.lookAt(lookTarget);reflectionCamera.updateMatrixWorld();reflectionMatrix.multiplyMatrices(reflectionCamera.projectionMatrix,reflectionCamera.matrixWorldInverse);
        const target=renderer.getRenderTarget(),visible=water.visible;

        for(const o of detail)if(o.visible){o.visible=false;hidden.push(o);}
        try{water.visible=false;before();renderer.setRenderTarget(reflectionTarget);renderer.render(parent,reflectionCamera);}
        finally{renderer.setRenderTarget(target);water.visible=visible;for(const o of hidden)o.visible=true;hidden.length=0;after();}
      },
      getDiagnostics:()=>({disposed:resources.disposed,decorationColliders:0,foliageCleanup:{removedUnsupportedInstances:grove.removedUnsupported,groundedPlants:true},treeCount:grove.treeCount,chairs:[],objects:root.children.length,reflectionSize:[reflectionTarget.width,reflectionTarget.height],platformShift,platformBounds:{...config.water.platform},riverWidthAtSpawn:2*riverHalfWidth(config.spawn.position[2],config.water),basin:config.water.basin?{...config.water.basin,width:config.water.basin.rightX-config.water.basin.leftX}:null,surfacePlantCount:pads.mesh.count,waterMeshCount:1,reflectionTargetCount:targets.length,waterSegments,waterEnd,
        ...(forest?{shorePosition:config.spawn.position,decorations:config.decorations,
          backwaterLogs:config.decorations.backwaterLogs.length,submergedGrassPatches:config.decorations.backwaterGrass.length,
          submergedGrassTop:backwater.submergedGrassTop}:{}),
        landmarks:forest?['open-backwater','natural-bank','folding-chair','tackle-box','hanging-lantern','landing-net','fallen-tree','submerged-log','floating-log','submerged-grass','dense-canopy']:['wood-platform','tackle-seat','wood-shelf','lantern','landing-net','buttress-roots','hanging-vines',...(config.water.basin?['right-water-basin']:[])]}),
      dispose(){if(resources.disposed)return;resources.dispose();if(parent.background===background)parent.background=previous.background;if(parent.fog===fog)parent.fog=previous.fog;renderer.toneMappingExposure=previous.exposure;renderer.shadowMap.autoUpdate=previous.auto;renderer.shadowMap.needsUpdate=previous.dirty;}
    };
  }catch(error){createResourceScope(root,{targets,shared:sharedResources}).dispose();parent.background=previous.background;parent.fog=previous.fog;renderer.toneMappingExposure=previous.exposure;renderer.shadowMap.autoUpdate=previous.auto;renderer.shadowMap.needsUpdate=previous.dirty;throw error;}
}
