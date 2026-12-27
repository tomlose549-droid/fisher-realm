import * as T from '../vendor/three.module.js';
import {createResourceScope} from '../scene-resources.js';
import {ROOM,isTank,sizes} from '../aquarium-layout.js';

const tau=Math.PI*2;
function seed(n){return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}
function paint(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
const flat=(color,options)=>new T.MeshBasicMaterial({color,...options});
const matte=(color,options)=>new T.MeshStandardMaterial({color,roughness:.78,...options});
function mesh(g,geo,mat,x=0,y=0,z=0){
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m;
}
function box(g,w,h,d,mat,x,y,z){return mesh(g,new T.BoxGeometry(w,h,d),mat,x,y,z);}
function plane(g,w,h,mat,x,y,z){return mesh(g,new T.PlaneGeometry(w,h),mat,x,y,z);}
function group(scene,x=0,z=0,yaw=0){
  const g=new T.Group();g.position.set(x,0,z);g.rotation.y=yaw;scene.add(g);return g;
}
function wash(c,x,y,w,h,color){
  c.save();c.translate(x,y);c.scale(w,h);
  const glow=c.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,color);glow.addColorStop(1,'transparent');
  c.fillStyle=glow;c.fillRect(-1,-1,2,2);c.restore();
}
function gradient(c,w,h,colors){
  const grad=c.createLinearGradient(0,0,0,h);
  colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v));c.fillStyle=grad;c.fillRect(0,0,w,h);
}
function timber(c,w,h,pitch){
  const r=seed(723);
  for(let i=0;i<w;i++){
    c.fillStyle='rgba(62,26,6,'+(r()*.085+.04*Math.sin(i*.09))+')';
    c.fillRect(i,0,1,h);
  }
  for(let i=0;i<w;i+=pitch){
    c.fillStyle='#29180669';c.fillRect(i,0,Math.max(1,pitch*.095),h);
    c.fillStyle='#ffedcd6b';c.fillRect(i+Math.max(1,pitch*.1),0,1,h);
  }
}
function floorMap(){
  return paint(1024,1024,(c,w,h)=>{
    const r=seed(91);
    c.fillStyle='#c5c2b7';c.fillRect(0,0,w,h);
    for(let i=0;i<18000;i++){
      c.fillStyle=r()<.5?'#837a6b31':'#fcf8ed59';c.fillRect(r()*w,r()*h,r()*2+1,r()*1.5+.5);
    }
    for(let i=0;i<10;i++)for(let j=0;j<10;j++){
      c.fillStyle='rgba(255,247,233,'+r()*.16+')';c.fillRect(i*w/10,j*h/10,w/10,h/10);
      c.strokeStyle='#645b4d44';c.lineWidth=.75;c.strokeRect(i*w/10,j*h/10,w/10,h/10);
    }
    for(const x of [225,516,810])for(const y of [160,498,865])wash(c,x,y,220,140,'#fffdf1ac');
    for(let i=0;i<4;i++){c.translate(w,0);c.rotate(Math.PI/2);gradient(c,w,95,['#342a2088','#53494021','#53494000']);}
  });
}
function wallMap(style){
  return paint(2048,410,(c,w,h)=>{
    gradient(c,w,h,{
      white:['#d2d4cd','#faf9f4','#f2f1ea','#e5e6df','#c1c4bd'],
      wood:['#ba9367','#f7d4ac','#deb88e','#be936e','#926843'],
      sea:['#12383d','#367176','#286168','#20515b','#123840']
    }[style]);
    if(style==='wood')timber(c,w,h,64);
    for(let i=1;i<10;i++){c.fillStyle='#263b4025';c.fillRect(w*i/10,0,1,h);}
    for(const x of [352,782,1266,1696])wash(c,x,12,205,410,'#fff3d582');
    gradient(c,w,55,['#ffedc0c9','#ffe9b000']);
  });
}
function panelMap(n){
  return paint(480,480,(c,w,h)=>{
    const r=seed(n*789+91);
    c.fillStyle='#f5efdc';c.fillRect(0,0,w,h);
    c.fillStyle=n%2?'#e9ae69':'#98c7b7';c.beginPath();c.arc(257,201,128,0,tau);c.fill();
    for(let i=0;i<32;i++){
      c.save();c.translate(250+r()*120-60,470);
      c.rotate((r()-.5)*1.85);c.scale(.5+r()*.9,.5+r()*.7);
      c.fillStyle=['#1e4947','#507f66','#38615b','#264d4c','#8da165'][i%5];
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-20,-80,-83,-150,15,-315);c.bezierCurveTo(-5,-135,32,-170,0,0);c.fill();
      c.restore();
    }
    c.lineWidth=52;c.strokeStyle='#f5efdc';c.strokeRect(0,0,w,h);
  });
}
function typography(label,sub,dark=false){
  return paint(1024,290,(c,w,h)=>{
    c.fillStyle=dark?'#fcf1d4':'#174b4e';c.textAlign='center';
    c.font='600 122px "Microsoft YaHei",sans-serif';c.fillText(label,w/2,152);
    c.font='500 42px Arial,sans-serif';c.fillText(sub,w/2,244);
  });
}
function buildHall(scene,world){
  const wall=flat(0xffffff,{map:wallMap('white')});
  const floor=flat(0xffffff,{map:floorMap()});
  const ceiling=flat(0xffffff,{map:paint(512,512,(c,w,h)=>{
    c.fillStyle='#d5d4cb';c.fillRect(0,0,w,h);
    for(let i=0;i<5;i++)wash(c,(i+.5)*w/5,h/2,50,620,'#fff8e3cf');
    for(let i=0;i<4;i++){c.translate(w,0);c.rotate(Math.PI/2);gradient(c,w,38,['#40342a52','#40342a00']);}
  })}),light=flat(0xfffbe6),metal=flat(0x485852),oak=flat(0xb08861);
  const art=[],ink=flat(0xffffff,{transparent:true,map:typography('水 族 馆','A Q U A R I U M    /    0 1')});
  const L=ROOM.side,H=ROOM.height;
  const ground=plane(world,L,L,floor,0,0,0);
  ground.rotation.x=-Math.PI/2;
  plane(scene,L,L,ceiling,0,H,0).rotation.x=Math.PI/2;
  for(let i=0;i<4;i++){
    const g=group(scene,0,0,i*Math.PI/2),z=-L/2;
    plane(g,L,H,wall,0,H/2,z);
    box(g,L,.085,.035,metal,0,.0425,z+.0175);
    box(g,L,.02,.05,oak,0,.09,z+.025);
    box(g,L,.045,.14,oak,0,H-.023,z+.07);
    box(g,L,.01,.047,light,0,H-.049,z+.07);
    if(i===0)plane(g,1.96,.555,ink,-3.21,1.1,z+.01);
    if(i===2){
      for(const dir of [-1,1]){
        box(g,.78,1.86,.04,matte(0xcda47a,{map:paint(300,512,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);timber(c,w,h,60);})}),dir*.397,.93,z+.023);
        box(g,.026,.36,.05,metal,dir*.065,1,z+.061);
      }
      plane(g,1.9,.54,flat(0xffffff,{map:typography('出口','E X I T',true),transparent:true}),0,1.52,z+.05);
    }
    for(const x of [[3.21],[2.9],[-3,3],[-2.9]][i]){
      box(g,1.19,1.19,.055,oak,x,1,z+.035);
      const material=flat(0xffffff,{map:panelMap(i)});
      art.push(material);plane(g,1.14,1.14,material,x,1,z+.065);
    }
    for(const x of [-3.28,-1.18,1.18,3.28]){
      box(g,.33,.025,.095,metal,x,H-.016,z+.39);
      box(g,.28,.009,.072,light,x,H-.032,z+.39);
    }
  }
  for(let i=-2;i<=2;i++){
    box(scene,.018,.01,9.6,oak,i*2,H-.006,0);
    if(i<2){
      box(scene,.32,.018,9.5,flat(0xc4bdb0),i*2+1,H-.01,0);
      box(scene,.276,.01,9.4,light,i*2+1,H-.022,0);
    }
  }
  const sky=new T.HemisphereLight(0xfff8ec,0x9fbbba,1.9),sun=new T.DirectionalLight(0xfffbec,1.7);
  sun.position.set(-2,5,2);world.add(sky,sun);
  let current='white';
  function apply(layout){
    if(current!==layout.wall){
      current=layout.wall;wall.map.dispose();wall.map=wallMap(current);
      ink.map.dispose();ink.map=typography('水 族 馆','A Q U A R I U M    /    0 1',current==='sea');
    }
    const [tone,bulb,power]={
      day:[0xffffff,0xfffdeb,1],warm:[0xffd6a4,0xffe5a4,.86],blue:[0x688eae,0x9edfff,.36]
    }[layout.light];
    for(const mat of [wall,floor,ceiling,...art])mat.color.set(tone);
    light.color.set(bulb);sky.intensity=1.9*power;sun.intensity=1.7*power;sun.color.set(bulb);
  }
  return {apply,ground};
}

