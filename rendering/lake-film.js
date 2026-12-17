import * as T from '../vendor/three.module.js';

// One linear HDR scene. Only the last pass converts to display colour.
export function lakeFilm(scope,renderer,scene,camera,high){
 const target=depthBuffer=>scope.own(new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer}));
 const hdr=target(true),glow=target(false);
 const quad=scope.own(new T.PlaneGeometry(2,2)),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const uniforms={frame:{value:hdr.texture},light:{value:glow.texture},pixel:{value:new T.Vector2()},texel:{value:new T.Vector2()},warm:{value:0}};
 const pass=fragmentShader=>{
   const mat=scope.own(new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;uniform sampler2D frame,light;uniform vec2 pixel,texel;uniform float warm;`+fragmentShader}));
   const mesh=new T.Mesh(quad,mat);mesh.frustumCulled=false;return mesh;
 };
 const extract=pass(`void main(){
   vec3 c=vec3(0.);
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     vec3 s=texture2D(frame,v+pixel*vec2(float(i),float(j))*.5).rgb;
     c+=clamp(s-.76,0.,4.);
   }
   gl_FragColor=vec4(c/9.,1.);
 }`);
 const display=pass(`void main(){
    vec3 c=texture2D(frame,v).rgb;
    vec3 x=texture2D(frame,v+vec2(texel.x,0.)).rgb+texture2D(frame,v-vec2(texel.x,0.)).rgb;
    vec3 y=texture2D(frame,v+vec2(0.,texel.y)).rgb+texture2D(frame,v-vec2(0.,texel.y)).rgb;
    vec3 avg=(x+y)*.25;
    float edge=length(c-avg)/(.18+length(c));
    c=mix(c,avg,.37*smoothstep(.09,.42,edge));
    vec3 bloom=texture2D(light,v).rgb*2.;
    for(int i=0;i<8;i++){
      float a=float(i)*.785398;
      vec2 d=vec2(cos(a),sin(a))*pixel;
      bloom+=texture2D(light,v+d*1.55).rgb+texture2D(light,v+d*3.7).rgb*.42;
    }
    c+=bloom*.012;
    vec2 p=v-.5;
    c*=1.-.22*dot(p,p);
    c*=mix(vec3(1.015,1.,.985),vec3(1.11,.96,.9),warm);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    gl_FragColor.rgb+=vec3(.014,.019,.026)*pow(1.-clamp(gl_FragColor.g,0.,1.),3.);
    #include <colorspace_fragment>
 }`);
 const returnSize=new T.Vector2();
 return {size:returnSize,warm:uniforms.warm,resize(w,h){
   const factor=Math.min(1,1920/w,1080/h);
   w=Math.max(1,Math.round(w*factor));h=Math.max(1,Math.round(h*factor));
   hdr.setSize(w,h);uniforms.texel.value.set(1/w,1/h);
   returnSize.set(w,h);
   const scale=high?4:6;
   glow.setSize(Math.ceil(w/scale),Math.ceil(h/scale));
   uniforms.pixel.value.set(1/glow.width,1/glow.height);
 },render(){
   const old=renderer.getRenderTarget();
   try{
     renderer.setRenderTarget(hdr);renderer.render(scene,camera);
     renderer.setRenderTarget(glow);renderer.render(extract,ortho);
     renderer.setRenderTarget(old);renderer.render(display,ortho);
   }finally{renderer.setRenderTarget(old);}
 }};
}
