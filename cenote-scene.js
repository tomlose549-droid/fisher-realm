import {buildCavern} from './rendering/cenote/classic-landscape.js';
import * as THREE from './vendor/three.module.js';
import {SAC_ACTUN,cenoteShorePoint} from './maps/sac-actun.js';
import {createResourceScope} from './scene-resources.js';

// Modeled from the user's cenote composition; no image backdrop or remote assets.
export function createMap(parent,camera,renderer,config=SAC_ACTUN,{sharedResources=new Set()}={}){
 const root=new THREE.Group();root.name='map-'+config.id;parent.add(root);
 const previous={background:parent.background,fog:parent.fog,exposure:renderer.toneMappingExposure,auto:renderer.shadowMap.autoUpdate,dirty:renderer.shadowMap.needsUpdate},targets=[];
 try{
  let seed=841127;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},range=(a,b)=>a+rand()*(b-a),Y=new THREE.Vector3(0,1,0),dummy=new THREE.Object3D(),tint=new THREE.Color(),time={value:0};
  const background=new THREE.Color('#fff4ca'),fog=new THREE.Fog(config.environment.fog.color,32,111);
  parent.background=background;parent.fog=fog;renderer.toneMappingExposure=config.environment.exposure;
  const hemi=new THREE.HemisphereLight('#e1eddb','#467784',1.66),fill=new THREE.AmbientLight('#97b8d1',.71),sun=new THREE.DirectionalLight('#fff1c8',3.6);
  sun.position.set(12,45,-14);sun.target.position.set(3,0,-25);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-50,right:50,top:65,bottom:-65,near:1,far:115});sun.shadow.bias=-.0003;sun.shadow.normalBias=.05;root.add(hemi,fill,sun,sun.target);
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  const skylightBounce=new THREE.PointLight('#ffe4a9',430,52,2);skylightBounce.position.set(8,13,-18);root.add(skylightBounce);
  function texture(paint,w=512,h=512,repeat=[1,1]){const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...repeat);t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;}
  const bark=texture((c,w,h)=>{c.fillStyle='#9a7858';c.fillRect(0,0,w,h);for(let i=0;i<640;i++){const x=range(0,w),y=range(0,h);c.fillStyle=i%3?'#232f2144':'#d0bb8055';c.fillRect(x,y,range(.7,3),range(2,35));}for(let i=0;i<42;i++){const x=range(0,w);c.strokeStyle=i%2?'#b2a47d66':'#282e2366';c.lineWidth=range(.5,2);c.beginPath();c.moveTo(x,0);for(let y=0;y<=h;y+=10)c.lineTo(x+Math.sin(y*.025+i)*3,y);c.stroke();}},256,512,[2,5]);
  const standard=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.88,...extra});
  function mesh(g,m,p=null,s=null){const o=new THREE.Mesh(g,m);if(p)o.position.set(...p);if(s)o.scale.set(...s);o.castShadow=o.receiveShadow=true;root.add(o);return o;}
  const pools=[];function pool(g,m,shadow=true){const entries=[];const p={add(pos,scale,rotation=null,color=null){entries.push({pos,scale,rotation,color});},finish(){if(!entries.length)return;const o=new THREE.InstancedMesh(g,m,entries.length);for(let i=0;i<entries.length;i++){const e=entries[i];dummy.position.set(...e.pos);dummy.scale.set(...e.scale);dummy.rotation.set(0,0,0,'XYZ');if(e.rotation?.isQuaternion)dummy.quaternion.copy(e.rotation);else if(e.rotation)dummy.rotation.set(...e.rotation);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);if(e.color)o.setColorAt(i,tint.set(e.color));}o.castShadow=shadow;o.receiveShadow=true;o.computeBoundingSphere();root.add(o);p.mesh=o;}};pools.push(p);return p;}
  function surface(cols,rows,point){const pos=[],uv=[],colors=[],indices=[];for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const p=point(i/cols,j/rows);pos.push(...p.position);uv.push(...p.uv);tint.set(p.color??'#ffffff');colors.push(tint.r,tint.g,tint.b);if(i&&j){const n=j*(cols+1)+i;indices.push(n,n-1,n-cols-1,n-1,n-cols-2,n-cols-1);}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;}

  const {spikes,bed,shoal,leaves}=buildCavern({config,range,mesh,pool,surface,standard,bark,root,time});
  const [ox,oy,oz]=config.landmarks.opening;

  // Soft angled shafts and a thin band of cool mist above the pool.
  const planeGeo=new THREE.PlaneGeometry(1,1);
  const vertexShader=`varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const rayMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,vertexShader,fragmentShader:`
    varying vec2 vUv;
    void main(){
      float y=vUv.y,x=abs(vUv.x-.5);
      float a=(1.-smoothstep(.025,.5-.22*y,x))*smoothstep(0.,.21,y);
      gl_FragColor=vec4(mix(vec3(.64,.86,1.),vec3(1.,.84,.49),y),a*(.105+.36*y));
    }`});
  const rays=[];
  for(const [dx,dz,width,slant] of [[-10,-3,6,-.31],[-8,-4,1.8,-.32],[4,0,8,-.18],[6,0,2,-.2],[11,-4,4,-.15]]){
    const m=mesh(planeGeo,rayMat,[ox+dx,oy/2,oz+dz],[width,oy+3,1]);
    m.rotation.order='YXZ';m.rotation.z=slant;
    m.castShadow=m.receiveShadow=false;m.renderOrder=3;rays.push(m);
  }
  const hazeMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{},vertexShader:'varying vec2 uv2d;void main(){uv2d=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 uv2d;void main(){vec2 p=uv2d*2.-1.;float a=exp(-p.x*p.x*3.-p.y*p.y*9.)*.28;gl_FragColor=vec4(.32,.54,.58,a);}' });
  const haze=[];for(const z of [-14,-30,-43]){const m=mesh(planeGeo,hazeMat,[0,.98,z],[94,4.6,1]);m.castShadow=m.receiveShadow=false;m.renderOrder=2;haze.push(m);}
  // One transparent water surface shows actual bed stones and submerged wood.
  const target=new THREE.WebGLRenderTarget(...config.quality.fast.reflection,{depthBuffer:true});targets.push(target);
  const reflectionCamera=new THREE.PerspectiveCamera(),reflectionMatrix=new THREE.Matrix4(),direction=new THREE.Vector3(),look=new THREE.Vector3(),plane=new THREE.Plane(),clip=new THREE.Vector4(),q=new THREE.Vector4();
  const uniforms={time,mirrorMap:{value:target.texture},mirrorMatrix:{value:reflectionMatrix}};
  const wg=surface(192,1,(u,v)=>{const p=cenoteShorePoint(u*Math.PI*2,v,config.water);return {position:[p[0],config.water.level,p[2]],uv:[u,v]};});
  const water=mesh(wg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.FrontSide,uniforms,
   vertexShader:'varying vec3 vWorld;varying vec4 vMirror;uniform mat4 mirrorMatrix;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vMirror=mirrorMatrix*w;gl_Position=projectionMatrix*viewMatrix*w;}',

   fragmentShader:`
   uniform float time;
   uniform sampler2D mirrorMap;
   varying vec3 vWorld;
   varying vec4 vMirror;
   void main(){
     vec2 p=vWorld.xz;
     vec3 eye=normalize(cameraPosition-vWorld);
     float t=time*.68;
     float a=sin(2.8*p.x-4.5*p.y+t+1.52*sin(p.x*.79+t));
     float b=sin(6.3*p.y+3.1*p.x-t*1.43+.42*a);
     float ripple=.49*a+.35*b+.16*sin(13.*p.y+6.*p.x+t+sin(p.x*4.7-p.y));
     float wave=sin(p.y*2.8+sin(p.x*1.68-t)+sin(p.y*3.5+t));
     vec2 uv=vMirror.xy/vMirror.w*.5+.5+vec2(.002*b,.011*ripple);
     vec3 mirror=texture2D(mirrorMap,clamp(uv,.002,.998)).rgb;
     float fresnel=pow(1.-eye.y,5.);
     vec3 water=mix(vec3(.002,.063,.079),vec3(.012,.44,.37),.068+.019*ripple+.44*exp(-length(p-vec2(-9.,5.))*.18));
     vec3 col=mix(water,mirror*vec3(.91,.93,.94),.115+.74*fresnel);
     float path=pow(max(dot(normalize(eye.xz),normalize(vec2(-.66,1.))),0.),190.);
     col+=vec3(1.,.69,.28)*path*(.042+.89*smoothstep(.37,.89,ripple));
     col+=vec3(.18,.66,.71)*smoothstep(.74,.99,ripple)*smoothstep(.62,.92,wave)*.22;
     col=mix(col,vec3(.018,.064,.084),1.-smoothstep(.024,.042,eye.y));
     gl_FragColor=vec4(col,.53+.44*fresnel);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }` }));water.castShadow=water.receiveShadow=false;water.renderOrder=1;
  pools.forEach(p=>p.finish());
  rays.forEach(ray=>ray.userData.weatherBeam=true);

  const reflectionBackground=new THREE.Color('#1e4349');
  const omit=[water,...rays,...haze,bed,shoal.mesh,leaves.mesh],hidden=[];
  const resources=createResourceScope(root,{targets,shared:sharedResources});
  return {
   update(t){if(resources.disposed)return;time.value=t;for(const m of rays)m.rotation.y=Math.atan2(camera.position.x-m.position.x,camera.position.z-m.position.z);for(const m of haze)m.rotation.y=Math.atan2(camera.position.x-m.position.x,camera.position.z-m.position.z);},
   setQuality(){}, // Medium and high have their own renderer.
   renderReflection({frame,fine,force=false,before=()=>{},after=()=>{}}){
    if(resources.disposed||(!force&&frame%config.quality[fine?'fine':'fast'].reflectionEvery!==0))return;
    reflectionCamera.copy(camera,false);reflectionCamera.position.y=2*config.water.level-camera.position.y;camera.getWorldDirection(direction);look.copy(camera.position).add(direction);look.y=2*config.water.level-look.y;reflectionCamera.up.set(0,-1,0);reflectionCamera.lookAt(look);reflectionCamera.updateMatrixWorld();
    plane.set(new THREE.Vector3(0,1,0),-config.water.level).applyMatrix4(reflectionCamera.matrixWorldInverse);clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);const e=reflectionCamera.projectionMatrix.elements;q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);clip.multiplyScalar(2/clip.dot(q));e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;reflectionCamera.projectionMatrixInverse.copy(reflectionCamera.projectionMatrix).invert();reflectionMatrix.multiplyMatrices(reflectionCamera.projectionMatrix,reflectionCamera.matrixWorldInverse);

    const old=renderer.getRenderTarget(),sky=parent.background;
    for(const o of omit)if(o.visible){o.visible=false;hidden.push(o);}
    try{parent.background=reflectionBackground;before();renderer.setRenderTarget(target);renderer.render(parent,reflectionCamera);}
    finally{parent.background=sky;renderer.setRenderTarget(old);for(const o of hidden)o.visible=true;hidden.length=0;after();}
   },
   getDiagnostics:()=>({disposed:resources.disposed,objects:root.children.length,treeCount:1,chairs:[],reflectionSize:[target.width,target.height],waterMeshCount:1,reflectionTargetCount:1,decorationColliders:0,underwaterLogs:config.landmarks.submergedLogs.length,stalactites:spikes.mesh.count,lightShafts:rays.length,landmarks:['limestone-cave','stalactites','central-root-tree','skylight','clear-turquoise-water','submerged-wood','left-rock-bank','lantern','tackle-cases']}),
   dispose(){if(resources.disposed)return;resources.dispose();if(parent.background===background)parent.background=previous.background;if(parent.fog===fog)parent.fog=previous.fog;renderer.toneMappingExposure=previous.exposure;renderer.shadowMap.autoUpdate=previous.auto;renderer.shadowMap.needsUpdate=previous.dirty;}
  };
 }catch(error){createResourceScope(root,{targets,shared:sharedResources}).dispose();parent.background=previous.background;parent.fog=previous.fog;renderer.toneMappingExposure=previous.exposure;renderer.shadowMap.autoUpdate=previous.auto;renderer.shadowMap.needsUpdate=previous.dirty;throw error;}
}