function waterMaterial(time,mode){
  return new T.ShaderMaterial({
    uniforms:{time,mode:{value:mode}},side:T.DoubleSide,
    transparent:mode!==0,depthWrite:mode===0,
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform float time,mode;
      varying vec2 st;
      float wave(vec2 p){
        return sin(p.x*7.+sin(p.y*4.+time)*1.7+time)+sin(p.y*6.+sin(p.x*3.+time*.7)*1.8-time*.65);
      }
      void main(){
        float y=st.y;
        float rays=sin(st.x*64.+y*5.+time*.32)*.45+sin(st.x*42.+y*4.-time*.23)*.35+sin(st.x*154.+y*11.)*.2;
        vec3 color=mix(vec3(.003,.043,.063),vec3(.027,.46,.52),pow(y,1.7));
        color+=vec3(.12,.36,.33)*pow(y,6.)+vec3(.044,.108,.1)*rays*y;
        float a=1.;
        if(mode==1.){
          float strip=fract(st.x*3.-y*.125);
          float rim=smoothstep(.935,.99,y);
          color=vec3(.44,.9,.96);
          a=.048+max(0.,rays)*.05+(1.-smoothstep(.01,.062,strip))*.085+rim*.18;
        }else if(mode==2.){
          float w=wave(st*vec2(6.,2.));
          color=vec3(.42,.93,.98)+w*.12;
          a=.29+pow(1.-abs(w)*.5,7.)*.4;
        }
        gl_FragColor=vec4(color,a);
        #include <colorspace_fragment>
      }
    `
  });
}
function stones(g,w,d,circular,bed,base,r,detail){
  const palette={sand:[0xe0cfaa,0xf1e9ce,0xb3a187],gravel:[0xa09179,0x6c6658,0xc4b89e],basalt:[0x303839,0x485051,0x222829]}[bed];
  const count=Math.ceil((180+detail*205)*w*d),grain=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),matte(0xffffff),count);
  const dummy=new T.Object3D();
  for(let i=0;i<count;i++){
    const x=r()-.5,z=r()-.5;
    if(circular&&x*x+z*z>.21){i--;continue;}
    const s=.006+r()**3*(bed==='gravel'?.035:.019);
    dummy.position.set(x*(w-.09),base,z*(d-.09));dummy.rotation.set(r(),r(),r());dummy.scale.set(s*1.35,s*.65,s);
    dummy.updateMatrix();grain.setMatrixAt(i,dummy.matrix);
    grain.setColorAt(i,new T.Color(palette[i%3]).multiplyScalar(.8+r()*.3));
  }
  g.add(grain);
}
function rock(g,moss,r){
  const rocks=matte(0xffffff,{vertexColors:true,flatShading:true});
  for(let i=0;i<(moss?1:3);i++){
    const size=moss?.11:i===0?.167:.075;
    const geo=new T.DodecahedronGeometry(1,2),p=geo.attributes.position,colors=[];
    const phase=r()*tau;
    for(let j=0;j<p.count;j++){
      const a=p.getX(j),b=p.getY(j),c=p.getZ(j);
      const rough=1+.125*Math.sin(8*a+2*c+phase)*Math.cos(7*b+3*c)+.055*Math.cos(16*a+15*b+4*c);
      p.setXYZ(j,(a*.83+b*.2)*rough,b*rough,c*.76*rough);
      const k=(.32+.6*(b+1))*(.72+r()*.36+.14*Math.sin(32*b+7*a+phase));
      if(moss&&b>.06+.15*Math.cos(8*a))colors.push(.122*k,.288*k,.045*k);
      else colors.push(.16*k,.204*k,.19*k);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    const m=mesh(g,geo,rocks,i?(i===1?.146:-.139):0,size*.22,i?.064:0);
    m.scale.set(size,size*(moss?.84:i?1.32:2.25),size);
    m.rotation.y=r()*.55;
  }
}
function plants(g,style,r,time,detail){
  const positions=[],colors=[],indices=[],motion=[];
  const palette={meadow:[0xb1e857,0x62b941,0x358e45,0x9ad33f],ribbon:[0x82df88,0x44b589,0x209c70],ruby:[0xe5774c,0xa82b40,0xfeae55,0xc34437]}[style];
  const clusters=Math.ceil(14*detail);
  for(let i=0;i<clusters;i++){
    const angle=i*2.4,dist=.079*Math.sqrt(i/clusters);
    const x=dist*Math.cos(angle),z=dist*Math.sin(angle);
    const height=(style==='ribbon'?.79:style==='ruby'?.59:.68)*(1-dist*7.6)*(.96+.04*r());
    const color=new T.Color(palette[i%palette.length]);
    for(let j=0;j<10;j++){
      const a=r()*tau,h=height*(.42+.55*r()),wide=(style==='ribbon'?.012:.019)+r()*.026;
      const spread=(.165-dist*.73)*(.64+.36*r()),phase=r()*tau;
      const dx=Math.cos(a),dz=Math.sin(a);
      for(let t=0;t<=6;t++){
        const v=t/6,m=Math.sin(v*Math.PI),q=spread*(v*.68+v*v*.32);
        const blade=wide*(style==='ribbon'?(1-v**5):m**.7);
        const px=x+q*dx+.012*m*Math.sin(phase+5*v),py=h*(v+.075*m),pz=z+q*dz;
        const k=positions.length/3;
        for(let side=-1;side<=1;side++){
          positions.push(px-side*dz*blade,py+(side===0?.32*blade:0),pz+side*dx*blade);
          const br=(.13+v*.98)*(side===0?1.24:side===1?.76:1);
          colors.push(color.r*br,color.g*br,color.b*br);
          motion.push(phase,h*v*v);
        }
        if(t)indices.push(k-3,k-2,k,k,k-2,k+1,k-2,k-1,k+1,k+1,k-1,k+2);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('motion',new T.Float32BufferAttribute(motion,2));geo.setIndex(indices);
  const mat=flat(0xffffff,{side:T.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=time;
    shader.vertexShader='uniform float clock; attribute vec2 motion;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed=position; transformed.x+=.025*motion.y*sin(clock*1.2+motion.x+position.z*3.);');
  };
  mesh(g,geo,mat);
}
function bubbles(g,w,base,r,time){
  const geo=new T.BufferGeometry(),p=[];
  for(let i=0;i<45;i++)p.push(w*(i%2?.294:-.29)+r()*.055,r(),.06+r()*.13);
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const mat=new T.ShaderMaterial({uniforms:{time},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      void main(){
        float h=fract(position.y+time*(.14+.3*position.z));
        vec4 p=modelViewMatrix*vec4(position.x+.027*sin(h*9.+position.y*56.),h*.82,position.z,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((5.+position.y*9.)/-p.z,1.,14.);
      }`,
    fragmentShader:`
      void main(){
        float d=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(.81,.99,1.,(.12+.58*smoothstep(.26,.42,d))*(1.-smoothstep(.42,.5,d)));
      }`});
  const points=new T.Points(geo,mat);points.position.y=base;g.add(points);
}

