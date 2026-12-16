import * as T from '../../vendor/three.module.js';
import {cenoteShorePoint} from '../../maps/sac-actun.js';

// Only the perimeter and fishing ledge come from the playable boundary.
// Everything in the pool, including the root island, is decorative.
export function buildCavern({config,range,mesh,pool,surface,standard,bark,root,time}){
  const [ox,oy,oz]=config.landmarks.opening,[tx,,tz]=config.landmarks.tree;
  const tau=2*Math.PI,{sin,cos}=Math;
  const stone=standard('#ffffff',{vertexColors:true,flatShading:true,side:T.DoubleSide});
  const boulder=standard('#ffffff',{flatShading:true});
  const crag=new T.DodecahedronGeometry(1),vertices=crag.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const r=1+.19*sin(x*9+y*7)*cos(z*11);
    vertices.setXYZ(i,x*r,y*r,z*r);
  }
  crag.computeVertexNormals();
  const rocks=pool(crag,boulder);
  const rubble=pool(new T.IcosahedronGeometry(1),boulder,false);
  const spikes=pool(new T.CylinderGeometry(1,.033,1,6,2,true),boulder);
  const wood=standard('#fff0db',{map:bark,flatShading:true});
  const cords=pool(new T.CylinderGeometry(.7,1,1,5,1,true),wood,false);
  function stem(a,b,r,color='#ffffff'){
    const d=new T.Vector3(...b).sub(new T.Vector3(...a));
    cords.add(a.map((v,i)=>(v+b[i])/2),[r,d.length(),r],new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()),color);
  }

  // The wall, projecting shelves and ragged skylight form one continuous shell.
  // Each section is [distance from opening, height, base colour].
  const profile=[
    [1.04,-5,'#154451'],[1,0,'#20404b'],[1.02,3,'#142e3c'],[1.06,7,'#192c35'],
    [.95,9,'#405960'],[.91,10,'#647674'],[.94,12,'#394c51'],
    [.85,14,'#70817b'],[.77,16,'#96a092'],[.74,18,'#425960'],
    [.61,20,'#72857c'],[.48,21,'#877f6a'],[.37,22,'#4b655c'],
    [.21,24,'#ad9d75'],[.09,25,'#8e9c70'],[0,oy,'#d0bd89'],[.05,oy+6,'#8aa351']
  ];
  function shell(a,j){
    const [s,y,color]=profile[j],p=cenoteShorePoint(a,1,config.water);
    const rim=1+.088*sin(7*a)+.065*cos(13*a),x=ox+15*rim*cos(a),z=oz+17*rim*sin(a);
    const k=j<2?s:s+.045*sin(8*a+j*.5)+.017*sin(29*a-j)+.025*cos(17*a+j);
    const dy=j<2?0:1.66*sin(4*a+.27*j)+.9*cos(9*a)+.6*sin(23*a-j)+.49*sin(41*a+j);
    return {position:[x+(p[0]-x)*k,y+dy,z+(p[2]-z)*k],uv:[a,j],
      color:new T.Color(color).multiplyScalar(.88+.23*sin(a*11+j)+.17*cos(a*19))};
  }
  const shellMesh=mesh(surface(112,profile.length-1,(u,v)=>shell(u*tau,Math.round(v*(profile.length-1)))),stone);
  shellMesh.material.shadowSide=T.DoubleSide;
  const leafGeo=new T.BufferGeometry();
  leafGeo.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0,-.22,.33,.45,0,.43,.48,.22,.33,.45,-.16,.29,.8,0,.34,.8,.16,.29,.8,0,.14,1.12
  ],3));
  leafGeo.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,5,6,3,4,7,5,5,7,6]);
  leafGeo.computeVertexNormals();
  const leaves=pool(leafGeo,standard('#ffffff',{flatShading:true,side:T.DoubleSide}),false);
  function fern(base,size,count=9){
    for(let i=0;i<count;i++){
      const s=range(.59,1.2)*size;
      leaves.add(base,[s*.79,s,s],[range(-.89,.42),i*2.4,range(-.3,.3),'YXZ'],
        ['#326343','#749737','#b1c14b','#548c41'][i%4]);
    }
  }
  const crowns=pool(new T.IcosahedronGeometry(1),boulder);
  for(let i=0;i<86;i++){
    const a=tau*i/86,j=[5,8,11,13,14][i%5],[x,y,z]=shell(a,j).position;
    const w=range(3.4,7.2),h=range(1.84,4.25);
    rocks.add([x,y,z],[w,h,w*.95],[.08,a,.16],j<10?'#4d6262':'#889078');
    for(let k=0;k<3;k++){
      const len=range(3.3,9.4)*(k===0?1:.6),r=range(.36,1.35);
      spikes.add([x+range(-1.2,1.2),y-len/2-.22,z+range(-1,1)],[r,len,r*.88],[.06,a,.02],k?'#819187':'#c5b492');
    }
    if(j>=13){
      fern([x,y-h*.71,z],2.3);
      crowns.add([x,y+h*.5,z],[w,2.7,w],[0,a,.13],'#7c9b34');
    }
  }
  for(let i=0;i<115;i++){
    const a=i*2.4,[x,,z]=cenoteShorePoint(a,1.015,config.water),w=range(.7,3);
    rocks.add([x,-.29,z],[w,w*.65,w],[.23,a,.12],'#354e4d');
    if(i%3===0)fern([x,w*.42-.3,z],1.47);
  }

  // Tapered bent roots and limbs share a single indexed mesh and bark map.
  const positions=[],uv=[],indices=[],colors=[];
  function sweep(points,radius,endRadius,segments=7,sides=6,shade=1){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const {normals,binormals}=curve.computeFrenetFrames(segments,false);
    const first=positions.length/3;
    for(let i=0;i<=segments;i++){
      const t=i/segments,center=curve.getPointAt(t);
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides,r=(radius*(1-t)+endRadius*t)*(1+.107*cos(5*a+t*3));
        const p=center.clone().addScaledVector(normals[i],r*cos(a)).addScaledVector(binormals[i],r*sin(a));
        positions.push(...p.toArray());uv.push(j/sides,t);
        const c=shade*(.84+.17*sin(a*3+t));
        colors.push(c,c*.86,c*.65);
        if(i&&j){
          const n=first+i*(sides+1)+j;
          indices.push(n-sides-2,n-sides-1,n,n-sides-2,n,n-1);
        }
      }
    }
  }
  const island=pool(new T.DodecahedronGeometry(1),boulder);
  island.add([tx,-1.65,tz],[10.3,3.5,8.4],null,'#665541');
  for(let i=0;i<31;i++){
    const a=i*2.4,x=tx+cos(a)*8,z=tz+sin(a)*6.9;
    island.add([x,-.08,z],[2.6,range(.75,1.88),2.2],[.12,a,.2],i%2?'#605841':'#7c8245');
    if(i%4===0)fern([x,.93,z],1.45);
  }
  sweep([[tx,0,tz],[tx-.3,9,tz],[tx+.6,18,tz],[tx-2,28,tz],[tx-5,40,tz]],3.45,1.28,24,16,1.35);
  for(let i=0;i<21;i++){
    const a=i*2.4,dx=cos(a),dz=sin(a),reach=range(8.4,13),h=range(10,23);
    const radial=(r,y,twist=0)=>[tx+r*dx-dz*twist,y,tz+r*dz+dx*twist];
    const side=range(-1.6,1.6);
    const joint=radial(4.1,range(3.9,6.4),side);
    sweep([radial(.9,h),radial(2.65,9),joint,radial(reach*.71,1.84),radial(reach,-1.72,side)],range(.6,1.13),.21,12,7,range(1,1.68));
    sweep([joint,radial(5.3,2.4,side+1),radial(7.5,1.54,side+2),radial(reach,-1.6,side+3)],.4,.077,7,5);
  }
  for(let i=0;i<9;i++){
    const a=tau*i/9,tip=[tx+cos(a)*13,range(26,33),tz+sin(a)*13];
    sweep([[tx,range(16,22),tz],[tx+cos(a)*5,24,tz+sin(a)*5],tip],1.09,.36);
    for(let k=0;k<7;k++){
      const p=tip.map((v,j)=>v+range(-1,1)*(j===1?1.5:3));
      crowns.add(p,[range(2.4,4.6),range(1.65,3.1),3.9],[.19,a,-.15],['#6da038','#96bc3c','#466e2e','#bccf5c'][k%4]);
      fern([p[0],p[1]-1.5,p[2]],2.2);
    }
  }
  for(let i=0;i<46;i++){
    const a=i*2.4,[x,y,z]=shell(a,14).position,thick=i%9===0;
    const bottom=thick?1.82:range(4,y-3);
    sweep([[x,y+1,z],[x+.44,y-2,z],[x+sin(i*7.54)*.89,(y+bottom)*.5,z+.23],[x-.3,bottom,z]],thick ? .36 : .085,thick ? .34 : .032,6,5,.75);
    if(thick)for(let j=0;j<5;j++)sweep([[x-.3,bottom,z],[x-.3+.45*cos(j*2.4),1.12,z+.45*sin(j*2.4)],[x+cos(j*2.4)*(1.4+j*.32),-.76,z+sin(j*2.4)*2]],.26,.084,4,5);
    if(i%2===0)fern([x+.4,y-2,z],1.55,7);
  }
  // Leafy stems attached to the skylight lip.
  for(let i=0;i<34;i++){
    const a=tau*i/34,[x,y,z]=shell(a,14).position;
    const end=[x+1.2*sin(a),y-3.6-2.35*sin(7*a),z+.9*cos(a)];
    stem([x,y+.4,z],end,.087);
    for(let k=1;k<=5;k++){
      const t=k/5;
      leaves.add([x+(end[0]-x)*t,y+.4+(end[1]-y-.4)*t,z+(end[2]-z)*t],[1.6,1.8,2.1],[.5,2.4*k+a,0,'YXZ'],k%2?'#8ba63b':'#5c8b3b');
    }
  }
  for(let i=0;i<38;i++){
    const [x,y,z]=shell(i*2.4,11).position;
    const end=[x,y-4-2*sin(i),z];
    stem([x,y+.65,z],end,.08);
    for(let j=0;j<7;j++){
      const p=[x,end[1]+.44*j,z];
      leaves.add(p,[1.35,1.43,1.5],[.72,i+j*2.4,.16,'YXZ'],j%2?'#8eae3d':'#3d7935');
    }
  }
  const roots=new T.BufferGeometry();
  roots.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  roots.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  roots.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  roots.setIndex(indices);roots.computeVertexNormals();
  mesh(roots,standard('#ffffff',{map:bark,vertexColors:true,flatShading:true,side:T.DoubleSide}));

  // Shallow turquoise shelves and a deeper pool, visible through the water.
  const bed=mesh(surface(80,14,(u,v)=>{
    const [x,,z]=cenoteShorePoint(u*tau,v*1.03,config.water);
    return {position:[x,-6+v*v*3.8+.4*sin(.4*x)*cos(.42*z),z],uv:[u,v],
      color:new T.Color('#086072').multiplyScalar(.54+.43*sin(x*.3)*cos(z*.31))};
  }),stone);
  bed.castShadow=false;
  const wetStone=standard('#ffffff',{flatShading:true});
  wetStone.onBeforeCompile=shader=>{
    shader.uniforms.caveTime=time;
    shader.vertexShader='varying vec3 bedPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbedPoint=(instanceMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 bedPoint;uniform float caveTime;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec2 p=bedPoint.xz*2.5;
      float v=sin(p.x+sin(p.y+caveTime*.5))+sin(p.y*1.5+cos(p.x+caveTime*.64));
      totalEmissiveRadiance+=vec3(.06,.39,.31)*(1.-smoothstep(.02,.21,abs(v)))*smoothstep(-2.9,-.3,bedPoint.y);
    `);
  };
  const shoal=pool(new T.IcosahedronGeometry(1),wetStone,false);
  for(const [cx,cz,w,d] of [[-19,17,5,6],[-14,9,5,4],[-4,6,5,3],[5,-8,8,6],[16,10,9,6],[-23,-13,6,7]]){
    shoal.add([cx,-4.3,cz],[w+1,2.46,d+1],null,'#166961');
    for(let i=0;i<53;i++){
      const a=i*2.4,r=range(.15,1),x=cx+cos(a)*r*w,z=cz+sin(a)*r*d,size=range(.3,1.22);
      const y=-1.92-r*r*1.52;
      shoal.add([x,y,z],[size*1.24,size,size],[.24,a,.2],['#3b9992','#88c8a2','#286865','#afc290'][i%4]);
      if(i%8===0)fern([x,y+size*.63,z],.58);
    }
  }
  for(const {from,to,radius} of config.landmarks.submergedLogs){
    stem(from,to,radius,'#aab787');
    for(let k=1;k<6;k++){
      const p=from.map((v,j)=>v+(to[j]-v)*k/6);
      stem(p,[p[0]+(k%2?2:-2.3),p[1]+.41,p[2]-1.9],radius*.28);
    }
  }
  stem([-21,-1.37,18],[-14,-.65,10],.28);
  stem([-18.8,-1.15,15.5],[-19.3,-.37,13.5],.14);
  stem([-17.6,-1,14],[-15.1,-.8,13.6],.12);

  // Model the station around the original ledge and leave the centre open.
  const ledgeShape=new T.Shape();config.water.ledge.forEach(([x,z],i)=>i?ledgeShape.lineTo(x,-z):ledgeShape.moveTo(x,-z));ledgeShape.closePath();const ledgeGeo=new T.ExtrudeGeometry(ledgeShape,{depth:1.0,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.3,bevelThickness:.15});ledgeGeo.rotateX(-Math.PI/2);ledgeGeo.translate(0,-.4,0);mesh(ledgeGeo,standard('#77654a',{flatShading:true}));

  for(let i=0;i<33;i++){
    const z=range(15,26),x=-23-Math.max(0,20-z)*.4;
    rubble.add([x,.03,z],[range(.35,.72),range(.39,.76),range(.5,1)],[.12,i,.2],i%2?'#605445':'#736a48');
  }
  for(let i=0;i<23;i++){
    const z=range(14,23),x=-27.4+range(-.6,.75);
    rocks.add([x,1,z],[1.22,range(.9,2.85),1.2],[.1,z,.2],'#334446');
    fern([x+.85,range(.8,2.12),z],range(.64,1.42));
  }
  for(let i=0;i<12;i++)fern([-25.6+range(-.29,.18),.74,range(18,22)],range(.38,.88));
  for(let i=0;i<52;i++){
    const z=range(15.3,22),x=-23-Math.max(0,20-z)*.4;
    const w=range(.1,.37);
    rubble.add([x+.08,.53,z],[w*1.36,range(.22,.42),w*1.75],[.2,z,-.1],['#544639','#927950','#786b47','#798146'][i%4]);
    if(i%7===0)fern([x+.11,.71,z],.31,6);
  }
  for(let i=0;i<64;i++){
    const x=range(-25,-23.32),z=range(19,21.8);
    rubble.add([x,.732,z],[.16,range(.02,.083),.11],[.05,i,.12],i%2?'#968268':'#554537');
  }
  for(let i=0;i<5;i++)fern([-24.5,.76,19.32+i*.19],.59,11);
  const box=pool(new T.BoxGeometry(1,1,1),standard('#ffffff',{roughness:.6}));
  const bronze='#99733d',trim='#252d2c';
  for(const [x,z,w,h,d,c] of [[-25,16.69,1.22,.59,.86,'#4e3929'],[-24.33,18.39,1.23,.47,.75,'#a27d34']]){
    const y=.75+h;
    box.add([x,y-h/2,z],[w,h,d],null,c);
    box.add([x,y-.055,z],[w+.042,.061,d+.04],null,trim);
    box.add([x,y+.04,z],[w+.018,.118,d+.022],null,c);
    for(const dx of [-.43,.43]){
      box.add([x+dx,y-.16,z],[.075,.53,d+.046],null,trim);
      box.add([x+dx,y-.1,z+d/2+.03],[.126,.15,.044],null,bronze);
    }
    box.add([x,y-.24,z+d/2+.04],[.32,.067,.076],null,trim);
    for(const dx of [-.13,.13])box.add([x+dx,y-.195,z+d/2+.033],[.05,.12,.05],null,trim);
  }
  const lampX=-25,lampZ=16.69;
  const light=new T.PointLight('#ffae43',7.8,6,2);
  light.position.set(lampX,1.8,lampZ+.18);root.add(light);
  const iron=standard('#554331',{metalness:.23}),glass=standard('#fff8bd',{emissive:'#ffbc41',emissiveIntensity:3});
  mesh(new T.CylinderGeometry(.16,.2,.092,10),iron,[lampX,1.49,lampZ]);
  mesh(new T.CylinderGeometry(.12,.14,.31,10),glass,[lampX,1.69,lampZ]);
  mesh(new T.CylinderGeometry(.077,.18,.103,10),iron,[lampX,1.89,lampZ]);
  for(const dx of [-.145,.145])box.add([lampX+dx,1.69,lampZ],[.025,.34,.03],null,trim);
  mesh(new T.TorusGeometry(.107,.013,5,14),iron,[lampX,1.99,lampZ]);
  box.add([-23.81,.81,17.36],[.32,.11,.31],null,trim);
  box.add([-23.81,1.01,17.36],[.055,.41,.055],null,bronze);
  mesh(new T.TorusGeometry(.086,.019,5,10,Math.PI),iron,[-23.81,1.29,17.36]).rotation.z=Math.PI;
  return {spikes,bed,shoal,leaves};
}
