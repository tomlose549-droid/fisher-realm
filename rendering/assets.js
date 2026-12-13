import * as THREE from '../vendor/three.module.js';
import {GLTFLoader} from '../vendor/addons/loaders/GLTFLoader.js';
import {KTX2Loader} from '../vendor/addons/loaders/KTX2Loader.js';
import {HDRLoader} from '../vendor/addons/loaders/HDRLoader.js';
import {ResourceScope,ownTree} from './resources.js';
import {assetUrl} from '../release-assets.js';
import {assets as queue} from './asset-queue.js';
import {decoder} from './map-loading.js';
export class Assets{
 constructor(renderer,progress=()=>{}){this.renderer=renderer;this.progress=progress;this.scope=new ResourceScope();this.cache=new Map();this.textureCache=new Map();this.controller=new AbortController();this.closed=false;this.pending=0;this.done=0;const base=new URL('../',import.meta.url);this.urls=new Map();this.manager=new THREE.LoadingManager();this.manager.setURLModifier(url=>{if(/^(data|blob):/.test(url))return url;const resolved=new URL(url,base);if(resolved.origin!==base.origin||!resolved.pathname.startsWith(base.pathname))throw Error('地图素材超出本地资源目录');const path=decodeURIComponent(resolved.pathname.slice(base.pathname.length));return this.urls.get(path)??assetUrl(path);});this.ktx=new KTX2Loader(this.manager).setTranscoderPath(new URL('../vendor/addons/libs/basis/',import.meta.url).href).setWorkerLimit(globalThis.navigator?.hardwareConcurrency<=4?1:2).detectSupport(renderer);
 const load=this.ktx.load.bind(this.ktx);this.ktx.load=(url,onLoad,onProgress,onError)=>{const key=new URL(url,location.href).href;if(!this.textureCache.has(key))this.textureCache.set(key,new Promise((resolve,reject)=>load(url,resolve,onProgress,reject)));this.textureCache.get(key).then(onLoad,onError);};
 this.gltf=new GLTFLoader(this.manager).setKTX2Loader(this.ktx);}
 async bytes(path){
  const result=await queue.get(path,this.controller.signal);
  this.controller.signal.throwIfAborted();
  return result;
 }
 async bind(path){
  if(this.urls.has(path))return;
  const data=await this.bytes(path);
  if(!this.urls.has(path))this.urls.set(path,URL.createObjectURL(new Blob([data])));
 }
 async manifest(path='map-assets/summer-pond/manifest.json'){
  const bytes=await this.bytes(path);
  return JSON.parse(new TextDecoder().decode(bytes));
 }
 async load(key,fn){if(this.closed)throw new DOMException('Disposed','AbortError');if(!this.cache.has(key)){this.pending++;this.progress(key,this.done,this.pending);this.cache.set(key,(async()=>{const result=await fn(),owner=this.closed?new ResourceScope():this.scope;if(result?.scene)ownTree(owner,result.scene);else owner.own(result);if(this.closed){owner.dispose();throw new DOMException('Disposed','AbortError');}this.done++;this.progress(key,this.done,this.pending);return result;})());}return this.cache.get(key);}
 async model(manifest,id,lod){
  const spec=manifest.models.find(m=>m.id===id);
  if(!spec)throw Error('Unknown asset: '+id);
  const {file,resources=[]}=spec.lods[lod],url=assetUrl(file);
  return this.load(url,async()=>{
   const [data]=await Promise.all([this.bytes(file),...resources.map(({file})=>this.bind(file))]);
   const gltf=await this.gltf.parseAsync(data.slice(0),new URL('.',url).href);
   gltf.scene.updateMatrixWorld(true);
   return gltf;
  });
 }
 async texture(url){
  return this.load(url,async()=>{
   await Promise.all([url,...decoder].map(path=>this.bind(path)));
   return this.ktx.loadAsync(assetUrl(url));
  });
 }
 async environment(url){
  return this.load(url,async()=>{
   await this.bind(url);
   return new HDRLoader(this.manager).loadAsync(assetUrl(url));
  });
 }
 async material(spec){const entries=await Promise.all(Object.entries(spec).map(async([key,v])=>[key,await this.texture(v.file)]));const values=Object.fromEntries(entries);for(const t of Object.values(values)){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());}return this.scope.own(new THREE.MeshStandardMaterial({...values,roughness:.92,normalScale:new THREE.Vector2(.55,.55),aoMapIntensity:.65}));}
 dispose(){if(this.closed)return;this.closed=true;this.controller.abort();this.ktx.dispose();for(const url of this.urls.values())URL.revokeObjectURL(url);this.urls.clear();this.scope.dispose();this.cache.clear();this.textureCache.clear();}
}