function buildDisplay(scene,layout,time,detail){
  const index=layout.id-1,g=group(scene),lid=group(g);
  const {width:w,depth:d}=sizes[layout.type],round=layout.type==='round';
  const display={root:g,lid,scope:createResourceScope(g),items:new Map()};
  const r=seed(2263+index);
  const shadow=paint(256,128,(c,W,H)=>{
    c.filter='blur(9px)';c.fillStyle='#13221fb0';
    if(round){c.beginPath();c.ellipse(W/2,H/2,90,43,0,0,tau);c.fill();}
    else c.fillRect(27,26,202,76);
  });
  plane(g,w*1.3,d*1.62,flat(0xffffff,{map:shadow,transparent:true,depthWrite:false}),0,.003,0).rotation.x=-Math.PI/2;
  const trim=matte(0x263c3d,{metalness:.42,roughness:.32});
  const cabinet=matte(0xffffff,{map:paint(1024,192,(c,W,H)=>{
    gradient(c,W,H,['#836044','#d7ad82','#c29669','#946b46']);timber(c,W,H,round?13:18);
  })});
  const glow=flat(0xd2ffff),cap=matte(0x203435),warm=flat(0xffdda1);
  function slab(y,h,inset,mat){
    const parent=y>1.6?lid:g;
    if(round){
      const radius=w/2-inset;
      return mesh(parent,new T.CylinderGeometry(radius,radius,h,80),mat,0,y,0);
    }
    return box(parent,w-2*inset,h,d-2*inset,mat,0,y,0);
  }
  slab(.045,.09,.058,cap);slab(.098,.016,.05,warm);
  slab(.367,.52,.014,cabinet);slab(.65,.05,0,trim);
  slab(.678,.007,.01,glow);
  const label=paint(512,132,(c,W,H)=>{
    c.fillStyle='#183436';c.fillRect(0,0,W,H);c.fillStyle='#fbe2b4';c.font='48px Georgia';c.fillText(String(index+1).padStart(2,'0'),34,83);
    c.fillRect(121,36,1,60);c.font='500 33px Arial';c.fillText({wide:'PANORAMA',cube:'CUBE',round:'CYLINDER'}[layout.type],158,78);
  });
  box(g,.45,.116,.016,flat(0xffffff,{map:label}),0,.424,d/2+.006);
  const base=.755,top=1.61,h=top-.68;
  slab(.718,.074,.015,matte({sand:0xe0cfaa,gravel:0xa09179,basalt:0x303839}[layout.bed]));
  stones(g,w,d,round,layout.bed,base,r,detail);
  bubbles(lid,w,base,r,time);
  const back=waterMaterial(time,0),glass=waterMaterial(time,1),surface=waterMaterial(time,2);
  const y=.68+h/2;
  if(round){
    back.side=T.BackSide;glass.side=T.FrontSide;
    mesh(g,new T.CylinderGeometry(w/2-.008,w/2-.008,h,96,1,true),back,0,y,0);
    mesh(g,new T.CylinderGeometry(w/2,w/2,h,96,1,true),glass,0,y,0).renderOrder=2;
    mesh(lid,new T.CircleGeometry(w/2,80),surface,0,top,0).rotation.x=-Math.PI/2;
  }else{
    back.side=T.BackSide;
    plane(g,w,h,back,0,y,-d/2).rotation.y=Math.PI;
    plane(g,w,h,back,0,y,d/2);
    plane(g,w,h,glass,0,y,-d/2).rotation.y=Math.PI;
    const inside=waterMaterial(time,0);inside.side=T.BackSide;
    glass.side=T.FrontSide;
    plane(g,w,h,glass,0,y,d/2).renderOrder=2;
    for(const sign of [-1,1]){
      plane(g,d,h,inside,sign*w/2,y,0).rotation.y=sign*Math.PI/2;
      plane(g,d,h,glass,sign*w/2,y,0).rotation.y=sign*Math.PI/2;
      for(const end of [-1,1])box(g,.013,h,.013,glow,sign*w/2,y,end*d/2);
    }
    plane(lid,w,d,surface,0,top,0).rotation.x=-Math.PI/2;
  }
  slab(top+.012,.019,0,trim);slab(top-.005,.008,.006,glow);
  slab(top+.037,.032,.025,cap);
  const lightSpill=paint(256,128,(c,W,H)=>wash(c,W*.5,H*.5,W*.5,H*.5,'#74f3fd88'));
  plane(g,w*1.36,1.8,flat(0xffffff,{map:lightSpill,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,.004,d*.47).rotation.x=-Math.PI/2;
  return display;
}


function model(g,type,time,detail){
  const r=seed(51),wood=matte(0xbc8356),ink=matte(0x254142);
  const cylinder=(a,b,h,y,m)=>mesh(g,new T.CylinderGeometry(a,b,h,36),m,0,y,0);
  if(type==='rock'||type==='moss')rock(g,type==='moss',r);
  else if(type==='wood'){
    const bark=matte(0x704531,{flatShading:true});
    function limb(points,w){
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      const geo=new T.TubeGeometry(curve,14,w,8,false),pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const t=Math.floor(i/9)/14;
        const pt=new T.Vector3().fromBufferAttribute(pos,i).lerp(curve.getPointAt(t),t*.91);
        pos.setXYZ(i,pt.x,pt.y,pt.z);
      }
      geo.computeVertexNormals();mesh(g,geo,bark);
    }
    limb([[-.3,.013,0],[-.16,.097,.025],[.06,.125,-.035],[.22,.29,0],[.38,.33,.08]],.078);
    limb([[-.04,.11,0],[.12,.08,.035],[.24,.04,.072],[.31,.009,.05]],.045);
    limb([[.07,.135,-.03],[.074,.29,-.04],[.02,.38,-.08],[.06,.51,-.1]],.037);
    limb([[-.16,.094,.02],[-.12,.215,.05],[-.214,.32,.08]],.034);
    limb([[.214,.28,0],[.24,.35,0],[.23,.41,-.065]],.021);
  }else if(type==='bench'){
    for(const side of [-1,1]){
      box(g,.065,.39,.39,ink,side*.55,.195,0);
      box(g,.09,.03,.42,wood,side*.55,.025,0);
    }
    for(let i=-2;i<=2;i++)box(g,1.45,.063,.085,wood,0,.411,i*.096);
  }else if(type==='pot'){
    cylinder(.24,.18,.42,.21,matte(0xe5dec8));cylinder(.244,.244,.027,.405,wood);
    cylinder(.224,.224,.02,.426,matte(0x433325));
    const leaves=group(g);leaves.position.y=.436;leaves.scale.set(1.95,1.59,1.95);
    plants(leaves,'ribbon',r,time,detail);
  }else if(type==='lantern'){
    cylinder(.21,.218,.052,.026,ink);cylinder(.022,.026,1.04,.55,wood);
    cylinder(.15,.218,.44,1.234,flat(0xffe8ad));
    cylinder(.154,.154,.017,1.46,wood);cylinder(.22,.22,.017,1.014,wood);
  }else plants(g,type,r,time,detail);
  const {width,depth}=sizes[type];
  const shade=paint(96,96,(c,w,h)=>wash(c,w/2,h/2,w/2,h/2,'#102922b0'));
  plane(g,width*1.32,depth*1.36,flat(0xffffff,{map:shade,transparent:true,depthWrite:false}),0,.006,0).rotation.x=-Math.PI/2;
}

export function createGallery(canvas,settings){
  const renderer=new T.WebGLRenderer({canvas,antialias:settings.quality!=='low',alpha:false});
  const scene=new T.Scene(),hall=group(scene),camera=new T.PerspectiveCamera(54,1,.025,22);
  const plan=new T.OrthographicCamera(-1,1,1,-1,.01,30),time={value:0};
  const scope=createResourceScope(scene),objects=new Map(),templates=new Map(),library=group(scene);
  library.visible=false;
  const detail=settings.quality==='low'?.45:settings.quality==='medium'?.7:1;
  let room,width=0,height=0;
  function dispose(){
    scope.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  try{
    renderer.setPixelRatio(Math.min(devicePixelRatio,settings.quality==='high'?1.65:1));
    room=buildHall(hall,scene);
  }catch(error){dispose();throw error;}
  // Reuse a small, bounded set of meshes. Moving and rotating only update transforms.
  function instance(parent,type){
    if(!templates.has(type)){
      const g=group(library);
      model(g,type,time,detail);templates.set(type,g);
    }
    const root=templates.get(type).clone();parent.add(root);
    return root;
  }
  function place(root,o,y){
    root.position.set(o.x,y,o.z);root.rotation.y=o.yaw;root.scale.setScalar(o.scale??1);
  }
  function sync(map,list,parent,inside){
    for(const [id,node] of map){
      const o=list.find(t=>t.id===id);
      if(o&&node.type===o.type&&node.bed===o.bed)continue;
      // Detach borrowed decorations before releasing the tank's unique resources.
      node.items?.forEach(child=>child.root.removeFromParent());
      node.root.removeFromParent();node.scope?.dispose();map.delete(id);
    }
    for(const o of list){
      let node=map.get(o.id);
      if(!node){
        node=isTank(o)?buildDisplay(scene,o,time,detail):{root:instance(parent,o.type)};
        node.type=o.type;node.bed=o.bed;map.set(o.id,node);
      }
      place(node.root,o,inside ? .755 : 0);
      if(node.items)sync(node.items,o.items,node.root,true);
    }
  }
  function apply(layout){
    room.apply(layout);sync(objects,layout.objects,scene,false);
  }
  const ray=new T.Raycaster();
  function pick(x,y){
    ray.setFromCamera(new T.Vector2(x,y),camera);
    // Match the visible cylinder/foliage instead of picking through empty box corners.
    // Only intersect the tank shell, never the thousands of underwater grains.
    const surfaces=[];
    for(const n of objects.values()){
      for(const part of n.root.children){
        if(part.isMesh&&!part.isInstancedMesh&&part.position.y>.02)surfaces.push(part);
      }
      if(n.lid)surfaces.push(...n.lid.children.filter(m=>m.isMesh));
      else surfaces.push(...n.root.children.filter(m=>m.isGroup));
    }
    const [hit]=ray.intersectObjects(surfaces,true);
    if(hit){
      let g=hit.object;while(g.parent!==scene)g=g.parent;
      for(const [id,n] of objects)if(n.root===g)return id;
    }
    const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,-1),4.94),new T.Vector3());
    return point&&Math.abs(point.x)<.79&&point.y>=0&&point.y<1.86?'exit':null;
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w===width&&h===height)return;
    width=w;height=h;
    renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.fov=Math.min(85,Math.max(54,2*Math.atan(.54/camera.aspect)*180/Math.PI));
    camera.updateProjectionMatrix();
  }
  const paper=new T.Color(0x284246),deep=new T.Color(0x183338);
  function render(p,mode,parent,scale,seconds){
    time.value=seconds;
    const top=mode==='edit',first=!top&&mode!=='front';
    hall.visible=first;room.ground.visible=!parent;
    scene.background=parent?deep:paper;
    for(const [id,node] of objects){
      node.root.visible=first||!parent||id===parent.id;
      if(node.lid)node.lid.visible=!top;
    }
    if(first){
      camera.position.set(p.x,ROOM.eye,p.z);
      camera.rotation.set(p.pitch,p.yaw,0,'YXZ');
      renderer.render(scene,camera);return;
    }
    const w=canvas.clientWidth/scale,h=canvas.clientHeight/scale;
    Object.assign(plan,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});plan.updateProjectionMatrix();
    const {x=0,z=0,yaw=0}=parent??{};
    if(top){
      plan.position.set(x,12,z);plan.rotation.set(-Math.PI/2,yaw,0,'YXZ');
    }else{
      plan.position.set(x+Math.sin(yaw)*4,1.4,z+Math.cos(yaw)*4);plan.lookAt(x,.9,z);
    }
    renderer.render(scene,plan);
  }
  return {apply,pick,render,resize,dispose};
}
