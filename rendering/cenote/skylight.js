import * as THREE from '../../vendor/three.module.js';
import {mergeGeometries} from '../../vendor/addons/utils/BufferGeometryUtils.js';
import {ceilingHeight} from './config.js';
export const LIGHT_SHAFTS=Object.freeze([{top:[12,-14],bottom:[15,.2,-7],radius:2.8},{top:[0,-18],bottom:[-2,.2,-12],radius:2.1},{top:[12,-28],bottom:[10,.2,-19],radius:2.5}]);
// Bounded soft scattering volumes. No full-screen pass, timer, physics or input work.
export function createSkylight(scope){const parts=[],up=new THREE.Vector3(0,1,0);for(const b of LIGHT_SHAFTS){const top=new THREE.Vector3(b.top[0],ceilingHeight(...b.top)+3,b.top[1]),bottom=new THREE.Vector3(...b.bottom),direction=top.clone().sub(bottom),m=new THREE.Matrix4().compose(top.clone().add(bottom).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(up,direction.clone().normalize()),new THREE.Vector3(1,direction.length(),1)),g=new THREE.CylinderGeometry(1.4,b.radius*1.48,1,40,1,true);g.applyMatrix4(m);const positions=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<positions.count;i++)positions.setY(i,uv.getY(i)>.5?top.y:bottom.y);g.computeVertexNormals();parts.push(g);}const geometry=scope.own(mergeGeometries(parts));parts.forEach(g=>g.dispose());
 const material=scope.own(new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.FrontSide,uniforms:{tint:{value:new THREE.Color('#ffe8b9')}},vertexShader:'varying vec2 beamUv;varying vec3 beamNormal;varying vec3 beamEye;void main(){vec4 v=modelViewMatrix*vec4(position,1.);beamUv=uv;beamNormal=normalize(normalMatrix*normal);beamEye=-v.xyz;gl_Position=projectionMatrix*v;}',fragmentShader:`uniform vec3 tint;varying vec2 beamUv;varying vec3 beamNormal;varying vec3 beamEye;void main(){float height=smoothstep(0.,.12,beamUv.y)*(1.-smoothstep(.8,1.,beamUv.y));float edge=pow(max(0.,dot(normalize(beamNormal),normalize(beamEye))),4.);
 float ray=beamUv.x*6.2831853;
 float streaks=.62+.12*sin(17.*ray+sin(11.*ray))+.09*cos(37.*ray)+.05*sin(83.*ray);
 gl_FragColor=vec4(tint,height*edge*streaks*.19);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}));const mesh=new THREE.Mesh(geometry,material);mesh.name='bounded-opening-sunbeams';mesh.renderOrder=4;mesh.frustumCulled=true;return mesh;}
