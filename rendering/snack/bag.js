import * as T from '../../vendor/three.module.js';
import {wrapperPrint} from './packaging.js';
import {opening,bagPoint} from '../../maps/snack-room.js';

const {segments:N,centerZ}=opening;
const {sin,cos,PI}=Math;
const mix=T.MathUtils.lerp;
const clamp=x=>Math.max(0,Math.min(1,x));

// Consecutive loops meet on identical vertices. Rings wind from the centre
// towards the torn edge, then fold around the inflated outer shell.
function loops(rows,sample,n=N){
  const points=[],uv=[],colors=[],bed=[],indices=[];
  for(let j=0;j<=rows;j++){
    for(let i=0;i<n;i++){
      const a=2*PI*i/n;
      const [x,y,z,shade=1,depth=0]=sample(i,j,a);
      points.push(x,y,z);
      uv.push(.5+x/55,.5-(z-centerZ)/69);
      colors.push(shade,shade,shade);
      bed.push(depth);
      if(j){
        const k=j*n+i,l=j*n+(i+1)%n;
        indices.push(k-n,k,l,l,l-n,k-n);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('bed',new T.Float32BufferAttribute(bed,1));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}
function depth(r,a){
  const d=1-r;
  return (1-Math.exp(-6*d))*(3.85+.23*r*sin(13*a+8*r)+.09*r*cos(47*a));
}
const basin=[0,.24,.5,.66,.77,.84,.9,.935,.966,.984,.995,1];
export function surface(scope){
  return scope.own(loops(basin.length-1,(i,j,a)=>{
    const r=basin[j],[x,z]=bagPoint(i,r);
    return [x,0,z,1,depth(r,a)];
  }));
}

function shellPoint(i,a,u,t){
  const [x,z]=bagPoint(i);
  const sx=sin(a),sz=cos(a);
  // The wrapper broadens to a pillow shape, flattened at the two heat seals.
  const k=(Math.abs(sx)**8+Math.abs(sz)**8)**(-1/8);
  const X=26*sx*k,Z=30*sz*k;
  const apron=clamp((cos(a)-.79)*5);
  const height=(1-apron)*(.99+.29*sin(7*a)+.31*sin(11*a+1)+.18*sin(18*a));
  const ridge=sin(39*a+3*u)+.58*sin(74*a-7*u)+.28*cos(115*a+9*u);
  const crinkle=(1-.87*apron)*ridge;
  const outer=clamp((u-.86)/.14);
  const h=Math.max(.14,.18+height*1.46+(.14+.12*sin(5*a))*crinkle)+.033*sin(87*a);
  const body=h+sin(u*PI)*(.58+1.65*height+.27*sin(21*a)+.26*crinkle);
  const side=clamp((Math.abs(Z)-26)/4);
  const seam=-1.1+.17*sin(X*.63)+.09*cos(X*2.2);
  const y=mix(body,seam,outer*outer);
  const pinched=t>0?sin(t*PI)*(1-side):0;
  const bx=mix(x,X,u)+sx*(.2*ridge*u+pinched);
  const bz=mix(z,centerZ+Z,u)+sz*(.15*ridge*u+pinched);
  return [bx,mix(y,-5.7+.22*ridge,t),bz,.93+.05*ridge-.12*outer];
}
// Tileable microfolds in the film. Fine folds break up the reflected light
// independently of the large folds that define the silhouette.
function folds(){
  const n=256,values=new Uint8Array(n*n*4),h=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i*2*PI/n,z=j*2*PI/n;
    const a=sin(3*x+z+.65*sin(5*z))+sin(x-2*z+.3*cos(9*x));
    const b=sin(9*x-5*z+.7*sin(x+7*z))+sin(x+7*z);
    const f=.44+.16*cos(2*x-3*z)+.19*Math.abs(a)+.07*Math.abs(b)+.011*sin(36*x+7*z);
    h[i+j*n]=f;
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const p=i+j*n,k=4*p;
    const dx=4.8*(h[p]-h[(i+1)%n+j*n]),dy=4.8*(h[p]-h[i+(j+1)%n*n]);
    const f=127/Math.hypot(dx,dy,1);
    values[k]=128+dx*f;values[k+1]=128+dy*f;values[k+2]=128+f;values[k+3]=255;
  }
  const t=new T.DataTexture(values,n,n);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(13,16);
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;return t;
}

export function wrapper(tier){
  const group=new T.Group(),low=tier==='low',fine=tier==='high';
  const material=(color,metalness,roughness)=>low
    ?new T.MeshPhongMaterial({color,vertexColors:true,side:T.DoubleSide,shininess:42,specular:0x55504b})
    :new T.MeshStandardMaterial({color,vertexColors:true,metalness,roughness,side:T.DoubleSide});
  const gold=material(0xffffff,.21,.36),foil=material(0xebf1f7,.75,.23);
  gold.map=wrapperPrint(tier);
  if(!low){
    gold.normalMap=foil.normalMap=folds();
    gold.normalScale.setScalar(.48);foil.normalScale.setScalar(1.35);
  }
  const liner=!low&&material(0x76abb0,.4,.42),light=material(0xffda35,.27,.32);
  function add(name,g,m,wet=false){
    const o=new T.Mesh(g,m);
    o.name=name;o.receiveShadow=true;o.castShadow=!wet;
    if(wet){o.layers.enable(1);o.userData.wet=true;}
    group.add(o);return o;
  }
  if(!low)add('foil-basin',loops(basin.length-1,(i,j,a)=>{
    const r=basin[j],[x,z]=bagPoint(i,r);
    return [x,-depth(r,a),z,.67+.14*r*sin(23*a+6*r)+.09*r*cos(53*a-17*r)];
  }),liner,true);
  // The inside is silver laminate, with a fine, ragged exposed edge.
  const facets=low?1:fine?6:3;
  add('torn-silver-lining',loops(6,(k,j,a)=>{
    // Subdivide each original chord without moving its intersection with y=0.
    const i=Math.floor(k/facets),f=k/facets-i;
    const v=shellPoint(i,i*2*PI/N,0,0),w=shellPoint(i+1,(i+1)*2*PI/N,0,0);
    const x=mix(v[0],w[0],f),z=mix(v[2],w[2],f),h=mix(v[1],w[1],f);
    const kink=sin(239*a)+.6*cos(401*a);
    const y=[-.04,0,h*.36,h*.84,h+.052+.028*kink,h+.034+.017*kink,h][j];
    const lip=[0,0,.018,.076,.163+.057*sin(83*a)+.032*kink,.066,0][j];
    return [x-lip*sin(a),y,z-lip*cos(a),.55+.07*j+.11*sin(a*81)];
  },facets*N),foil,true);
  const sections=low?8:fine?42:22;
  // The ink is part of the same surface. Use the distance from the tear
  // rather than a second overlapping mesh, including on the coarse tier.
  const ink=[];
  const skin=loops(sections,(i,j,a)=>{
    ink.push(j/sections-.108-.048*sin(7*a+.5));
    return shellPoint(i,a,j/sections,0);
  });
  skin.setAttribute('band',new T.Float32BufferAttribute(ink,1));
  const printed=gold.clone();
  printed.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float band; varying float stripe;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n stripe=band;');
    shader.fragmentShader='varying float stripe;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float w=max(.0002,fwidth(stripe));
      vec3 ink=mix(vec3(1.,.092,.012),vec3(1.,.85,.32),smoothstep(.013-w,.013+w,abs(stripe)));
      diffuseColor.rgb=mix(ink,diffuseColor.rgb,smoothstep(.027-w,.027+w,abs(stripe)));
    `);
  };
  printed.customProgramCacheKey=()=>'snack-wrapper-band';
  add('golden-wrapper',skin,printed);
  add('pillow-sides',loops(low?3:8,(i,j,a)=>shellPoint(i,a,1,j/(low?3:8))),gold);

  add('base-film',loops(1,(i,j,a)=>{
    const [x,y,z]=shellPoint(i,a,1,1);
    return j?[x,y,z]:[0,-6,centerZ];
  }),light);
  for(const sign of [-1,1]){
    const n=low?96:fine?720:360;
    const g=new T.PlaneGeometry(52,3,n,10);
    const p=g.attributes.position,c=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),v=.5+p.getY(i)/3;
      const teeth=i%2?.078:-.078;
      const wave=.19*sin(x*.63)+.1*cos(x*2.2);
      p.setXYZ(i,x,-1.18+wave+.058*cos(x*21.7)+.048*cos(v*23),
        centerZ+sign*(27.6+v*5.2+teeth*v**6));
      const b=.78+.14*cos(x*21.7);c.push(b,b,b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();
    add('crimped-end',g,light);
  }
  return group;
}
