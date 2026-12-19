import * as THREE from '../vendor/three.module.js';

// Classic scenes batch solid, flat-shaded geometry by material.
export function classicPools(scene){
  const pools=[],dummy=new THREE.Object3D(),color=new THREE.Color();
  function pool(geometry,material,shadow=true){
    const entries=[];
    const p={entries,add(position,scale,rotation,tint){entries.push({position,scale,rotation,tint});},
      finish(){
        if(!entries.length)return;
        const inst=new THREE.InstancedMesh(geometry,material,entries.length);
        entries.forEach((e,i)=>{
          dummy.position.set(...e.position);dummy.scale.set(...e.scale);dummy.quaternion.identity();
          if(e.rotation?.isQuaternion)dummy.quaternion.copy(e.rotation);
          else if(e.rotation)dummy.rotation.set(...e.rotation);
          dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);
          if(e.tint)inst.setColorAt(i,color.set(e.tint));
        });
        inst.castShadow=shadow;inst.receiveShadow=true;inst.computeBoundingSphere();scene.add(inst);p.mesh=inst;
      }
    };
    pools.push(p);return p;
  }
  return {pool,pools};
}

export function classicSky(scene,pool,range){
  // Saturated summer sky and rounded white cloud banks.
  const sky=new THREE.Mesh(new THREE.SphereGeometry(300,24,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 vDir;void main(){vec3 d=normalize(vDir);float h=clamp(d.y,0.,1.);vec3 c=mix(vec3(.56,.79,.94),vec3(.013,.21,.86),smoothstep(0.,.35,h));float glow=pow(max(dot(d,normalize(vec3(-38.,62.,24.))),0.),32.);c+=vec3(.18,.13,.035)*glow;gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`}));scene.add(sky);sky.castShadow=false;sky.receiveShadow=false;sky.frustumCulled=false;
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
  return {sky,cloudPool};
}

export function classicGrass(pool,mat){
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
  return {grassPool,grassColors,vegetationTime};
}

// Both classic water shaders provide p, time and vWorld in world space.
export const classicRipples=`
      float t=time*.74;
      float distanceToEye=length(cameraPosition-vWorld);
      float fine=1.-smoothstep(9.,34.,distanceToEye);
      float swell=sin(p.y*3.1+sin(p.x*2.+t)+t)+sin(p.x*2.-p.y*3.-t);
      float wave=sin(p.y*14.+swell+sin(p.x*4.+t)+t*2.);
      float ripple=sin(p.y*37.-t*3.+sin(p.x*6.-t)*2.+swell)*fine;
      float norm=wave+.65*ripple+.4*swell;
      float chop=sin(p.x*5.+p.y*6.+swell+t)+.52*sin(p.x*13.-p.y*9.-t);`;
