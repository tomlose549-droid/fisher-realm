import {bedValues,hangings,paintings,plot,sandHeight,wallItem} from '../aquarium-plots.js';
import {assetUrl} from '../release-assets.js';
import * as T from '../vendor/three.module.js';
import {createResourceScope} from '../scene-resources.js';
import {ROOM,STAND,isTank,modelScale,sizes,footprintOf,decorHeight,isStone,limits,stoneHeight,aquaticPlants,reefLife} from '../aquarium-layout.js';
import {buildCollectible} from './aquarium-collection.js';
import {plantGeometry} from './aquarium-plants.js';
import {riverbedGeometry} from './aquarium-riverbed.js';
import {reefGeometry} from './aquarium-reef.js';
import {residents} from '../aquarium-stock.js';
import {habitat,swimmer} from '../aquarium-swim.js';
import {isAnemone,isCoral,coralSeat,supportLift,anemoneOffset,showpieces,riverbed} from '../aquarium-layout.js';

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
function floorMap(repeat){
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
    if(!repeat)for(let i=0;i<4;i++){c.translate(w,0);c.rotate(Math.PI/2);gradient(c,w,95,['#342a2088','#53494021','#53494000']);}
  });
}
function wallMap(style){
  const map=paint(2048,410,(c,w,h)=>{
    gradient(c,w,h,{
      white:['#d2d4cd','#faf9f4','#f2f1ea','#e5e6df','#c1c4bd'],
      wood:['#ba9367','#f7d4ac','#deb88e','#be936e','#926843'],
      linen:['#a89376','#f4ead4','#dac9ae'],slate:['#1e2937','#596576','#273546'],
      blush:['#d3a3a3','#ffe9df','#d8a3a6'],lagoon:['#84bdce','#cff0f0','#72b6c9'],
      bamboo:['#668069','#dee8c1','#91aa7d'],
      sea:['#12383d','#367176','#286168','#20515b','#123840']
    }[style]);
    if(style==='wood'||style==='bamboo')timber(c,w,h,style==='wood'?64:33);
    if(style==='linen'){
      c.fillStyle='#75492319';for(let i=0;i<w;i+=4){c.fillRect(i,0,1,h);c.fillRect(0,i,w,1);}
    }
    if(style==='lagoon'||style==='blush'){
      for(let k=0;k<5;k++){
        c.fillStyle=k%2?'#fffffe2e':'#225a6712';c.beginPath();c.moveTo(0,h);
        for(let i=0;i<=w;i+=4)c.lineTo(i,h*.43+k*44+Math.sin(i*.009+k*3)*35+Math.cos(i*.016)*12);
        c.lineTo(w,h);c.fill();
      }
    }
    for(const x of [352,782,1266,1696])wash(c,x,12,205,410,'#fff3d582');
    gradient(c,w,55,['#ffedc0c9','#ffe9b000']);
  });
  map.wrapS=T.MirroredRepeatWrapping;
  return map;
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
function buildHall(world,mask){
  const root=group(world),scene=group(root),ground=group(root),scope=createResourceScope(root);
  const area=plot(mask);
  const wall=flat(0xffffff,{map:wallMap('white')});
  const expanded=area.width>10||area.depth>10;
  const floor=flat(0xffffff,{map:floorMap(expanded)});
  const ceiling=flat(0xffffff,{map:paint(512,512,(c,w,h)=>{
    c.fillStyle='#d5d4cb';c.fillRect(0,0,w,h);
    for(let i=0;i<5;i++)wash(c,(i+.5)*w/5,h/2,50,620,'#fff8e3cf');
    if(expanded){
      c.fillStyle='#fffdf0';
      for(let i=0;i<5;i++)c.fillRect((i*2+.5)*w/10-4,0,8,h);
    }else for(let i=0;i<4;i++){c.translate(w,0);c.rotate(Math.PI/2);gradient(c,w,38,['#40342a52','#40342a00']);}
  })}),light=flat(0xfffbe6),metal=flat(0x485852),oak=flat(0xb08861);
  const H=area.height,walls=[];
  floor.map.wrapS=floor.map.wrapT=ceiling.map.wrapS=ceiling.map.wrapT=T.RepeatWrapping;
  for(const run of area.runs){
    const {x,z,width,depth}=run;
    const tile=plane(ground,width,depth,floor,x,0,z);
    tile.rotation.x=-Math.PI/2;
    const uv=tile.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5+(x+(uv.getX(i)-.5)*width)/10,.5+((uv.getY(i)-.5)*depth-z)/10);
    const roof=plane(scene,width,depth,ceiling,x,H,z);
    roof.rotation.x=Math.PI/2;
    roof.geometry.setAttribute('uv',uv.clone());
    for(let j=0;!expanded&&j<width;j++){
      const X=x-width/2+j+.5;
      if((X+4.5)%2===0)box(scene,.17,.022,depth,light,X,H-.013,z);
    }
  }
  for(const {x,z,width:w,yaw} of area.edges){
    const g=group(scene,x,z,yaw);
    const face=plane(g,w,H,wall,0,H/2,0);
    walls.push(face);
    const uv=face.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setX(i,.5+(uv.getX(i)-.5)*Math.max(.18,w/10));
    box(g,w,.085,.035,metal,0,.0425,.0175);
    box(g,w,.02,.05,oak,0,.09,.025);
    box(g,w,.045,.14,oak,0,H-.023,.07);
    box(g,w,.01,.047,light,0,H-.049,.07);
  }
  {
    const g=group(scene,0,5,Math.PI),z=0;
    for(const dir of [-1,1]){
      box(g,.78,1.86,.04,matte(0xcda47a,{map:paint(300,512,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);timber(c,w,h,60);})}),dir*.397,.93,z+.023);
      box(g,.026,.36,.05,metal,dir*.065,1,z+.061);
    }
    plane(g,1.9,.54,flat(0xffffff,{map:typography('出口','E X I T',true),transparent:true}),0,1.52,z+.05);
  }
  const sky=new T.HemisphereLight(0xfff8ec,0x9fbbba,1.9),sun=new T.DirectionalLight(0xfffbec,1.7);
  sun.position.set(-2,5,2);root.add(sky,sun);
  let current='white';
  function apply(layout){
    if(current!==layout.wall){
      current=layout.wall;wall.map.dispose();wall.map=wallMap(current);
    }
    const [tone,bulb,power]={
      day:[0xffffff,0xfffdeb,1],warm:[0xffd6a4,0xffe5a4,.86],blue:[0x688eae,0x9edfff,.36],
      sunset:[0xffb584,0xff9b4e,.78],ice:[0xbce1ff,0xc1f3ff,1.08],rose:[0xffb8cf,0xff9aac,.84],
      mint:[0xb6f3d9,0xcaffce,.92],violet:[0xb3a1de,0xd5acff,.64]
    }[layout.light];
    for(const mat of [wall,floor,ceiling])mat.color.set(tone);
    light.color.set(bulb);sky.intensity=1.9*power;sun.intensity=1.7*power;sun.color.set(bulb);
    world.environmentIntensity=.37*power;
  }
  return {mask,scene,scope,apply,ground,walls,wall,area,get finish(){return current;}};
}

