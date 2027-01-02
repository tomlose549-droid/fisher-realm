// Render the real gallery with four inspection cameras. No live account or game save.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'.qa/photo');
const label=process.argv[2]||'preview';
assert.match(label,/^[a-z0-9-]+$/i);
fs.mkdirSync(out,{recursive:true});
// node tests/browser/aquarium-photo.cjs v6 --build
// BLENDER_PATH selects Blender. Omit --build for the checked-in asset.
async function check(){
  if(process.argv.includes('--build')){
    require('node:child_process').execFileSync(process.env.BLENDER_PATH||'blender',
      ['-b','--factory-startup','--python-exit-code','1','-P','scripts/aquarium_photo.py'],
      {cwd:root,stdio:'inherit',windowsHide:true});
  }
  const file=fs.readFileSync(path.join(root,'aquarium-models/peacock-bass.glb'));
  const gltf=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
  assert.ok(file.length<=2_000_000);
  assert.ok(gltf.materials.every(m=>m.extras?.photoProjection));
  const skin=gltf.materials.find(m=>m.name.endsWith(' Skin'));
  assert.ok(skin.normalTexture&&skin.occlusionTexture&&skin.pbrMetallicRoughness.metallicRoughnessTexture);
  assert.ok(gltf.materials.some(m=>m.name.endsWith(' Cornea')&&m.alphaMode==='BLEND'));
  const bones=gltf.skins[0].joints.map(i=>gltf.nodes[i].name);
  for(const joint of ['Head','Jaw','GillL','GillR','Back','Loin','Peduncle','Wrist','Caudal',
      'FanTip','Dorsal','PectoralL','PectoralR','VentralL','VentralR'])assert.ok(bones.includes(joint),joint);
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,
    args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:752}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/*',async r=>{
      const rel=new URL(r.request().url()).pathname.slice(1);
      if(!rel)return r.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><style>body{margin:0}canvas{width:1440px;height:752px}</style>'});
      if(!/^[\w/-]+(?:\.[\w-]+)*\.(js|glb|png)$/.test(rel))return r.abort();
      if(rel==='rendering/aquarium.js'){
        const js=fs.readFileSync(path.join(root,rel),'utf8');
        return r.fulfill({contentType:'text/javascript',body:js.replace('renderer.render(scene,plan);','window.inspectFrame(renderer,scene,plan);')});
      }
      const contentType=rel.endsWith('.js')?'text/javascript':rel.endsWith('.png')?'image/png':'model/gltf-binary';
      return r.fulfill({path:path.join(root,rel),contentType});
    });
    await page.goto('http://localhost/');
    const result=await page.evaluate(async()=>{
      const T=await import('/vendor/three.module.js');
      const {createGallery}=await import('/rendering/aquarium.js');
      const {loadFishModels}=await import('/rendering/aquarium-fish.js');
      const {layoutFrom}=await import('/aquarium-layout.js');
      const ref=new Image();ref.src='/fish-images/cutouts/peacock-bass.png';await ref.decode();
      const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
      sheet.width=2400;sheet.height=1860;
      ctx.fillStyle='#0a1d23';ctx.fillRect(0,0,2400,1860);
      ctx.fillStyle='#16404a';ctx.fillRect(12,12,2376,554);
      ctx.drawImage(ref,0,188,1440,724,650,12,1100,554);
      function title(txt,x,y){
        ctx.fillStyle='#071e26de';ctx.fillRect(x,y,248,48);
        ctx.fillStyle='#e7ffff';ctx.font='24px Microsoft YaHei';ctx.fillText(txt,x+14,y+33);
      }
      title('孔雀鲈  /  原图',28,30);
      // Project actual GLB bind-space triangles, including fin membranes,
      // into the source pixel grid. Compare masks without lighting or glass.
      function silhouette(scene){
        const raster=document.createElement('canvas');
        raster.width=ref.width;raster.height=ref.height;
        const pen=raster.getContext('2d',{willReadFrequently:true});
        const pixels=()=>pen.getImageData(0,0,ref.width,ref.height).data;
        pen.drawImage(ref,0,0);const alpha=pixels();
        pen.clearRect(0,0,ref.width,ref.height);
        scene.traverse(m=>{
          if(!m.isSkinnedMesh)return;
          const p=m.geometry.attributes.position,ids=m.geometry.index.array;
          const scale=1422/.46;
          for(let i=0;i<ids.length;i+=3){
            pen.beginPath();
            for(let j=i;j<i+3;j++)pen.lineTo(718+scale*p.getX(ids[j]),543-scale*p.getY(ids[j]));
            pen.closePath();pen.fill();
          }
        });
        const mask=pixels();let intersection=0,union=0;
        for(let i=3;i<mask.length;i+=4){
          const a=alpha[i]>120,b=mask[i]>80;
          if(a&&b)intersection++;
          if(a||b)union++;
        }
        return intersection/union;
      }
      const exits=[],fps=[];let view,renderer,tris,calls,iou,gpu;
      window.inspectFrame=(r,s,c)=>{
        renderer=r;
        s.updateMatrixWorld(true);
        const o=s.getObjectByProperty('isSkinnedMesh',true);
        assertVisible(o);iou??=silhouette(s);
        tris=0;s.traverse(m=>{if(m.isSkinnedMesh)tris+=m.geometry.index.count/3});
        if(view<4){
          const head=view===2,top=view===3;
          const w=head?.212:view===1?.46:.514,h=w*752/1440;
          c=new T.OrthographicCamera(-w/2,w/2,h/2,-h/2,top?2.86:.01,12);
          const center=o.localToWorld(new T.Vector3(head?-.141:0,0,0));
          const dir=new T.Vector3(view===1?-.92:head?-.26:0,top?1:view===1?.22:0,top?.035:1);
          dir.transformDirection(o.matrixWorld);
          if(top)c.up.set(0,0,-1).transformDirection(o.matrixWorld);
          c.position.copy(center).addScaledVector(dir,3);c.lookAt(center);
        }
        r.render(s,c);calls=r.info.render.calls;
        if(r.getContext().getError())throw Error('WebGL');
      };
      function assertVisible(obj){if(!obj)throw Error('Missing model')}
      for(let pass=0;pass<3;pass++){
        const canvas=document.createElement('canvas');document.body.append(canvas);
        const models=await loadFishModels([{name:'孔雀鲈'}]);
        const g=createGallery(canvas,{quality:'high'},models),l=layoutFrom(),tank=l.objects[0];
        tank.resident={name:'孔雀鲈',id:'1'};g.resize();g.apply(l);
        const render=t=>g.render({},'front',tank,230,t,{follow:true});
        for(view=0;view<(pass?1:4);view++){
          render(0);
          if(!pass){
            const x=12+1194*(view%2),y=580+637*Math.floor(view/2);
            ctx.drawImage(canvas,x,y,1182,617);
            title(['01  正侧面','02  斜前方','03  头部近景','04  背面俯视'][view],x+14,y+14);
          }
        }
        view=4;
        for(let i=1;i<=20;i++)render(i*.04);
        if(!pass){
          const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
          gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
          let now=.8;
          for(let k=0;k<3;k++){
            const start=performance.now();
            for(let frame=0;frame<60;frame++){
              await new Promise(resolve=>requestAnimationFrame(resolve));
              now+=1/60;render(now);
            }
            gl.finish();
            fps.push(+(60000/(performance.now()-start)).toFixed(1));
          }
        }
        const info=renderer.info;
        g.dispose();canvas.remove();
        exits.push({...info.memory,programs:info.programs.length});
      }
      return {exits,tris,calls,iou,gpu,fps,jpg:sheet.toDataURL('image/jpeg',.96).split(',')[1]};
    });
    fs.writeFileSync(path.join(out,label+'.jpg'),Buffer.from(result.jpg,'base64'));delete result.jpg;
    console.log(result);
    fs.writeFileSync(path.join(out,label+'.json'),JSON.stringify(result,null,2));
    assert.deepEqual(errors,[]);
    assert.ok(result.iou>.97,'Check reference registration and alpha gaps');
    for(const x of result.exits)assert.ok(!x.geometries&&!x.programs&&x.textures<=1);
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1});
