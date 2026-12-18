import * as T from '../../vendor/three.module.js';
import {ownTree} from '../resources.js';

// Local scenery only. A narrow blue lateral sheen, pale belly and translucent-
// looking amber fin rays distinguish the shoal against the dark limestone.
export function caveMinnows(high,time,daylight){
 const pos=[],colors=[],idx=[],sides=high?24:16;
 function vertex(x,y,z,hex){
   pos.push(x,y,z);colors.push(...new T.Color(hex).toArray());return pos.length/3-1;
 }
 const profile=[[-.5,.009],[-.474,.05],[-.415,.086],[-.35,.107],[-.29,.116],
   [-.23,.126],[-.12,.132],[.01,.119],[.14,.083],[.25,.045],[.32,.032],[.35,.037]];
 for(const [i,[x,r]] of profile.entries()){
   for(let j=0;j<sides;j++){
     const a=j*Math.PI*2/sides,y=Math.sin(a);
     const hue=y>.78?0x386768:y>.42?0x52acac:y>.14?0xb6f6ec:
       y>-.1?0x235364:y>-.4?0xbbcfbf:0xffebc3;
     const k=vertex(x,r*y,r*.63*Math.cos(a),hue);
     if(i){
       const l=i*sides+(j+1)%sides;
       idx.push(k-sides,k,l,l,l-sides,k-sides);
     }
   }
 }
 function fan(anchor,outline,base,edge){
   const centre=vertex(...anchor,base);
   for(let i=0;i<outline.length;i++){
     const n=vertex(...outline[i],i%2?edge:base);
     if(i)idx.push(centre,n-1,n);
   }
 }
 for(const s of [-1,1]){
   fan([.31,0,0],[[.32,.035*s,0],[.445,.124*s,0],[.538,.147*s,0],[.474,.057*s,0],[.43,0,0]],0xb57d42,0xffcd78);
   fan([-.26,-.01,.069*s],[[-.25,-.057,.061*s],[-.13,-.12,.116*s],[-.085,-.068,.107*s]],0xce9857,0xffe3a7);
   for(const [r,z,c] of [[.031,.071,0xffd481],[.021,.074,0x0b151b],[.007,.076,0xffffff]]){
     const outline=[];
     for(let j=0;j<=10;j++)outline.push([-.37+r*Math.cos(.62832*j),.028+r*Math.sin(.62832*j),s*z]);
     fan([-.37,.028,s*(z+.001)],outline,c,c);
   }
 }
 fan([-.08,.118,0],[[-.04,.202,0],[.045,.184,0],[.15,.067,0]],0x726247,0xe2b877);
 fan([.06,-.09,0],[[.15,-.138,0],[.22,-.056,0],[.15,-.054,0]],0x9a784c,0xf3ce89);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.setIndex(idx);geo.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.34,metalness:.23});
 mat.onBeforeCompile=s=>{
   s.uniforms.swimTime=time;s.uniforms.fishLight=daylight;
   s.vertexShader='uniform float swimTime; varying vec3 flank;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    flank=position;
    float beat=swimTime*(8.7+.37*mod(float(gl_InstanceID),5.))+float(gl_InstanceID)*2.73;
    transformed.z+=.13*pow(position.x+.5,2.)*sin(beat-position.x*6.);
   `);
   s.fragmentShader='uniform float fishLight; varying vec3 flank;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float silver=smoothstep(.018,.07,abs(flank.z))*(1.-smoothstep(.25,.38,abs(flank.x)));
    float glint=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    totalEmissiveRadiance+=diffuseColor.rgb*(.23+.77*fishLight)*(.07+silver*(.18+.31*glint));
   `);
 };
 const fish=new T.InstancedMesh(geo,mat,high?12:6);
 fish.name='ambient-shoal';fish.layers.set(1);fish.frustumCulled=false;
 return fish;
}

// The shoal splits into two loose groups with different turn rates. Orient the
// head along the tangent, including the small acceleration on the straight run.
export function swimPose(i,t,dummy){
 const group=i%2,j=Math.floor(i/2),b=j*2.4;
 const phase=t*(group?.27:.34)+j*.34+group*2.1;
 const a=phase+.18*Math.sin(phase*2+b),rx=group?1.73:1.44,rz=group?.9:.76;
 const x=(group?-18.72:-20.26)+rx*Math.cos(a)+.31*Math.cos(b);
 const z=(group?16.48:18.84)+rz*Math.sin(a)+.31*Math.sin(b);
 const depth=(group?.19+.016*j:.25+.029*j)+.037*Math.sin(a*2+b);
 dummy.position.set(x,-depth,z);
 dummy.rotation.set(.13*Math.cos(a),Math.atan2(rz*Math.cos(a),rx*Math.sin(a)),.038*Math.sin(b+a*2),'YXZ');
 dummy.scale.setScalar(.206+.019*((i*3)%5));
 dummy.updateMatrix();
}

export function habitat(root,scope,high,time,water){
 const fish=ownTree(scope,caveMinnows(high,time,water.uniforms.daylight)),dummy=new T.Object3D();
 root.add(fish);
 return t=>{
   for(let i=0;i<fish.count;i++){
     swimPose(i,t,dummy);
     fish.setMatrixAt(i,dummy.matrix);
   }
   fish.instanceMatrix.needsUpdate=true;
 };
}