function waterMaterial(time,mode){
  return new T.ShaderMaterial({
    uniforms:{time,mode:{value:mode},fill:{value:1}},side:T.DoubleSide,
    transparent:mode!==0,depthWrite:mode===0,
    vertexShader:`
      varying vec2 st;
      varying float facing;
      void main(){
        st=uv;
        vec4 pos=modelViewMatrix*vec4(position,1.);
        vec3 view=isOrthographic?vec3(0.,0.,1.):normalize(-pos.xyz);
        facing=abs(dot(normalize(normalMatrix*normal),view));
        gl_Position=projectionMatrix*pos;
      }
    `,
    fragmentShader:`
      uniform float time,mode,fill;
      varying vec2 st;
      varying float facing;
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
          float edge=max(.003,fwidth(y));
          float line=1.-smoothstep(0.,edge*2.,abs(y-fill));
          if(fill>0.)a+=line*.58;
          if(y<fill)a+=.05;
          a+=.38*pow(clamp(1.-facing,0.,1.),4.);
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
function stones(g,w,d,circular,tank,r,detail){
  const bed=tank.bed;
  const base=(x,z)=>STAND+sandHeight(tank,x/w,z/d);
  // Share the exact same rim heights between the sculptable cap and the glass edge.
  const nx=w/d>2?80:48,nz=w/d>2?32:48;
  const geom=circular?new T.CylinderGeometry(w/2-.015,w/2-.015,1,96,1,true):
    new T.BoxGeometry(w-.03,1,d-.03,nx,1,nz);
  const material=matte({sand:0xe0cfaa,gravel:0xa09179,basalt:0x303839,coral:0xffba94,clay:0x995032}[bed],{vertexColors:true});
  // Stable local grain and thin mineral layers on the exposed cut through the bed.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 sandPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsandPos=position;');
    shader.fragmentShader='varying vec3 sandPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float along=sandPos.x+.67*sandPos.z;
      float level=sandPos.y+.014*sin(along*6.)+.009*sin(along*14.+sandPos.y*5.);
      float side=smoothstep(.58,.94,1.-abs(normalize(cross(dFdx(sandPos),dFdy(sandPos))).y));
      float vein=.066*sin(level*87.)+.034*sin(level*156.+along*4.)+.018*sin(level*391.);
      vec3 grain=fract(floor(sandPos*512.)*vec3(.1031,.11369,.13787));
      grain+=dot(grain,grain.yzx+19.19);
      float speckle=fract((grain.x+grain.y)*grain.z)-.5;
      diffuseColor.rgb*=1.+vein*side+.27*speckle;
    `);
  };
  const surfaces=[geom];
  if(circular)surfaces.push(new T.RingGeometry(0,w/2-.015,96,32).rotateX(-Math.PI/2));
  const parts=surfaces.map(geo=>{
    const p=geo.attributes.position,colors=new T.BufferAttribute(new Float32Array(p.count*3),3);
    geo.setAttribute('color',colors);
    const raised=Array.from({length:p.count},(_,i)=>geo!==geom||p.getY(i)>0);
    return {surface:mesh(g,geo,material),p,colors,raised};
  });
  const palette={coral:[0xffb69c,0xffd0bf,0xff8c78],clay:[0x914628,0xba6f47,0x693a2c],sand:[0xe0cfaa,0xf1e9ce,0xb3a187],gravel:[0xa09179,0x6c6658,0xc4b89e],basalt:[0x303839,0x485051,0x222829]}[bed];
  const count=Math.min(2200,Math.ceil((180+detail*205)*w*d)),grain=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),matte(0xffffff),count);
  const dummy=new T.Object3D(),heights=[];
  for(let i=0;i<count;i++){
    const x=r()-.5,z=r()-.5;
    if(circular&&x*x+z*z>.21){i--;continue;}
    const s=bed==='gravel' ? .006+r()**3*.035 : .003+r()**4*.012;
    dummy.position.set(x*(w-.09),base(x*(w-.09),z*(d-.09)),z*(d-.09));dummy.rotation.set(r(),r(),r());dummy.scale.set(s*1.35,s*.65,s);
    heights.push(s*.14);dummy.updateMatrix();grain.setMatrixAt(i,dummy.matrix);
    grain.setColorAt(i,new T.Color(palette[i%3]).multiplyScalar(.8+r()*.3));
  }
  g.add(grain);
  return {surface:parts.at(-1).surface,update(next){
    tank=next;
    const h=sizes[tank.type].height;
    for(const {surface,p,colors,raised} of parts){
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),y=raised[i]?base(x,z):STAND;
        p.setY(i,y);
        const tone=raised[i] ? .83+.27*Math.sqrt((y-STAND)/h)+.035*Math.sin(x*17+z*13) : .44;
        colors.setXYZ(i,tone,tone,tone*.98);
      }
      p.needsUpdate=colors.needsUpdate=true;
      surface.geometry.computeVertexNormals();surface.geometry.computeBoundingSphere();
    }
    const data=grain.instanceMatrix.array;
    for(let i=0;i<count;i++)data[i*16+13]=base(data[i*16+12],data[i*16+14])+heights[i];
    grain.instanceMatrix.needsUpdate=true;grain.boundingSphere=null;
  }};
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
  foliageMesh(g,time,{positions,colors,motion,indices});
}
function foliageMesh(g,time,{positions,colors,motion,indices}){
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
// A single small, deterministic spray at the carp's lips. No writes to the
// sculpted substrate, and no per-frame particle allocations.
// Keep each disturbance at the contact point, independent of the fish's
// retreat. Two draw calls while visible, owned by the resident's scope.
function surfaceTrace(g,splash){
  const trace=group(g),count=splash?18:7;
  const ring=mesh(trace,new T.RingGeometry(.94,1,48),
    flat(0xe5ffff,{transparent:true,side:T.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,8,6),
    new T.MeshPhongMaterial({color:0xc9faff,specular:0xffffff,shininess:48,transparent:true,depthWrite:false}),count);
  const bead=new T.Object3D();
  drops.frustumCulled=false;
  trace.add(drops);
  trace.visible=false;
  return (event,pool)=>{
    const u=event?.age/(splash?.57:1.16);
    trace.visible=u<1;
    if(!trace.visible)return;
    trace.position.set(event.x,STAND+pool.water+.002,event.z);
    const margin=pool.circle?pool.halfW-Math.hypot(event.x,event.z):
      Math.min(pool.halfW-Math.abs(event.x),pool.halfD-Math.abs(event.z));
    const radius=Math.min(splash?.165:.078,margin+.55*pool.L+.009);
    ring.scale.setScalar(radius*(.13+.87*Math.sqrt(u)));
    ring.material.opacity=.58*(1-u)**2;
    drops.material.opacity=.77*(1-u);
    for(let i=0;i<count;i++){
      const a=i*2.4,t=(u-.023*(i%6))*(splash?1.42:1.18);
      const r=radius*(.07+(.37+.081*(i%6))*t);
      // Full tanks have a solid rim. Show entrained bubbles below it,
      // only throwing droplets into actual air space above the water.
      const air=pool.height-pool.water-.035;
      const airborne=splash&&air>.012&&i%3!==0;
      const y=airborne?Math.min(4*air,.17+.062*(i%5))*t*(1-t):
        splash?-(.12+.05*(i%5))*t*(1-t)-.013:-.048*(1-t);
      const size=t>0&&t<1?(.0026+.0009*(i%4))*Math.sin(Math.PI*t)**.4:0;
      bead.position.set(r*Math.cos(a),y,r*Math.sin(a));
      bead.scale.set(size,size*(splash?1.64:1),size);
      bead.updateMatrix();
      drops.setMatrixAt(i,bead.matrix);
    }
    drops.instanceMatrix.needsUpdate=true;
  };
}
function foragingSand(g){
  const geo=new T.BufferGeometry(),r=seed(433),p=[];
  for(let i=0;i<68;i++)p.push(r(),r(),r());
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const material=new T.ShaderMaterial({
    uniforms:{phase:{value:0},strength:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float phase, strength;
      varying float opacity;
      void main(){
        float age=fract(position.x+phase*(1.1+.4*position.z));
        float a=6.283*position.y;
        float radial=(.01+age*.068)*(.43+position.z);
        vec3 grain=vec3(cos(a)*radial,4.*age*(1.-age)*(.008+.035*position.z),sin(a)*radial);
        vec4 mv=modelViewMatrix*vec4(grain,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((7.+position.z*14.)/max(.1,-mv.z),1.,6.);
        opacity=strength*age*(1.-age)*1.9;
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.84,.735,.52,opacity*(1.-smoothstep(.13,.5,distance(gl_PointCoord,vec2(.5)))));
      }`});
  const points=new T.Points(geo,material);
  points.frustumCulled=false;
  g.add(points);
  return points;
}
function bubbles(g,w,d,r,time){
  const geo=new T.BufferGeometry(),p=[];
  for(let i=0;i<(w<1?14:w>=10?180:45);i++)p.push(w*(i%2?.28:-.28)+(r()-.5)*Math.min(w*.08,w>=10?.38:.06),r(),d*(.04+r()*.12));
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const mat=new T.ShaderMaterial({uniforms:{time},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      void main(){
        float h=fract(position.y+time*(.14+.3*position.z)/max(1.,length(modelMatrix[1].xyz)));
        vec4 p=modelViewMatrix*vec4(position.x+.019*sin(h*9.+position.y*56.),h*.98,position.z,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((5.+position.y*9.)/-p.z,1.,14.);
      }`,
    fragmentShader:`
      void main(){
        float d=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(.81,.99,1.,(.12+.58*smoothstep(.26,.42,d))*(1.-smoothstep(.42,.5,d)));
      }`});
  const points=new T.Points(geo,mat);g.add(points);return points;
}

function buildDisplay(scene,layout,time,detail){
  const index=layout.id-1,g=group(scene),lid=group(g);
  const {width:w,depth:d,height:h,circle:round}=sizes[layout.type],top=STAND+h;
  const display={root:g,lid,scope:createResourceScope(g),items:new Map()};
  const r=seed(2263+index);
  const shadow=paint(256,128,(c,W,H)=>{
    c.filter='blur(9px)';c.fillStyle='#13221fb0';
    if(round){c.beginPath();c.ellipse(W/2,H/2,90,43,0,0,tau);c.fill();}
    else c.fillRect(27,26,202,76);
  });
  plane(g,w*1.3,d*1.62,flat(0xffffff,{map:shadow,transparent:true,depthWrite:false}),0,.003,0).rotation.x=-Math.PI/2;
  const giant=h>=7;
  const trim=matte(0x263c3d,{metalness:.42,roughness:.32});
  const cabinet=giant?trim:matte(0xffffff,{map:paint(1024,192,(c,W,H)=>{
    gradient(c,W,H,['#836044','#d7ad82','#c29669','#946b46']);timber(c,W,H,round?13:18);
  })});
  const glow=flat(0xd2ffff),cap=matte(0x203435),warm=flat(0xffdda1);
  function slab(y,h,inset,mat){
    const parent=y>STAND?lid:g;
    if(round){
      const radius=w/2-inset;
      return mesh(parent,new T.CylinderGeometry(radius,radius,h,80),mat,0,y,0);
    }
    return box(parent,w-2*inset,h,d-2*inset,mat,0,y,0);
  }
  slab(.045,.09,.058,cap);slab(.098,.016,.05,warm);
  slab(.367,.52,.014,cabinet);slab(.65,.05,0,trim);
  if(giant){
    slab(.565,.022,.005,warm);
    if(!round)for(const s of [-1,1])for(let i=-7;i<=7;i++){
      box(g,.018,.44,.018,cap,i,.34,s*(d/2-.01));
    }
  }
  slab(.678,.007,.01,glow);
  const label=paint(512,132,(c,W,H)=>{
    c.fillStyle='#183436';c.fillRect(0,0,W,H);c.fillStyle='#fbe2b4';c.font='48px Georgia';c.fillText(String(index+1).padStart(2,'0'),34,83);
    c.fillRect(121,36,1,60);c.font='500 33px Arial';c.fillText({wide:'PANORAMA',cube:'CUBE',round:'CYLINDER',nano:'NANO',pearl:'PEARL',vista:'VISTA',tower:'TOWER',ocean:'OCEAN',abyss:'ABYSS'}[layout.type],158,78);
  });
  const tag=giant?1.05:Math.min(.45,w*.53);
  box(g,tag,tag*.258,.016,flat(0xffffff,{map:label}),0,.424,d/2+.006);
  display.terrain=stones(g,w,d,round,layout,r,detail);
  const foam=bubbles(lid,w,d,r,time),water=group(g);
  water.position.y=STAND;
  const back=waterMaterial(time,0),glass=waterMaterial(time,1),surface=waterMaterial(time,2);
  const y=STAND+h/2;
  back.side=T.BackSide;glass.side=T.FrontSide;
  let sheet;
  if(round){
    mesh(water,new T.CylinderGeometry(w/2-.008,w/2-.008,h,96,1,true),back,0,h/2,0);
    mesh(g,new T.CylinderGeometry(w/2,w/2,h,96,1,true),glass,0,y,0).renderOrder=2;
    sheet=mesh(lid,new T.CircleGeometry(w/2,80),surface);
  }else{
    plane(water,w,h,back,0,h/2,-d/2).rotation.y=Math.PI;
    plane(water,w,h,back,0,h/2,d/2);
    plane(g,w,h,glass,0,y,-d/2).rotation.y=Math.PI;
    plane(g,w,h,glass,0,y,d/2).renderOrder=2;
    for(const sign of [-1,1]){
      plane(water,d,h,back,sign*w/2,h/2,0).rotation.y=sign*Math.PI/2;
      plane(g,d,h,glass,sign*w/2,y,0).rotation.y=sign*Math.PI/2;
      const edge=giant?.046:.013;
      for(const end of [-1,1])box(g,edge,h,edge,glow,sign*(w-edge)/2,y,end*(d-edge)/2);
    }
    sheet=plane(lid,w,d,surface,0,top,0);
  }
  sheet.rotation.x=-Math.PI/2;
  slab(top+.012,.019,0,trim);
  if(giant){
    slab(top-.012,.024,0,flat(0x345155));
    if(round){
      for(const radius of [1.7,3.2,4.8])mesh(lid,new T.TorusGeometry(radius,.043,6,96),glow,0,top-.04,0).rotation.x=Math.PI/2;
    }else{
      for(const z of [-3.52,-1.2,1.2,3.52])box(lid,w-.34,.04,.09,glow,0,top-.04,z);
      for(const x of [-7.8,7.8])box(lid,.09,.04,d-.38,glow,x,top-.04,0);
    }
  }else slab(top-.005,.008,.006,glow);
  slab(top+.037,.032,.025,cap);
  const lightSpill=paint(256,128,(c,W,H)=>wash(c,W*.5,H*.5,W*.5,H*.5,'#74f3fd88'));
  const spill=plane(g,w*1.36,Math.min(1.8,d*1.6),flat(0xffffff,{map:lightSpill,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,.004,d*.47);
  spill.rotation.x=-Math.PI/2;
  // Move the water volume independently of the glass, substrate and lid.
  display.setWater=(percent,lowestBed)=>{
    const fill=h*percent>lowestBed?percent/100:0;
    water.visible=sheet.visible=fill>0;
    glass.uniforms.fill.value=water.scale.y=spill.material.opacity=fill;
    sheet.position.y=STAND+h*fill;
    foam.position.y=STAND;
    foam.scale.y=h*fill;
    foam.visible=h*fill>.02;
  };
  return display;
}



// Bake the static, untextured parts once. A fern's leaflets then use a single draw.
function bakeParts(g){
  g.updateMatrixWorld(true);
  const positions=[],normals=[],colors=[],materials=new Set();
  g.traverse(m=>{
    if(!m.isMesh)return;
    const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry;
    geo.applyMatrix4(m.matrixWorld);
    positions.push(...geo.attributes.position.array);
    normals.push(...geo.attributes.normal.array);
    const {r,g:green,b}=m.material.color;
    for(let i=0;i<geo.attributes.position.count;i++)colors.push(r,green,b);
    if(geo!==m.geometry)geo.dispose();
    m.geometry.dispose();materials.add(m.material);
  });
  materials.forEach(m=>m.dispose());g.clear();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh(g,geo,matte(0xffffff,{vertexColors:true}));
}
// Each stone has a flat landing on both ends and its own eroded outer profile.
function stoneModel(type){
  const [sides,depth,profile,dark,light,seedValue]={
    slate:[10,.70,[.74,.98,1,.90,.69],0x273549,0x788da0,67],
    sandstone:[15,.78,[.70,.89,1,.93,.62],0x863b25,0xf3b67c,45],
    quartz:[9,.84,[.53,.91,1,.77,.54],0x908780,0xfff5df,21],
    basaltRock:[8,.87,[.69,.96,1,.91,.58],0x171e29,0x515864,81],
    jade:[22,.81,[.55,.85,1,.84,.49],0x163b38,0x91cbb0,39]
  }[type];
  const random=seed(seedValue),height=decorHeight[type],positions=[],colors=[],indices=[];
  const lo=new T.Color(dark),hi=new T.Color(light),color=new T.Color();
  const radii=Array.from({length:sides},()=>.84+random()*.16);
  const ringCount=type==='sandstone'||type==='slate'?12:8;
  for(let j=0;j<=ringCount;j++){
    const v=j/ringCount,band=Math.min(3,Math.floor(v*4)),t=v*4-band;
    const size=profile[band]*(1-t)+profile[band+1]*t;
    for(let i=0;i<sides;i++){
      const a=tau*i/sides+.06*Math.sin(3*i+v);
      const r=.25*radii[i]*size*(.89+.06*random()+.05*Math.sin(a*3+v*5));
      const y=v+.06*Math.sin(a*3+v*4)*Math.sin(Math.PI*v);
      positions.push(r*Math.cos(a),height*y,r*depth*Math.sin(a));
      const streak=type==='quartz'?Math.sin(a*3+v*8):Math.cos(j*2.65+.35*Math.sin(a*2));
      color.copy(lo).lerp(hi,.25+.34*v+.16*random()+.19*streak);
      colors.push(color.r,color.g,color.b);
      if(j){
        const p=j*sides+i,q=j*sides+(i+1)%sides;
        indices.push(p-sides,p,q,q,q-sides,p-sides);
      }
    }
  }
  const last=ringCount*sides;
  for(let i=1;i<sides-1;i++)indices.push(0,i,i+1,last,last+i+1,last+i);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const material=matte(0xffffff,{vertexColors:true,flatShading:type!=='jade',roughness:type==='jade' ? .35 : .83});
  const mineral={slate:[330,.18],sandstone:[175,.27],quartz:[54,.46],basaltRock:[68,.09],jade:[38,.19]}[type];
  material.onBeforeCompile=shader=>{
    shader.uniforms.mineral={value:new T.Vector2(...mineral)};
    shader.vertexShader='varying vec3 localStone;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlocalStone=position;');
    shader.fragmentShader='varying vec3 localStone; uniform vec2 mineral;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=localStone;
      float vein=(p.y+.009*sin(p.x*20.+p.z*18.)+.003*cos(p.z*52.-p.x*51.))*mineral.x;
      float stripe=sin(vein+sin(vein*.52)+.3*sin(p.x*94.));
      vec3 fleck=fract(floor(p*490.)*vec3(.1137,.1093,.13787));
      fleck+=dot(fleck,fleck.yzx+19.19);
      float grain=fract((fleck.x+fleck.y)*fleck.z)-.5;
      diffuseColor.rgb*=.95+mineral.y*(.16*stripe+.76*smoothstep(.72,.99,stripe))+.39*grain;
    `);
  };
  return {geo,material};
}
// One draw per stone type per tank. The tank owns and releases the batches.
function syncStones(node,tank){
  const batches=node.stones??=new Map();
  if(!batches.size&&!tank.items.some(isStone))return;
  for(const batch of batches.values())batch.count=0;
  const tops=new Map(),pose=new T.Object3D(),s=sizes[tank.type];
  for(const o of tank.items){
    if(!isStone(o))continue;
    let batch=batches.get(o.type);
    if(!batch){
      const {geo,material}=stoneModel(o.type);
      batch=new T.InstancedMesh(geo,material,limits.items);
      batch.count=0;node.root.add(batch);batches.set(o.type,batch);
    }
    const key=o.x+','+o.z;
    const y=tops.get(key)??(STAND+sandHeight(tank,o.x/s.width,o.z/s.depth));
    pose.position.set(o.x,y,o.z);pose.rotation.y=o.yaw;pose.scale.setScalar(modelScale(o));pose.updateMatrix();
    batch.setMatrixAt(batch.count++,pose.matrix);
    tops.set(key,y+stoneHeight(o));
  }
  for(const batch of batches.values()){
    batch.visible=batch.count>0;batch.instanceMatrix.needsUpdate=true;batch.boundingSphere=null;
  }
}
export function buildAquariumModel(g,type,time,detail,tiered=false,seat=null){
  if(Object.hasOwn(riverbed,type)){
    const {width,depth}=riverbed[type];
    mesh(g,riverbedGeometry(type,seed(267),detail,width,depth,decorHeight[type]),matte(0xffffff,{vertexColors:true}));
    return;
  }
  if(Object.hasOwn(reefLife,type))return foliageMesh(g,time,reefGeometry(type,seed(231),detail));
  if(Object.hasOwn(aquaticPlants,type))return foliageMesh(g,time,plantGeometry(type,seed(127),detail));
  const r=seed(51),wood=matte(0xbc8356),ink=matte(0x254142);
  const cylinder=(a,b,h,y,m)=>mesh(g,new T.CylinderGeometry(a,b,h,36),m,0,y,0);
  const brass=matte(0xd9aa5e,{metalness:.36}),stone=matte(0x627b79,{flatShading:true});
  function twig(points,radius,mat){
    const curve=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)));
    return mesh(g,new T.TubeGeometry(curve,14,radius,7,false),mat);
  }
  if(isStone({type})){
    const {geo,material}=stoneModel(type);mesh(g,geo,material);return;
  }else if(type==='partition'){
    box(g,1,.09,.12,ink,0,.045,0);
    for(const side of [-1,1]){
      box(g,1,.045,.008,wood,0,2.975,side*.055);
      box(g,1,.026,.008,brass,0,.106,side*.055);
    }
    bakeParts(g);
    box(g,1,2.91,.102,flat(0xfaf9f4),0,1.545,0).name='partition-face';
  }else if(Object.hasOwn(paintings,type)){
    const {width:w,height:h}=paintings[type];
    // Stepped walnut frame, narrow brass inlay and a recessed linen mat.
    box(g,w,h,.055,matte(0x503529),0,0,-.033);
    box(g,w-.032,h-.032,.014,brass,0,0,-.003);
    box(g,w-.049,h-.049,.009,ink,0,0,.006);
    box(g,w-.064,h-.064,.006,matte(0xf6eed8),0,0,.012);
    bakeParts(g);
    const map=new T.TextureLoader().load(assetUrl('./aquarium-images/paintings/'+type+'.webp'));
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    plane(g,w-.13,h-.13,flat(0xffffff,{map}),0,0,.016);
  }else if(buildCollectible(g,type,sizes[type],hangings[type])){
    bakeParts(g);
    if(type==='mapleGarden')g.children[0].material.side=T.DoubleSide;
  }else if(type==='print'){
    box(g,.78,.86,.05,wood,0,0,-.025);
    plane(g,.71,.79,flat(0xffffff,{map:panelMap(1)}),0,0,.004);
  }else if(type==='clock'){
    mesh(g,new T.CylinderGeometry(.305,.305,.048,48),brass).rotation.x=Math.PI/2;
    const face=paint(256,256,c=>{
      c.fillStyle='#f8f2d4';c.fillRect(0,0,256,256);c.translate(128,128);
      c.fillStyle='#124047';for(let i=0;i<12;i++){c.rotate(tau/12);c.fillRect(-3,-118,6,17);}
      c.rotate(-1);c.fillRect(-6,-76,12,82);c.rotate(2.08);c.fillRect(-4,-97,8,103);
    });
    mesh(g,new T.CircleGeometry(.275,48),flat(0xffffff,{map:face}),0,0,.026);
  }else if(type==='sconce'){
    box(g,.11,.68,.055,brass,0,0,-.022);
    mesh(g,new T.SphereGeometry(.213,30,16),flat(0xffe8ac)).scale.z=.26;
    mesh(g,new T.TorusGeometry(.197,.012,8,40),brass,0,0,.027);
  }else if(type==='shelf'){
    box(g,.84,.055,.12,wood,0,-.28,0);
    for(const side of [-1,1]){
      const v=group(g,side*.17);v.position.y=-.17;
      mesh(v,new T.CylinderGeometry(.132,.097,.16,16),side>0?brass:ink).scale.z=.46;
      const leaf=group(v);leaf.position.y=.075;leaf.scale.set(1.09,.6,.32);
      plants(leaf,side>0?'ruby':'ribbon',r,time,detail);
    }
  }else if(type==='wave'){
    for(let k=-1;k<=1;k++)twig(Array.from({length:10},(_,i)=>[i*.096-.432,Math.sin(i*.83+k*.25)*.089+k*.105,0]),.019,k===0?brass:matte(0x419d9a));
  }else if(type==='arch'){
    for(let i=0;i<=10;i++){
      const a=Math.PI*i/10;
      const block=box(g,.145,.105,.218,i%2?stone:matte(0x859791),Math.cos(a)*.275,.035+.31*Math.sin(a),0);
      block.rotation.z=a;
    }
  }else if(type==='branch'){
    const red=matte(0xf36851);
    for(let i=-2;i<=2;i++){
      const x=i*.092,h=.44-.086*Math.abs(i);
      twig([[0,0,0],[x*.8,h*.45,i*.02],[x,h,i*.03]],.018,red);
      twig([[x*.8,h*.5,i*.02],[x*.7,h*.67,i*.02+.042],[x*.8-.017,h*.98,.09]],.009,red);
    }
  }else if(type==='shell'){
    const pink=matte(0xffd8bc);
    for(let i=-6;i<=6;i++){
      const f=group(g,0,.064,i*.18);f.position.y=.023;f.rotation.x=.59;
      mesh(f,new T.SphereGeometry(1,12,8),pink,0,0,-.1).scale.set(.023,.031,.108);
    }
  }else if(type==='jar'){
    const clay=matte(0xb4613a);
    cylinder(.15,.093,.19,.098,clay);cylinder(.073,.15,.113,.249,clay);
    cylinder(.085,.07,.06,.332,brass);cylinder(.067,.067,.005,.364,ink);
  }else if(type==='spire'||type==='crystal'){
    const gem=matte(0x67c9cc,{roughness:.17,flatShading:true});
    for(let i=-1;i<=1;i++){
      const h=(i===0?.49:.31)*(type==='spire'?1.22:.8);
      mesh(g,new T.CylinderGeometry(type==='spire'?.004:.046,.065,h,6),type==='spire'?stone:gem,i*.082,h/2,0).rotation.z=-i*.185;
      if(type==='crystal')mesh(g,new T.ConeGeometry(.046,.081,6),gem,i*.107,h+.036,0);
    }
  }else if(type==='lotus'){
    cylinder(.013,.014,.33,.16,matte(0x517a33));
    for(let i=0;i<10;i++){
      const f=group(g,0,0,i*tau/10);
      mesh(f,new T.SphereGeometry(1,10,8),matte(i%2?0xff9e99:0xffdddd),0,.375,.056).scale.set(.037,.084,.033);
      mesh(f,new T.SphereGeometry(1,10,8),matte(0x4c913b),0,.13,.085).scale.set(.055,.014,.097);
    }
  }else if(type==='fern'){
    const green=matte(0x67ab37);
    for(let i=0;i<7;i++){
      const f=group(g,0,0,i*2.4);
      twig([[0,0,0],[0,.2,.04],[0,.31,.143]],.006,green);
      for(let j=1;j<9;j++)for(const sign of [-1,1]){
        const leaf=mesh(f,new T.SphereGeometry(1,8,4),green,sign*.035,.075+j*.029,.016+j*j*.0018);
        leaf.scale.set(.055,.009,.018);leaf.rotation.z=sign*.46;
      }
    }
  }else if(type==='bridge'){
    for(let i=-5;i<=5;i++)box(g,.059,.037,.31,wood,i*.064,.112-i*i*.0036,0);
    for(const z of [-.141,.141]){
      for(const x of [-.31,0,.31])box(g,.025,.19,.025,ink,x,x===0?.19:.095,z);
      twig([[-.313,.185,z],[0,.275,z],[.313,.185,z]],.015,wood);
    }
  }else if(type==='rock'||type==='moss')rock(g,type==='moss',r);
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
    cylinder(.15,.218,.44,1.234,matte(0xc9be9f)).name='lamp-shade';
    cylinder(.154,.154,.017,1.46,wood);cylinder(.22,.22,.017,1.014,wood);
  }else plants(g,type,r,time,detail);
  if(['fern','lotus','bridge','spire','crystal','branch','arch','shell','jar'].includes(type))bakeParts(g);
  // These meshes are baked in local coordinates or rotated only around Y.
  // Trim buried geometry once per template, before a 9 m stone can extend
  // through the plinth. Leave legacy models and their contact points alone.
  if(tiered&&['rock','moss','wood','arch','branch','spire','lotus','fern','crystal','shell','jar'].includes(type)){
    for(const m of g.children){
      const geo=m.geometry;
      if(type==='shell'||type==='jar'){
        geo.computeBoundingBox();
        geo.translate(0,-geo.boundingBox.min.y,0);
        if(type==='shell')geo.scale(.91,1,.91);
      }else{
        const p=geo.attributes.position,bed=-m.position.y/m.scale.y;
        for(let i=0;i<p.count;i++)if(p.getY(i)<bed)p.setY(i,bed);
      }
    }
  }
  if(wallItem({type})){
    // Keep the space between openwork strips clickable from the walkway.
    const target=hangings[type];
    plane(g,target.width,target.height,flat(0xffffff,{visible:false}),0,0,.002);
  }
}
function addContactShadow(g,type){
  const {width,depth}=sizes[type];
  const shade=paint(96,96,(c,w,h)=>wash(c,w/2,h/2,w/2,h/2,'#102922b0'));
  const shadow=plane(g,width*1.32,depth*1.36,flat(0xffffff,{map:shade,transparent:true,depthWrite:false}),0,.006,0);
  shadow.name='contact-shadow';shadow.rotation.x=-Math.PI/2;
}

// A small linear HDR panorama. Two ceiling fixtures, diffuse light from
// the glass sides and a dark substrate. Filter once per gallery, never per tank.
function galleryEnvironment(renderer){
  const w=256,h=128,data=new Uint16Array(w*h*4);
  const half=T.DataUtils.toHalfFloat;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const phi=Math.PI*((j+.5)/h-.5),theta=tau*((i+.5)/w-.5);
    const x=Math.cos(phi)*Math.cos(theta),y=Math.sin(phi),z=Math.cos(phi)*Math.sin(theta);
    const sky=Math.max(y,0),bounce=.27*Math.exp(-((y+.15)**2)*6);
    const bar=sky*14*Math.exp(-(((Math.abs(z)-.51)/.076)**2)-x*x*2.4);
    const windowGlow=2.4*Math.exp(-(((y-.26)/.15)**2)-((x+.37)**2)*8);
    const k=4*(j*w+i);
    data[k]=half(.036+.34*sky+.22*bounce+bar+.44*windowGlow);
    data[k+1]=half(.047+.43*sky+bounce+bar+.88*windowGlow);
    data[k+2]=half(.051+.48*sky+.94*bounce+.88*bar+windowGlow);
    data[k+3]=half(1);
  }
  const source=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  source.mapping=T.EquirectangularReflectionMapping;
  source.minFilter=source.magFilter=T.LinearFilter;
  source.needsUpdate=true;
  const generator=new T.PMREMGenerator(renderer);
  try{return generator.fromEquirectangular(source);}
  finally{generator.dispose();source.dispose();}
}

export function createGallery(canvas,settings,fishModels){
  const renderer=new T.WebGLRenderer({canvas,antialias:settings.quality!=='low',alpha:false});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.025,22);
  const plan=new T.OrthographicCamera(-1,1,1,-1,.01,30),time={value:0};
  const targets=[],scope=createResourceScope(scene,{targets}),objects=new Map(),templates=new Map(),library=group(scene);
  const litShade=flat(0xffedb2);
  library.visible=false;
  const detail=settings.quality==='low'?.45:settings.quality==='medium'?.7:1;
  let room,width=0,height=0;
  function dispose(){
    for(const node of objects.values())removeResident(node);
    fishModels?.dispose();
    scene.environment=null;
    litShade.dispose();
    scope.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  try{
    renderer.setPixelRatio(Math.min(devicePixelRatio,settings.quality==='high'?1.65:1));
    if(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')){
      const env=galleryEnvironment(renderer);
      targets.push(env);
      scene.environment=env.texture;
    }
  }catch(error){dispose();throw error;}
  // Reuse a small, bounded set of meshes. Moving and rotating only update transforms.
  function instance(parent,type,tiered,seat){
    const key=(tiered?type+'-tiered':type)+(seat?'-'+seat:'');
    if(!templates.has(key)){
      const g=group(library);
      buildAquariumModel(g,type,time,detail,tiered,seat);
      if(!wallItem({type}))addContactShadow(g,type);
      g.userData.height=new T.Box3().setFromObject(g).max.y;
      if(type==='rock'||type==='wood'){
        // Measure the actual highest vertex once per template, in local space.
        const v=new T.Vector3(),tip=new T.Vector3(0,-Infinity,0);
        g.traverse(m=>{
          if(!m.isMesh||m.name==='contact-shadow')return;
          const p=m.geometry.attributes.position;
          for(let i=0;i<p.count;i++){
            v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
            if(v.y>tip.y)tip.copy(v);
          }
        });
        g.userData.crest=tip.toArray();
      }
      templates.set(key,g);
    }
    const root=templates.get(key).clone();parent.add(root);
    return root;
  }
  function place(root,o,y){
    root.position.set(o.x,y,o.z);root.rotation.y=o.yaw;root.scale.setScalar(modelScale(o));
  }
  // All panels with the same finish share one wall texture. The default
  // follows the live hall material, including its lighting tint.
  const finishes=new Map();
  function partitionSurface(node,o){
    node.root.scale.y=room.area.height/3;
    if(!node.face){
      node.face=node.root.getObjectByName('partition-face');
      node.face.geometry=node.face.geometry.clone();
    }
    let material=room.wall;
    if(o.finish&&o.finish!==room.finish){
      if(!finishes.has(o.finish)){
        const map=wallMap(o.finish);
        finishes.set(o.finish,flat(0xffffff,{map}));
      }
      material=finishes.get(o.finish);
      material.color.copy(room.wall.color);
    }
    node.face.material=material;
    // Project along the wall so adjacent one-metre sections form a single
    // continuous pattern on both faces. The cap shows the finish in plan view.
    const c=Math.cos(o.yaw),s=Math.sin(o.yaw);
    const direction=(Math.abs(c)<1e-8?s:c)<0?-1:1;
    const offset=o.x*c-o.z*s;
    if(node.offset===offset&&node.direction===direction)return;
    node.offset=offset;node.direction=direction;
    const {position,normal,uv}=node.face.geometry.attributes;
    for(let i=0;i<uv.count;i++){
      const u=.5+direction*(offset+position.getX(i))/10;
      const v=normal.getY(i)===0?(position.getY(i)+1.545)/3:.5+position.getZ(i);
      uv.setXY(i,u,v);
    }
    uv.needsUpdate=true;
  }
  const animals=[];
  function removeResident(node){
    if(!node.fish)return;
    node.fish.release();
    node.fish.scope.dispose();
    node.fish=null;
  }
  function syncResident(node,tank){
    const ref=tank.resident;
    if(node.fish&&node.fish.id!==ref?.id)removeResident(node);
    if(!ref||!fishModels.has(ref.name))return;
    if(!node.fish){
      const g=group(node.root),spec=residents[ref.name],model=fishModels.create(spec,renderer,time);
      const shade=paint(128,64,(c,w,h)=>{
        wash(c,w/2,h/2,w/2,h/2,'#132a25bf');
        if(['bullhead','whitecat','eel','walking','sucker','channel'].includes(spec.motion)){
          wash(c,w*.43,h*.5,w*.34,h*.35,'#251d11ea');
        }
        if(spec.bottom){
          wash(c,w*.33,h*.5,w*.32,h*.36,'#19170ff5');
          wash(c,w*.145,h*.5,w*.09,h*.16,'#120e08fa');
        }
      });
      const shadow=mesh(g,new T.PlaneGeometry(spec.length*1.28,spec.length*.55,12,6),
        flat(0xffffff,{map:shade,transparent:true,depthWrite:false}));
      shadow.rotation.order='YXZ';shadow.rotation.x=-Math.PI/2;
      g.add(model.root);
      const silt=spec.motion==='carp'?foragingSand(g):null;
      const trace=['florida','peacock'].includes(spec.motion)?surfaceTrace(g,spec.motion==='peacock'):null;
      node.fish={...model,shadow,g,silt,trace,id:ref.id,scope:createResourceScope(g)};
    }
    const fish=node.fish,key=JSON.stringify([tank.fill,tank.sculpt,tank.levels,tank.items]);
    if(fish.key===key)return;
    fish.key=key;
    const crests=new Map();
    for(const [id,{root}] of node.items)if(root.userData.crest){
      root.updateMatrix();
      const tip=new T.Vector3().fromArray(root.userData.crest).applyMatrix4(root.matrix);
      tip.y-=STAND;crests.set(id,tip);
    }
    const pool=habitat(tank,crests);
    fish.g.visible=!pool.error;
    fish.swim=pool.error?null:swimmer(pool,tank.id*1337);
    fish.pool=pool;fish.last=null;fish.focus=null;fish.lead=0;fish.shadowPose=null;
  }
  function animateFish(f,seconds){
    const dt=f.last==null?0:Math.max(0,Math.min(.12,seconds-f.last));
    const q=f.swim.step(dt);
    f.last=seconds;
    f.root.position.set(q.x,STAND+q.y,q.z);
    f.root.rotation.set(q.bank,q.yaw,-q.pitch,'YZX');
    f.animate(q);
    f.trace?.(q.ripple,f.pool);
    if(f.silt){
      f.silt.visible=q.feed>.9;
      if(f.silt.visible){
        const reach=f.pool.L*(.512*Math.cos(q.pitch)+.03*Math.sin(q.pitch));
        const x=q.x-reach*Math.cos(q.yaw),z=q.z+reach*Math.sin(q.yaw);
        f.silt.position.set(x,STAND+f.pool.sand(x,z),z);
        f.silt.material.uniforms.phase.value=seconds;
        f.silt.material.uniforms.strength.value=(q.feed-.9)*10*(.47+3.4*q.jaw);
      }
    }
    // Keep a little space ahead of a cruising fish. Leave room for a burst
    // inside the frame before the camera catches up, without a hard stop.
    if(!f.focus)f.focus=f.root.position.clone();
    const L=f.pool.L;
    const framing=1-Math.exp(-dt/.41);
    const lead=(q.state==='reverse'?-1:1)*(.055+.064*q.settle);
    f.lead+=framing*(lead*Math.cos(q.yaw)-f.lead);
    for(const axis of ['x','y','z']){
      const p=f.root.position[axis];
      const vertical=axis==='y',target=axis==='x'?p-L*f.lead:p;
      const lag=(f.focus[axis]-target)*Math.exp(-dt/(vertical?.21:.36));
      const extent=L*(vertical?.082:.305);
      f.focus[axis]=p+T.MathUtils.clamp(target+lag-p,-extent,extent);
    }
    const ground=f.pool.sand(q.x,q.z);
    f.shadow.position.set(q.x,STAND+ground+.002,q.z);
    f.shadow.rotation.y=q.yaw;
    const gap=Math.max(0,q.y-ground-f.pool.belly);
    const nearBed=f.pool.bottom||['bullhead','whitecat','eel','walking','sucker','channel'].includes(f.pool.motion);
    f.shadow.material.opacity=nearBed?.86*Math.exp(-gap*19):Math.max(0,.64-1.9*(q.y-ground));
    f.shadow.visible=f.shadow.material.opacity>0;
    if(!f.shadow.visible)return;
    const last=f.shadowPose;
    if(last&&(!f.pool.uneven||last.x===q.x&&last.z===q.z&&last.yaw===q.yaw))return;
    // Bend the contact shadow over sculpted sand instead of projecting it
    // onto a horizontal plane that can cut through or float above a slope.
    const p=f.shadow.geometry.attributes.position,c=Math.cos(q.yaw),s=Math.sin(q.yaw);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=-p.getY(i);
      p.setZ(i,f.pool.uneven?f.pool.sand(q.x+x*c+z*s,q.z-x*s+z*c)-ground:0);
    }
    p.needsUpdate=true;
    f.shadowPose=Object.assign(last??{},{x:q.x,z:q.z,yaw:q.yaw});
  }
  function sync(map,list,parent,inside){
    const byId=new Map(list.map(o=>[o.id,o]));
    const seats=new Map();
    if(inside)for(const o of list)if(isAnemone(o)&&isCoral(byId.get(o.support)))seats.set(o.support,o.nest?'nest':'crown');
    for(const [id,node] of map){
      const o=byId.get(id);
      if(o&&node.type===o.type&&node.tiered===!!o.tier&&node.bed===o.bed&&node.seat===seats.get(id))continue;
      // Detach borrowed decorations before releasing the tank's unique resources.
      removeResident(node);
      node.items?.forEach(child=>child.root.removeFromParent());
      node.face?.geometry.dispose();
      node.root.removeFromParent();node.scope?.dispose();map.delete(id);
    }
    for(const o of list){
      if(isStone(o))continue;
      let node=map.get(o.id);
      if(!node){
        const seat=seats.get(o.id);
        node=isTank(o)?buildDisplay(scene,o,time,detail):{root:instance(parent,o.type,!!o.tier,seat),seat};
        node.tiered=!!o.tier;
        node.type=o.type;node.bed=o.bed;map.set(o.id,node);
      }
      let y=o.y??0;
      if(inside){
        const size=sizes[inside.type];
        y=STAND+sandHeight(inside,o.x/size.width,o.z/size.depth);
        if(o.support)y+=supportLift(o,list);
        const shadow=node.root.getObjectByName('contact-shadow');
        if(shadow)shadow.visible=!o.support;
        if(isAnemone(o))animals.push({root:node.root,o,inside,y});
        else if(!o.support&&!node.seat&&(inside.sculpt||inside.levels)){
          const base=footprintOf(o),c=Math.cos(o.yaw),s=Math.sin(o.yaw);
          const center=y;
          for(let i=0;i<8;i++){
            const a=tau*i/8,dx=.39*base.width*Math.cos(a),dz=.39*base.depth*Math.sin(a);
            const height=sandHeight(inside,(o.x+dx*c+dz*s)/size.width,(o.z-dx*s+dz*c)/size.depth);
            y=Math.min(y,STAND+height);
          }
          y=Math.max(y,center-node.root.userData.height*modelScale(o)*.28);
        }
      }
      place(node.root,o,y);
      if(o.type==='partition')partitionSurface(node,o);
      if(inside&&!o.tier&&!node.seat&&!o.support){
        const space=STAND+sizes[inside.type].height-.022-y;
        node.root.scale.y=Math.min(node.root.scale.y,space/node.root.userData.height);
      }
      if(node.items){
        const heights=o.sculpt??o.levels;
        if(node.lowest===undefined||node.heights!==heights){
          node.terrain.update(o);node.heights=heights;node.lowest=Math.min(...bedValues(o));
        }
        node.setWater(o.fill??100,node.lowest);
        syncStones(node,o);
        sync(node.items,o.items,node.root,o);
        syncResident(node,o);
      }
    }
  }
  function apply(layout){
    if(room?.mask!==layout.mask){
      room?.scope.dispose();room=buildHall(scene,layout.mask);
      camera.far=Math.max(22,Math.hypot(room.area.width,room.area.depth,room.area.height)+4);
      camera.updateProjectionMatrix();
    }
    animals.length=0;
    room.apply(layout);sync(objects,layout.objects,scene,false);
    for(const [id,material] of finishes){
      if(id!==layout.wall&&layout.objects.some(o=>o.finish===id))continue;
      material.map.dispose();material.dispose();finishes.delete(id);
    }
  }
  const ray=new T.Raycaster();
  const cursor=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xfff1b5,depthTest:false,transparent:true,depthWrite:false}));
  cursor.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(72*3),3));
  cursor.frustumCulled=false;cursor.renderOrder=20;cursor.visible=false;scene.add(cursor);
  function sandPoint(t,u,v){
    const node=objects.get(t.id);
    if(!node?.terrain)return null;
    ray.setFromCamera(new T.Vector2(u,v),plan);
    const hit=ray.intersectObject(node.terrain.surface,false).find(hit=>hit.face.normal.y>0);
    if(!hit)return null;
    const point=node.root.worldToLocal(hit.point);
    return {x:point.x,z:point.z};
  }
  function showBrush(t,brush){
    cursor.visible=!!brush;
    if(!brush)return;
    const {width:w,depth:d,circle}=sizes[t.type],p=cursor.geometry.attributes.position;
    cursor.position.set(t.x,0,t.z);cursor.rotation.y=t.yaw;
    cursor.material.color.set({raise:0xfff6d4,lower:0xff7963,smooth:0x80ffcb}[brush.tool]);
    for(let i=0;i<p.count;i++){
      const a=tau*i/p.count;
      let x=brush.x+brush.radius*Math.cos(a),z=brush.z+brush.radius*Math.sin(a);
      if(circle){
        const k=Math.max(1,Math.hypot(x,z)/(w/2-.015));x/=k;z/=k;
      }else{
        x=T.MathUtils.clamp(x,-w/2+.015,w/2-.015);z=T.MathUtils.clamp(z,-d/2+.015,d/2-.015);
      }
      p.setXYZ(i,x,STAND+sandHeight(t,x/w,z/d)+.004,z);
    }
    p.needsUpdate=true;
  }
  const lamp=new T.PointLight(0xffbe78,0,3.8,1.6);
  scene.add(lamp);
  const halo=plane(scene,2.7,2.7,flat(0xffae54,{map:paint(128,128,(c,w,h)=>wash(c,w/2,h/2,w/2,h/2,'#fff9')),
    transparent:true,opacity:.74,depthWrite:false,blending:T.AdditiveBlending}),0,.012,0);
  halo.rotation.x=-Math.PI/2;halo.visible=false;
  function illuminate(id){
    lamp.intensity=0;halo.visible=false;
    for(const [key,node] of objects)if(node.type==='lantern'){
      const shade=node.root.getObjectByName('lamp-shade'),on=key===id;
      shade.material=on?litShade:templates.get('lantern').getObjectByName('lamp-shade').material;
      if(on){
        lamp.position.copy(node.root.position);lamp.position.y+=1.23;
        halo.position.set(lamp.position.x,.012,lamp.position.z);halo.visible=true;
        lamp.intensity=4.8;
      }
    }
  }
  function pick(x,y){
    ray.setFromCamera(new T.Vector2(x,y),camera);
    // Match the visible cylinder/foliage instead of picking through empty box corners.
    // Only intersect the tank shell, never the thousands of underwater grains.
    const surfaces=[];
    for(const n of objects.values()){
      for(const part of n.root.children){
        // Baked furniture often has its pivot at floor level, even for tall objects.
        if(part.isMesh&&!part.isInstancedMesh&&part.name!=='contact-shadow'&&(!n.lid||part.position.y>.02))surfaces.push(part);
      }
      if(n.lid)surfaces.push(...n.lid.children.filter(m=>m.isMesh));
      else surfaces.push(...n.root.children.filter(m=>m.isGroup));
    }
    // An inside corner may hide another room wing or the exit.
    const barrier=ray.intersectObjects(room.walls,false)[0]?.distance??Infinity;
    const [hit]=ray.intersectObjects(surfaces,true);
    if(hit){
      if(hit.distance>barrier)return null;
      let g=hit.object;while(g.parent!==scene)g=g.parent;
      for(const [id,n] of objects)if(n.root===g)return id;
    }
    const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,-1),4.94),new T.Vector3());
    return point&&point.distanceTo(ray.ray.origin)<barrier&&Math.abs(point.x)<.79&&point.y>=0&&point.y<1.86?'exit':null;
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
  function render(p,mode,parent,scale,seconds,view,brush){
    time.value=seconds;
    const top=mode==='edit',first=!top&&mode!=='front';
    for(const {root,o,inside,y} of animals){
      const s=sizes[inside.type],p=root.position;
      p.set(o.x,y,o.z);
      if(top||inside.fill*s.height<=100*(y-STAND))continue;
      const shift=anemoneOffset(o,seconds);
      p.x+=shift.x;p.z+=shift.z;
      if(!o.support)p.y=STAND+sandHeight(inside,p.x/s.width,p.z/s.depth);
    }
    showBrush(parent,top&&parent&&brush);
    halo.visible=lamp.intensity>0&&first&&!p.inspect;
    room.scene.visible=first&&!p.inspect;room.ground.visible=!parent&&!p.inspect;
    scene.background=parent?deep:paper;
    for(const [id,node] of objects){
      node.root.visible=p.inspect?id===p.inspect:first||!parent||id===parent.id;
      if(node.lid)node.lid.visible=!top;
      if(node.root.visible&&node.fish?.swim)animateFish(node.fish,seconds);
    }
    if(first){
      if(camera.zoom!==(p.zoom??1)){camera.zoom=p.zoom??1;camera.updateProjectionMatrix();}
      if(p.inspect){
        const root=objects.get(p.inspect).root,mid=root.position.clone();
        const piece=showpieces[objects.get(p.inspect).type];
        mid.y=root.userData.height*root.scale.y/2;
        const dist=piece?Math.max(root.userData.height,piece.width/camera.aspect,piece.depth)*root.scale.y*1.5:Math.max(root.userData.height,1)*1.45;
        camera.position.setFromSphericalCoords(dist,Math.PI/2+p.pitch,p.yaw).add(mid);
        camera.lookAt(mid);
      }else{
        camera.position.set(p.x,p.eye??ROOM.eye,p.z);
        camera.rotation.set(p.pitch,p.yaw,0,'YXZ');
      }
      renderer.render(scene,camera);return;
    }
    const fish=mode==='front'&&view.follow&&objects.get(parent.id)?.fish;
    const target=fish?.swim&&fish.focus;
    if(target)scale=Math.min(canvas.clientWidth/(fish.pool.L*1.92),canvas.clientHeight/(fish.pool.L*1.31));
    const w=canvas.clientWidth/scale,h=canvas.clientHeight/scale;
    const above=Math.max(12,room.area.height+2);
    Object.assign(plan,{left:-w/2,right:w/2,top:h/2,bottom:-h/2,far:Math.max(40,above+5)});plan.updateProjectionMatrix();
    const {x=0,z=0,yaw=0}=parent??plot(room.mask);
    if(top){
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const tilt=parent&&view.tilt||0,front=view.z+above*Math.sin(tilt);
      const mid=tilt?STAND+sizes[parent.type].height*.3:0;
      plan.position.set(x+view.x*c+front*s,mid+above*Math.cos(tilt),z-view.x*s+front*c);
      plan.rotation.set(-Math.PI/2+tilt,yaw,0,'YXZ');
    }else{
      const mid=target?Math.min(target.y,STAND+fish.pool.water-fish.pool.L*.39):(STAND+sizes[parent.type].height+.06)/2;
      const distance=Math.max(4,sizes[parent.type].depth+2);
      const tx=x+(target?target.x*Math.cos(yaw)+target.z*Math.sin(yaw):0);
      const tz=z+(target?target.z*Math.cos(yaw)-target.x*Math.sin(yaw):0);
      // Ease to eye level at the surface, so the near rim never hides the gulp.
      let slope=.125;
      if(target){
        const {motion,L,water}=fish.pool;
        const pike=motion==='redfin'||motion==='chain';
        const flex=motion==='eel'||motion==='walking'||pike;
        const depth=sizes[parent.type].depth;
        const surfacing=motion==='walking'||motion==='bowfin';
        // Reserve the raised snout and the vertical follow-camera lag before
        // pitching down. The long eel stays submerged and needs less space.
        const clearance=STAND+water-mid-L*(surfacing?.61:pike?.24:flex?.2:.44);
        // A diagonal viewing angle reveals lateral undulation. Lower the
        // camera before an air gulp so the glass rim stays out of the way.
        const reach=flex||surfacing?Math.max(L*.64,depth*.5-target.z+L*.55):depth;
        slope=Math.min(flex?.59:.32,Math.max(0,clearance/reach));
      }
      plan.position.set(tx+Math.sin(yaw)*distance,mid+distance*slope,tz+Math.cos(yaw)*distance);plan.lookAt(tx,mid,tz);
    }
    renderer.render(scene,plan);
  }
  return {apply,pick,render,resize,sandPoint,illuminate,dispose};
}
