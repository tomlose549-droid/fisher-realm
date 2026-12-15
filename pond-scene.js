import {plantGrove} from './rendering/pond-grove.js';
import * as THREE from './vendor/three.module.js';
import {SUMMER_POND,shorelinePoint,groundHeight} from './maps/summer-pond.js';
import {createResourceScope} from './scene-resources.js';

// A meter-based, fully navigable 3D scene; the reference image is not a backdrop.
export function createPond(parentScene, camera, renderer,config=SUMMER_POND,{sharedResources=new Set()}={}) {
  const scene=new THREE.Group();scene.name='map-'+config.id;parentScene.add(scene);
  const previous={background:parentScene.background,fog:parentScene.fog,exposure:renderer.toneMappingExposure,shadowAutoUpdate:renderer.shadowMap.autoUpdate,shadowNeedsUpdate:renderer.shadowMap.needsUpdate};
  const targets=[];
  try {
  const cameraOrigin=new THREE.Vector3(...config.spawn.position); // Distance statistics only; the factory owns camera placement.
  const background=new THREE.Color(config.environment.background),fog=new THREE.Fog(0x97cbd4,54,166);
  parentScene.background=background;parentScene.fog=fog;
  renderer.toneMappingExposure = config.environment.exposure;
  const hemi = new THREE.HemisphereLight('#d1ecff', '#b6a376', 1.77);
  const sun = new THREE.DirectionalLight('#fff0c7', 2.8);
  sun.position.set(-38, 62, 24);sun.target.position.set(0,0,-9);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-49,right:49,top:49,bottom:-49,near:1,far:155});
  sun.shadow.bias=-.00025;sun.shadow.normalBias=.045;
  scene.add(hemi,sun,sun.target);
  // The landscape is static. Bake its shadows once; animate water and foliage separately.
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  let seed=17329;
  function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
  const range=(a,b)=>a+random()*(b-a),Y=new THREE.Vector3(0,1,0);
  const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.91,...extra});
  const materials={bark:mat('#705338'),wood:mat('#9b7043'),darkWood:mat('#514135'),metal:mat('#293632',{metalness:.5,roughness:.45})};
  const boxGeometry=new THREE.BoxGeometry(1,1,1);
  function mesh(geometry,material,parent,position,scale){const m=new THREE.Mesh(geometry,material);if(position)m.position.set(...position);if(scale)m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  function box(parent,material,p,s){return mesh(boxGeometry,material,parent,p,s);}
  function beam(parent,a,b,r1,r2,material,sides=8){const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),d=end.clone().sub(start);const m=mesh(new THREE.CylinderGeometry(r2,r1,d.length(),sides),material,parent);m.position.copy(start).add(end).multiplyScalar(.5);m.quaternion.setFromUnitVectors(Y,d.normalize());return m;}
  const pools=[],dummy=new THREE.Object3D(),color=new THREE.Color();
  function pool(geometry,material,shadow=true){const entries=[];const p={entries,add(position,scale,rotation,tint){entries.push({position,scale,rotation,tint});},finish(){if(!entries.length)return;const inst=new THREE.InstancedMesh(geometry,material,entries.length);entries.forEach((e,i)=>{dummy.position.set(...e.position);dummy.scale.set(...e.scale);dummy.quaternion.identity();if(e.rotation?.isQuaternion)dummy.quaternion.copy(e.rotation);else if(e.rotation)dummy.rotation.set(...e.rotation);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);if(e.tint)inst.setColorAt(i,color.set(e.tint));});inst.castShadow=shadow;inst.receiveShadow=true;inst.computeBoundingSphere();scene.add(inst);p.mesh=inst;}};pools.push(p);return p;}
  // Saturated summer sky and rounded white cloud banks.
  const sky=mesh(new THREE.SphereGeometry(300,24,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 vDir;void main(){vec3 d=normalize(vDir);float h=clamp(d.y,0.,1.);vec3 c=mix(vec3(.56,.79,.94),vec3(.013,.21,.86),smoothstep(0.,.35,h));float glow=pow(max(dot(d,normalize(vec3(-38.,62.,24.))),0.),32.);c+=vec3(.18,.13,.035)*glow;gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`}),scene);sky.castShadow=false;sky.receiveShadow=false;sky.frustumCulled=false;
  const cloudPool=pool(new THREE.SphereGeometry(1,8,5),new THREE.ShaderMaterial({vertexShader:'varying vec3 cloudNormal;void main(){cloudNormal=normal;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 cloudNormal;void main(){float light=smoothstep(-.7,.65,normalize(cloudNormal).y-normalize(cloudNormal).x*.2);gl_FragColor=vec4(mix(vec3(.43,.65,.92),vec3(1.),light),1.);
    #include <colorspace_fragment>
  }`}),false);
  // Build cumulus banks from a flat base, tall core and broken fringes.
  for(let i=0;i<14;i++){
    const a=i/14*Math.PI*2+.13,x=Math.cos(a)*139,z=-15+Math.sin(a)*139;
    const y=range(37,59),s=range(4.2,7.3)*(i%3===0?.67:1);
    const puff=(u,v,w,h)=>cloudPool.add([x+u*s,y+v*s,z+u*s*.28],[w*s,h*s,s*.8],null,0xffffff);
    puff(-.2,0,2.74,.32);
    for(let j=0;j<16;j++){
      const u=range(-3,3),h=(1.22-Math.abs(u)*.32)*range(.52,1.58);
      puff(u,h*.52,range(.53,1.21),h*.66);
    }
  }

  function coast(a,f=1){return new THREE.Vector3(...shorelinePoint(a,f,config.water));}
  const groundY=(x,z)=>groundHeight(x,z,config.water);
  // A continuous sandy edge, grassy ground and gently wooded hills.
  const terrain=new THREE.BufferGeometry(),verts=[],colors=[],uv=[],indices=[],layers=[1,1+config.water.ramp.width,1.045,1.10,1.2,1.5,2.1,4];
  const turf=new THREE.Color(0x76a032);
  for(let l=0;l<layers.length;l++)for(let i=0;i<=192;i++){
    const a=i/192*Math.PI*2,p=coast(a,layers[l]);
    p.y=l===0?config.water.ramp.startY:l===1?config.water.ramp.endY:l===2?.32:groundY(p.x,p.z)+(l>3?Math.sin(a*5)*.3*(l-3):0);
    verts.push(p.x,p.y,p.z);uv.push(p.x*.4,p.z*.4);
    const path=Math.min(Math.hypot(p.x*.84,p.z-32),Math.hypot(Math.abs(p.x)-9.6,p.z-29.2));
    const grass=THREE.MathUtils.smoothstep(path,1.0,3.5)*THREE.MathUtils.smoothstep(l,1,3);
    color.set(0xe4c89c).lerp(turf,grass).multiplyScalar(range(.8,1.04));
    colors.push(color.r,color.g,color.b);
    if(l&&i){const n=l*193+i;indices.push(n,n-1,n-193,n-1,n-194,n-193);}
  }
  terrain.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  terrain.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));terrain.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));terrain.setIndex(indices);terrain.computeVertexNormals();
  const land=mesh(terrain,mat('#ffffff',{vertexColors:true}),scene);land.castShadow=false;
  const hills=pool(new THREE.SphereGeometry(1,14,9),mat('#557e4d'),false);
  for(let i=0;i<15;i++)hills.add([-115+i*16,range(0,3),range(-115,-88)],[range(18,26),range(10,18),range(15,24)],null,['#5a8554','#638d59','#527c54'][i%3]);
  // Fishing clearings follow the bank. Gravel, grass and stones soften their edges.
  const sandCanvas=document.createElement('canvas');sandCanvas.width=sandCanvas.height=512;const sandCtx=sandCanvas.getContext('2d');sandCtx.fillStyle='#eee9e3';sandCtx.fillRect(0,0,512,512);
  for(let i=0;i<12500;i++){sandCtx.fillStyle=['#c3b8a8','#fffdf5','#a99784','#fcf3eb'][i%4];const r=range(.4,1.6);sandCtx.beginPath();sandCtx.ellipse(random()*512,random()*512,r*1.5,r,random()*3,0,Math.PI*2);sandCtx.fill();}
  const sandTexture=new THREE.CanvasTexture(sandCanvas);sandTexture.colorSpace=THREE.SRGBColorSpace;sandTexture.wrapS=sandTexture.wrapT=THREE.RepeatWrapping;sandTexture.anisotropy=2;
  land.material.map=sandTexture;

  // Sample the same two triangles per shore cell as the rendered mesh. A fixed
  // grass height used to leave gravel, daisies and reeds suspended over water.
  function height(x,z){
    const [cx,cz]=config.water.center,[rx,rz]=config.water.radii;
    const a=Math.atan2((z-cz)/rz,(x-cx)/rx);
    const i=Math.floor(((a/(2*Math.PI)+1)%1)*192);
    function sample(u,v,w){
      const ax=verts[3*u],az=verts[3*u+2],bx=verts[3*v]-ax,bz=verts[3*v+2]-az;
      const dx=verts[3*w]-ax,dz=verts[3*w+2]-az,det=bx*dz-bz*dx;
      const b=((x-ax)*dz-(z-az)*dx)/det,c=((z-az)*bx-(x-ax)*bz)/det;
      if(b>=-1e-6&&c>=-1e-6&&b+c<=1.000001)return (1-b-c)*verts[u*3+1]+b*verts[v*3+1]+c*verts[w*3+1];
    }
    for(let l=1;l<layers.length;l++){
      const j=l*193+i+1;
      const y=sample(j,j-1,j-193)??sample(j-1,j-194,j-193);
      if(y!==undefined)return y;
    }
    return config.water.ramp.startY;
  }
  const rocks=pool(new THREE.IcosahedronGeometry(1),mat('#ffffff',{flatShading:true}));
  const rockColors=[0xc9af84,0x9f9578,0xe6d4ad,0xa4825d,0x98846a];
  for(let i=0;i<425;i++){
    const p=coast(i/425*Math.PI*2,range(1.008,1.037));
    const r=range(.16,.57)*(p.z>22&&Math.abs(p.x)<13?.66:1);
    rocks.add([p.x,height(p.x,p.z)-r*.13,p.z],[r*1.45,r*.74,r],[range(-.27,.27),range(0,6),.15],rockColors[i%5]);
  }
  for(let i=0;i<300;i++){
    const x=range(-12,12),z=range(26,35),y=height(x,z);
    if(y<.23)continue;
    const r=range(.025,.096);
    rocks.add([x,y+.012,z],[r*1.4,r*.56,r],[0,range(0,6),0],rockColors[i%5]);
  }
  const grove=plantGrove({pool,mat,range,coast,height,origin:cameraOrigin});

  // Tapered blades arch out from a common crown. Only the tips move in wind.
  const positions=[],idx=[];
  for(let k=0;k<7;k++){
    const a=k*2.4,h=.36+.22*Math.sin(k*3.7),lean=.17+k*.028,base=positions.length/3;
    for(const [d,y,w] of [[0,0,.014],[.39,h*.79,.023],[1,h,0]]){
      const x=Math.cos(a)*lean*d,z=Math.sin(a)*lean*d;
      positions.push(x-Math.sin(a)*w,y,z+Math.cos(a)*w,x+Math.sin(a)*w,y,z-Math.cos(a)*w);
    }
    idx.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
  }
  const grassGeo=new THREE.BufferGeometry();
  grassGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  grassGeo.setIndex(idx);grassGeo.computeVertexNormals();
  const grassMaterial=mat('#ffffff',{side:THREE.DoubleSide});
  const vegetationTime={value:0};
  grassMaterial.onBeforeCompile=shader=>{
    shader.uniforms.pondTime=vegetationTime;
    shader.vertexShader='uniform float pondTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x+=sin(pondTime*1.3+instanceMatrix[3].x*.7+instanceMatrix[3].z*.3)*position.y*position.y*.14;');
  };
  const grassPool=pool(grassGeo,grassMaterial,false),grassColors=[0x70a627,0x96b637,0x3f771c,0xb1c740,0x598d22];
  const stemPool=pool(new THREE.CylinderGeometry(.006,.009,1,4,1,true),mat('#728e2d'),false);
  const petalPositions=[],petalIndices=[];
  for(let k=0;k<7;k++){
    const a=k*Math.PI*2/7,b=petalPositions.length/3;
    petalPositions.push(0,0,0,Math.cos(a-.4)*.057,.008,Math.sin(a-.4)*.057,Math.cos(a)*.082,.022,Math.sin(a)*.082,Math.cos(a+.4)*.057,.008,Math.sin(a+.4)*.057);
    petalIndices.push(b,b+1,b+2,b,b+2,b+3);
  }
  const flowerGeo=new THREE.BufferGeometry();
  flowerGeo.setAttribute('position',new THREE.Float32BufferAttribute(petalPositions,3));
  flowerGeo.setIndex(petalIndices);flowerGeo.computeVertexNormals();
  const flowerPool=pool(flowerGeo,mat('#ffffff',{side:THREE.DoubleSide}),false);
  const pollenPool=pool(new THREE.IcosahedronGeometry(1),mat('#ffc026'),false);
  const rushPool=pool(new THREE.CylinderGeometry(.014,.024,1,5),mat('#ae7328'),false);
  function tuft(p,i,near){
    const {x,z}=p;
    if(z>30.35&&z<38&&Math.abs(x)<3.4||z>28.4&&z<34&&Math.abs(Math.abs(x)-9.6)<2)return;
    const y=height(x,z)-.027;
    if(y<.04)return;
    const middle=Math.abs(x)<.89&&z>25;
    if(!middle&&z>28.5&&Math.abs(x)<9&&i%3===0)return;
    const s=range(.62,1.4)*(middle?.56:z>28.7?.77:1);
    grassPool.add([x,y,z],[s,s,s],[0,range(0,6),0],grassColors[i%5]);
    if(!near||middle||i%5!==0)return;
    const rush=i%4===0,h=range(.39,.69)+(rush?.19:0);
    stemPool.add([x,y+h*.5,z],[1,h,1]);
    if(rush)rushPool.add([x,y+h+.07,z],[1,.17,1],[.09,0,.12]);
    else{
      flowerPool.add([x,y+h,z],[s,s,s],[range(.05,.67),range(0,6),range(-.3,.3)],i%3===0?0xffdb29:0xffffeb);
      pollenPool.add([x,y+h+.013,z],[.024,.018,.024]);
    }
  }
  for(let i=0;i<940;i++)tuft(coast(i*Math.PI*2/940,range(1.024,1.081)),i,false);
  for(let i=0;i<1340;i++)tuft(coast(range(1.13,2.03),range(1.017,1.152)),i,true);

  // Small patches of flowers and grass follow the ends of the gravel path.
  for(const side of [-1,1]){
    for(let i=0;i<83;i++){
      const x=side*range(.88,3.9),z=range(28.7,30.2);
      tuft({x,z},i*2,true);
    }
    for(let i=0;i<180;i++){
      const x=side*range(3.45,14),z=range(30.7,35.9);
      tuft({x,z},i,true);
    }
  }

  // Three folding chairs at true scale. Side chairs are exactly 10 m horizontally away.
  const chairs=[],chairSpecs=[{name:'left',x:-9.6,z:29.2,color:'#343c3c',label:'黑灰'},{name:'center',x:0,z:32,color:'#b56e35',label:'棕橙'},{name:'right',x:9.6,z:29.2,color:'#d9c99d',label:'米白'}];
  function chair(spec){const g=new THREE.Group();g.name='chair-'+spec.name;g.position.set(spec.x,height(spec.x,spec.z)-.025,spec.z);g.rotation.y=spec.name==='left'?-.12:spec.name==='right'?.12:0;scene.add(g);
    const fabric=mat(spec.color,{side:THREE.DoubleSide}),frameMat=mat('#303a34',{metalness:.35,roughness:.55});
    const seat=mesh(new THREE.PlaneGeometry(.67,.64,5,5),fabric,g,[0,.43,0]);seat.rotation.x=-Math.PI/2;
    const back=mesh(new THREE.PlaneGeometry(.68,.64,4,4),fabric,g,[0,.80,.34]);back.rotation.x=.16;
    for(const x of [-.39,.39]){beam(g,[x,.035,-.39],[x,.68,.27],.021,.021,frameMat);beam(g,[x,.035,.41],[x,.65,-.30],.021,.021,frameMat);beam(g,[x,.32,.25],[x,1.13,.42],.022,.022,frameMat);beam(g,[x,.44,-.23],[x,.69,-.23],.018,.018,frameMat);box(g,materials.wood,[x,.70,.02],[.105,.045,.64]);}
    beam(g,[-.37,.45,-.29],[.37,.45,-.29],.018,.018,frameMat);beam(g,[-.35,1.13,.40],[.35,1.13,.40],.018,.018,frameMat);
    const seamMat=mat(spec.name==='center'?'#d09252':spec.name==='left'?'#748074':'#ece0bf');for(const x of [-.31,.31])beam(g,[x,.51,.29],[x,1.1,.39],.007,.007,seamMat,5);
    chairs.push({name:spec.name,color:spec.color,label:spec.label,position:g.position.toArray(),horizontalDistance:Math.hypot(spec.x-cameraOrigin.x,spec.z-cameraOrigin.z)});
    return g;
  }
  chairSpecs.forEach(chair);
  // Buckets have an open rim and water inside, rather than closed solid cylinders.
  for(const [x,z,c]of[[-8.7,29.2,'#535d53'],[10.5,28.9,'#d6d7c4'],[1.1,31.6,'#7c8870']]){
    const y=height(x,z);mesh(new THREE.CylinderGeometry(.18,.145,.31,16,1,true),mat(c,{side:THREE.DoubleSide}),scene,[x,y+.16,z]);
    const rim=mesh(new THREE.TorusGeometry(.18,.014,6,20),mat(c),scene,[x,y+.32,z]);rim.rotation.x=Math.PI/2;
    const fill=mesh(new THREE.CircleGeometry(.16,18),mat('#456b5b',{roughness:.22}),scene,[x,y+.19,z]);fill.rotation.x=-Math.PI/2;
    const handle=mesh(new THREE.TorusGeometry(.19,.008,5,16,Math.PI),materials.metal,scene,[x,y+.31,z]);handle.rotation.y=Math.PI/2;
  }

  const reflectionTarget=new THREE.WebGLRenderTarget(...config.quality.fast.reflection,{depthBuffer:true});
  const reflectionCamera=new THREE.PerspectiveCamera(),reflectionMatrix=new THREE.Matrix4();
  targets.push(reflectionTarget);
  const waterUniforms={time:{value:0},mirrorMap:{value:reflectionTarget.texture},mirrorMatrix:{value:reflectionMatrix},
    shoreCenter:{value:new THREE.Vector2(...config.water.center)},shoreRadii:{value:new THREE.Vector2(...config.water.radii)}};
  const water=mesh(new THREE.PlaneGeometry(480,480),new THREE.ShaderMaterial({uniforms:waterUniforms,
    vertexShader:'varying vec3 vWorld;varying vec4 vMirror;uniform mat4 mirrorMatrix;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vMirror=mirrorMatrix*w;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float time;
    uniform sampler2D mirrorMap;
    uniform vec2 shoreCenter,shoreRadii;
    varying vec3 vWorld;varying vec4 vMirror;
    void main(){
      vec2 p=vWorld.xz;
      float t=time*.74;
      float distanceToEye=length(cameraPosition-vWorld);
      float fine=1.-smoothstep(9.,34.,distanceToEye);
      float swell=sin(p.y*3.1+sin(p.x*2.+t)+t)+sin(p.x*2.-p.y*3.-t);
      float wave=sin(p.y*14.+swell+sin(p.x*4.+t)+t*2.);
      float ripple=sin(p.y*37.-t*3.+sin(p.x*6.-t)*2.+swell)*fine;
      float norm=wave+.65*ripple+.4*swell;
      float chop=sin(p.x*5.+p.y*6.+swell+t)+.52*sin(p.x*13.-p.y*9.-t);
      vec2 uv=vMirror.xy/vMirror.w*.5+.5+vec2(swell*.0026+wave*.002+chop*.003,(norm*.006+chop*.004)*(.54+.46*fine));
      vec3 reflected=texture2D(mirrorMap,clamp(uv,.002,.998)).rgb;
      float shore=smoothstep(.76,1.,length((p-shoreCenter)/shoreRadii));
      float angle=clamp((cameraPosition.y-vWorld.y)/distanceToEye,0.,1.);
      vec3 tint=mix(vec3(.006,.115,.103),vec3(.055,.178,.066),shore);
      vec3 c=mix(tint,reflected*vec3(.53,.84,.65),.19+.54*pow(1.-angle,2.));
      float flash=smoothstep(1.38,2.2,norm+.41*chop+.34*sin(p.x*9.+p.y*51.-t));
      c+=tint*.098*norm+vec3(.19,.26,.21)*flash*fine;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}),scene);water.rotation.x=-Math.PI/2;water.position.y=config.water.level;water.castShadow=false;water.receiveShadow=false;
  const padPool=pool(new THREE.CircleGeometry(1,10,.15,Math.PI*1.88),mat('#ffffff',{side:THREE.DoubleSide}),false);
  for(let i=0;i<58;i++){
    const p=coast(i<12?range(1.16,1.97):range(0,Math.PI*2),range(.89,.979));
    if(Math.abs(p.x)<1.45&&p.z>20)continue;
    for(let j=0;j<15;j++){
      const a=j*2.4,d=Math.sqrt(j)*.28,s=range(.068,.179);
      padPool.add([p.x+Math.sin(a)*d,config.water.level+range(.009,.018),p.z+Math.cos(a)*d],[s,s,1],
        [-Math.PI/2,0,range(0,6)],[0x93b230,0x789f1d,0xc9ce32,0xa9b636][j%4]);
    }
  }
  const ripples=[];for(let i=0;i<6;i++){const ring=mesh(new THREE.RingGeometry(.98,1,40),new THREE.MeshBasicMaterial({color:'#b9cf88',transparent:true,opacity:.10,side:THREE.DoubleSide,depthWrite:false}),scene,[range(-19,19),.009,range(-35,19)]);ring.rotation.x=-Math.PI/2;ring.castShadow=false;ring.userData.phase=random();ripples.push(ring);}
  const birds=[];for(let i=0;i<5;i++){const b=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.3,.07,0),new THREE.Vector3(0,0,0),new THREE.Vector3(.3,.07,0)]),new THREE.LineBasicMaterial({color:'#3f6260'}));b.position.set(range(-25,25),range(17,23),range(-80,-54));b.userData.origin=b.position.clone();b.userData.phase=range(0,6);scene.add(b);birds.push(b);}
  pools.forEach(p=>p.finish());
  sky.userData.weatherSky=true;cloudPool.mesh.userData.weatherCloud=true;
  // Small details are below the reflection texel size. Keep them in the main view only.
  const detail=[grove.leaves,grove.understory,grassPool,stemPool,pollenPool,flowerPool,rushPool,padPool].map(p=>p.mesh);
  const hidden=[water,...detail,...ripples,...birds],visibility=new Array(hidden.length);
  const instances=pools.reduce((total,p)=>total+p.entries.length,0);
  for(const p of pools)p.entries.length=0;
  const resources=createResourceScope(scene,{targets,shared:sharedResources}),lookDirection=new THREE.Vector3(),lookTarget=new THREE.Vector3();
  return {
    update(elapsed){
      if(resources.disposed)return;
      for(const r of ripples){const phase=(elapsed*.14+r.userData.phase)%1;r.scale.setScalar(.3+phase*2);r.material.opacity=(1-phase)*.08;}
      for(const b of birds){const o=b.userData.origin;b.position.x=o.x+Math.sin(elapsed*.035+b.userData.phase)*8;b.position.y=o.y+Math.sin(elapsed*2+b.userData.phase)*.12;b.rotation.z=Math.sin(elapsed*3+b.userData.phase)*.1;}
      vegetationTime.value=elapsed;waterUniforms.time.value=elapsed;
    },
    setQuality(){}, // Medium and high use the separate realistic scene.
    renderReflection({frame,fine,force=false,before=()=>{},after=()=>{}}){
      if(resources.disposed||(!force&&!(frame>0&&frame%config.quality[fine?'fine':'fast'].reflectionEvery===0)))return;
      reflectionCamera.copy(camera,false);reflectionCamera.position.y=2*water.position.y-camera.position.y;
      camera.getWorldDirection(lookDirection);lookTarget.copy(camera.position).add(lookDirection);lookTarget.y=2*water.position.y-lookTarget.y;
      reflectionCamera.up.set(0,-1,0);reflectionCamera.lookAt(lookTarget);reflectionCamera.updateMatrixWorld();
      reflectionMatrix.multiplyMatrices(reflectionCamera.projectionMatrix,reflectionCamera.matrixWorldInverse);
      const target=renderer.getRenderTarget();
      hidden.forEach((o,i)=>{visibility[i]=o.visible;o.visible=false;});
      try{before();renderer.setRenderTarget(reflectionTarget);renderer.render(parentScene,reflectionCamera);}
      finally{renderer.setRenderTarget(target);hidden.forEach((o,i)=>{o.visible=visibility[i];});after();}
    },
    getDiagnostics:()=>({presentation:{backend:'classic',quality:'low',classicInstances:instances},chairs,treeCount:grove.count,disposed:resources.disposed,objects:scene.children.length,reflectionSize:[reflectionTarget.width,reflectionTarget.height]}),
    dispose(){
      if(resources.disposed)return;resources.dispose();
      if(parentScene.background===background)parentScene.background=previous.background;
      if(parentScene.fog===fog)parentScene.fog=previous.fog;
      renderer.toneMappingExposure=previous.exposure;renderer.shadowMap.autoUpdate=previous.shadowAutoUpdate;renderer.shadowMap.needsUpdate=previous.shadowNeedsUpdate;
    }
  };
  } catch(error){
    createResourceScope(scene,{targets,shared:sharedResources}).dispose();parentScene.background=previous.background;parentScene.fog=previous.fog;
    renderer.toneMappingExposure=previous.exposure;renderer.shadowMap.autoUpdate=previous.shadowAutoUpdate;renderer.shadowMap.needsUpdate=previous.shadowNeedsUpdate;
    throw error;
  }
}
export const createMap=createPond;
