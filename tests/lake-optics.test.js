import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {MAP,PROFILES,elevation,isSummerPondWater} from '../rendering/config.js';
import {ResourceScope} from '../rendering/resources.js';
import {habitat} from '../rendering/lake-habitat.js';
import {createWater} from '../rendering/water.js';

test('visible water boundary and refraction depth use the playable shore',()=>{
 const scope=new ResourceScope();
 try{
   const water=scope.own(createWater(scope,PROFILES.high));
   const {bed,position}=water.mesh.geometry.attributes;
   const [cx,cz]=MAP.water.center;
   let edge=0;
   for(let i=0;i<position.count;i++){
     const x=position.getX(i),z=position.getZ(i);
     assert.ok(Math.abs(MAP.water.level-elevation(x,z)-bed.getX(i))<.00001);
     if(bed.getX(i)<.00001){
       edge++;
       assert.equal(isSummerPondWater(cx+(x-cx)*.999,cz+(z-cz)*.999),true);
       assert.equal(isSummerPondWater(cx+(x-cx)*1.001,cz+(z-cz)*1.001),false);
     }
   }
   assert.ok(edge>100);
   water.resize(3840,2160);
   assert.deepEqual([water.refraction.width,water.refraction.height],[1536,864]);
 }finally{scope.dispose();}
});

test('ambient school and grass remain in the refraction layer below the surface across a full swim',()=>{
 for(const high of [false,true]){
   const scope=new ResourceScope(),root=new T.Group();
   try{
     const update=habitat(root,scope,high,{value:0});
     const fish=root.getObjectByName('ambient-shoal'),grass=root.getObjectByName('pond-grass');
     assert.equal(fish.count,high?12:6);
     for(const o of [grass,fish]){
       assert.equal(o.layers.isEnabled(0),false);assert.ok(o.layers.isEnabled(1));
     }
     grass.geometry.computeBoundingBox();
     assert.ok(grass.geometry.boundingBox.max.y<MAP.water.level);
     const matrix=new T.Matrix4(),p=new T.Vector3();
     for(let frame=0;frame<=180;frame++){
       update(frame/4);
       for(let i=0;i<fish.count;i++){
         fish.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);
         assert.ok(isSummerPondWater(p.x,p.z));
         assert.ok(p.y>elevation(p.x,p.z)&&p.y<MAP.water.level);
       }
     }
   }finally{scope.dispose();}
 }
});
