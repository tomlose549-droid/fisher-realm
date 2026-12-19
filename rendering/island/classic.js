import * as T from '../../vendor/three.module.js';
import {tradeSky} from './sky.js';
import {ResourceScope} from '../resources.js';
import {PROFILES} from './config.js';
import {terrain,gravel} from './coast.js';
import {grove} from './trees.js';
import {classicWater} from './water.js';

export function createMap(parent,camera,renderer){
 const scope=new ResourceScope(),root=new T.Group(),profile=PROFILES.low,time={value:0};
 const {fog,background}=parent;
 function dispose(){
   if(scope.closed)return;
   root.removeFromParent();scope.dispose();root.clear();parent.background=background;parent.fog=fog;
 }
 try{
   root.name='map-indian-island';
   const sun=new T.DirectionalLight(0xfff3df,2);sun.position.set(22,39,-19);
   const sand=scope.own(new T.MeshStandardMaterial({color:0xb59472}));
   const trees=grove({scope,profile,time}),tide=classicWater(scope,parent,camera,renderer);
   root.add(tradeSky(scope,true),sun,new T.HemisphereLight(0xdceeff,0x978572,1.57),
     terrain(scope,sand),gravel(scope,profile),trees.root,tide.mesh);
   parent.background=new T.Color(0xb3d6ea);parent.fog=new T.Fog(0xc7dbe6,60,315);parent.add(root);
   return {setQuality(){},update(t){time.value=t;tide.update(t);},renderReflection:tide.renderReflection,
     getDiagnostics:()=>({...trees.diagnostics,backend:'classic',reflectionTargetCount:1,waterMeshes:1,
       waterMeshCount:1,decorationColliders:0,disposed:scope.closed}),dispose};
 }catch(e){dispose();throw e;}
}
