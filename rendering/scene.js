import * as THREE from '../vendor/three.module.js';
import {Assets} from './assets.js';
import {ResourceScope} from './resources.js';
import {MAP as DEFAULT_MAP,PROFILES as DEFAULT_PROFILES,CHAIRS as DEFAULT_CHAIRS} from './config.js';
import {terrain,chairs} from './terrain.js';
import {vegetation} from './vegetation.js';
import {meadowSurface} from './lake-meadow.js';
import {createWater} from './water.js';
export async function createRealistic({renderer,camera,quality,progress,signal,parentScene,visual}){
 const {MAP=DEFAULT_MAP,PROFILES=DEFAULT_PROFILES,CHAIRS=DEFAULT_CHAIRS}=visual??{};
 const profile=PROFILES[quality],scene=parentScene??new THREE.Scene(),scope=new ResourceScope(),assets=new Assets(renderer,progress),root=new THREE.Group(),time={value:0};
 const properties=['background','environment','fog','environmentIntensity','backgroundIntensity','backgroundBlurriness'];
 const previous=Object.fromEntries(properties.map(k=>[k,scene[k]])),bgRotation=scene.backgroundRotation.clone(),envRotation=scene.environmentRotation.clone(),exposure=renderer.toneMappingExposure,shadowType=renderer.shadowMap.type,shadowAuto=renderer.shadowMap.autoUpdate;
 const owner={},oldOwner=scene.userData.visualOwner;scene.userData.visualOwner=owner;scene.add(root);root.name='map-'+MAP.id+'-realistic';let closed=false;
 function dispose(){if(closed)return;closed=true;signal?.removeEventListener('abort',dispose);root.removeFromParent();assets.dispose();scope.dispose();root.clear();if(scene.userData.visualOwner===owner){Object.assign(scene,previous);scene.backgroundRotation.copy(bgRotation);scene.environmentRotation.copy(envRotation);scene.userData.visualOwner=oldOwner;renderer.toneMappingExposure=exposure;renderer.shadowMap.type=shadowType;renderer.shadowMap.autoUpdate=shadowAuto;}}
 signal?.addEventListener('abort',dispose,{once:true});
 try{const manifest=await assets.manifest(visual?.manifest);const [sky,ground]=await Promise.all([assets.environment(manifest.environment),visual?.groundMaterial===false?null:assets.material(manifest.textures[visual?.groundMaterial??'gravelly_sand'])]);if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const pmrem=new THREE.PMREMGenerator(renderer);const env=scope.own(pmrem.fromEquirectangular(sky));pmrem.dispose();renderer.toneMappingExposure=visual?.lighting?.exposure??.94;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=true;scene.background=sky;sky.mapping=THREE.EquirectangularReflectionMapping;scene.environment=env.texture;scene.environmentIntensity=visual?.lighting?.environment??.65;scene.backgroundIntensity=.85;scene.backgroundBlurriness=visual?.skyBlur??(visual?.025:0);scene.backgroundRotation.y=.5;scene.environmentRotation.y=.5;scene.fog=new THREE.Fog(...(visual?.fog??['#c8dbcf',85,220]));
 const sun=new THREE.DirectionalLight('#fff4de',visual?.lighting?.intensity??2.55);sun.position.set(...(visual?.lighting?.sun??[-38,62,24]));sun.target.position.set(...(visual?.lighting?.target??[0,0,-9]));sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-65,right:65,top:65,bottom:-65,near:1,far:180});sun.shadow.bias=-.00015;sun.shadow.normalBias=.045;sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;root.add(sun,sun.target);scope.own(sun.shadow);
 const near=new THREE.DirectionalLight('#fff4de',.25);near.position.copy(sun.position).sub(sun.target.position).add(new THREE.Vector3(visual?MAP.spawn.position[0]:0,0,25));near.target.position.set(visual?MAP.spawn.position[0]:0,0,25);near.castShadow=true;near.shadow.mapSize.set(profile.shadow,profile.shadow);Object.assign(near.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:130});near.shadow.normalBias=.035;near.shadow.bias=-.0002;near.shadow.autoUpdate=false;root.add(near,near.target);scope.own(near.shadow);
 root.add(new THREE.HemisphereLight(...(visual?.lighting?.hemisphere??['#d7e7f3','#5b6342',.35])));root.add((visual?.terrain??terrain)(scope,ground));if(visual?.props)root.add(await visual.props({scope,assets,manifest,profile,time,ground}));else root.add(chairs(scope));
 const plant=await (visual?.vegetation??vegetation)({assets,manifest,scope,profile,time});root.add(plant.root);if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 root.traverse(o=>{if(o.isLight||o.name==='shore-and-lakebed'||o.name==='batched-rock_moss_set_01'||o.name.startsWith('tree_stump_01-'))o.layers.enable(1);});
 // Dry scenes share the camera rig and film without allocating water passes.
 const water=visual?.water===false?null:(visual?.water??createWater)(scope,profile);
 if(water){root.add(water.mesh);scope.own(water);}
 let lake=null;
 if(!visual||visual.habitat||!water){
   const [{lakeFilm},{habitat,lakeLight},{tackle}]=await Promise.all([
     import('./lake-film.js'),import('./lake-habitat.js'),import('./lake-tackle.js')]);
   if(!visual)await meadowSurface(root.getObjectByName('shore-and-lakebed').material,assets,scope,plant.meadow);
   const high=quality==='high',film=lakeFilm(scope,renderer,scene,camera,high);
   const swim=water&&(visual?.habitat??habitat)(root,scope,high,time,water);
   const setLight=water&&lakeLight(root,water,film,time,scope,visual?.lighting?.sun,visual?.cavern);
   const pose=await tackle({assets,scope,camera,quality,water});
   // The mirror disables automatic shadow updates. Allocate both depth maps
   // before its first draw, including day entries without a weather layer.
   lake={film,swim,pose,setLight(id){
     setLight?.(id);
     sun.shadow.needsUpdate=near.shadow.needsUpdate=true;
     renderer.shadowMap.needsUpdate=true;
   }};
 }
 let lastShadow=-Infinity;scene.updateMatrixWorld(true);
 let adaptive=1;const result={renderMain:lake?.film.render,setLight:lake?.setLight,scene,root,quality,water,setAdaptive(value){adaptive=value;water?.setAdaptive(value);},resize(w,h){lake?.film.resize(w,h);water?.resize(lake?.film.size.x??w,lake?.film.size.y??h);},update(t,gear){time.value=t;lake?.swim?.(t);lake?.pose(t,gear?.presentation());water?.update(t);if(t-lastShadow>(visual?.shadowInterval??.12)/Math.max(.5,adaptive*adaptive)||t<lastShadow){near.shadow.needsUpdate=true;lastShadow=t;}},renderPrepasses(t,metrics,hidden){water?.render(renderer,scene,camera,t,(n,fn)=>metrics.measure(n,fn),lake?[lake.pose.rig]:hidden);},getDiagnostics(){return {backend:'realistic',presentation:{quality,backend:'realistic',lodLevels:3,chunkCount:plant.diagnostics.batches},quality,chairs:CHAIRS.map(c=>({...c,position:[c.x,.5,c.z],horizontalDistance:Math.hypot(c.x,c.z-32)})),treeCount:plant.diagnostics.treeCount,waterLevel:MAP.water.level,waterMeshes:water?1:0,...(lake?{lakeFilm:true,ambientFish:(lake.swim?(quality==='high'?12:6):0)}:{}),...visual?.diagnostics?.(profile,root),...plant.diagnostics,assetsLoaded:assets.done,disposed:closed};},dispose};
 return result;
 }catch(e){dispose();throw e;}
}
