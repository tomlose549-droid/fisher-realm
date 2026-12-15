const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1))||'index.html',file=path.resolve(root,name);if(path.relative(root,file).startsWith('..'))return res.writeHead(403).end();res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{let browser;try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{localStorage.setItem('fisher-realm-inventory-v1',JSON.stringify({version:1,items:[{id:'1',name:'美洲鳗鲡',x:0,y:0}]}));});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.locator('#loading').waitFor({state:'hidden'});
  await page.evaluate(()=>localStorage.setItem('fisher-realm-render-settings-v1',JSON.stringify({quality:'low'})));await require('./enter-lake.cjs')(page);await page.waitForFunction(()=>Boolean(window.lakeside),null,{timeout:10000});
  const initial=await page.evaluate(()=>window.lakeside.getState());
  assert.equal(initial.scene,'summer-pond');assert.equal(initial.treeCount,137);assert.equal(initial.targetFps,25);
  assert.deepEqual(initial.camera,[0,1.78,32]);assert.deepEqual(initial.chairs.map(c=>c.horizontalDistance),[10,0,10]);
  await page.evaluate(()=>window.lakeside.setQuality('medium'));await page.waitForFunction(()=>window.lakeside.getState().map.presentation.backend==='realistic');await page.evaluate(()=>window.lakeside.setQuality('low'));
  await page.locator('#help').click();await page.waitForFunction(()=>window.lakeside.getState().paused);
  const reports=await page.evaluate(async()=>{
    const check=(condition,message)=>{if(!condition)throw Error(message);};
    const THREE=await import('./vendor/three.module.js'),{createMapRuntime}=await import('./map-runtime.js');
    const {getMapContext,listMaps}=await import('./map-registry.js'),{createPond}=await import('./pond-scene.js');
    const {SUMMER_POND,isSummerPondWater}=await import('./maps/summer-pond.js');
    const {createIdleRod}=await import('./idle-rod.js'),{createFishing}=await import('./fishing.js');
    const inventoryBefore=localStorage.getItem('fisher-realm-inventory-v1'),guideBefore=localStorage.getItem('fisher-realm-discoveries-v1');
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(58,4/3,.06,420),sentinel=new THREE.Group();scene.add(camera,sentinel);
    const background=new THREE.Color('#123456'),fog=new THREE.Fog('#ffffff',10,100);scene.background=background;scene.fog=fog;
    const renderer=new THREE.WebGLRenderer();renderer.setSize(320,240);renderer.shadowMap.enabled=true;
    const memory=[],cycleReports=[];
    try{
      for(let i=0;i<3;i++){
        const map=await createMapRuntime({scene,camera,renderer,quality:'low'});map.update(1);await map.setQuality(false);
        check(camera.position.toArray().join(',')==='0,1.78,32'&&camera.rotation.x===-.065&&camera.rotation.y===0,'successful map creation did not apply spawn');
        const info=map.getDiagnostics();
        check(info.reflectionSize.join(',')===SUMMER_POND.quality.fast.reflection.join(','),'fast reflection size');
        check(info.presentation.classicInstances>0&&info.presentation.classicInstances<16000,'classic instance budget');
        let triangles=0;
        scene.getObjectByName('map-summer-pond').traverse(o=>{
          if(!o.isMesh)return;
          const g=o.geometry;
          triangles+=(g.index?.count??g.attributes.position.count)*(o.count??1)/3;
          if(o.isInstancedMesh)check(o.instanceMatrix.array.every(Number.isFinite),'invalid pond transform');
        });
        check(triangles<275000,'classic triangle budget exceeded: '+triangles);
        await map.setQuality('low');camera.updateMatrixWorld();map.renderReflection({frame:1,fine:true,force:true});renderer.render(scene,camera);
        if(i===0){
          const render=renderer.render;let after=false;renderer.render=()=>{throw Error('intentional reflection failure');};
          try{map.renderReflection({frame:2,fine:true,force:true,after:()=>{after=true;}});}catch(error){check(error.message==='intentional reflection failure','unexpected reflection error');}
          finally{renderer.render=render;}
          check(after&&renderer.getRenderTarget()===null,'reflection did not restore renderer/hooks');
          let water;scene.traverse(o=>{if(o.material?.uniforms?.mirrorMap)water=o;});check(water.visible,'reflection left water hidden');
        }
        map.dispose();map.dispose();check(map.getDiagnostics().disposed,'map not disposed');
        check(scene.children.length===2&&sentinel.parent===scene&&camera.parent===scene,'map disposed shared objects');
        check(scene.background===background&&scene.fog===fog,'map environment not restored');
        renderer.render(scene,camera);memory.push({...renderer.info.memory});cycleReports.push({disposed:true,sharedObjectsPreserved:true});
      }
      check(memory.every(m=>m.geometries===memory[0].geometries&&m.textures===memory[0].textures),'GPU allocations accumulated across map lifecycles');
      camera.position.set(123,20,456);camera.rotation.set(.2,.4,0);
      const previousPose=JSON.stringify({position:camera.position.toArray(),rotation:camera.rotation.toArray(),quaternion:camera.quaternion.toArray()});
      const custom={...SUMMER_POND,water:{...SUMMER_POND.water,center:[100,-50],radii:[68,82]}};
      const customView=createPond(scene,camera,renderer,custom);
      try{
        let terrain,water;scene.traverse(o=>{if(o.geometry?.attributes?.position?.count===1544&&o.material?.vertexColors)terrain=o;if(o.material?.uniforms?.shoreRadii)water=o;});
        const vertices=terrain.geometry.attributes.position;
        for(const i of [0,27,64,120]){
          const angle=i/192*Math.PI*2,s=custom.water.shoreline;
          const scale=1+s.sinAmplitude*Math.sin(angle*s.sinFrequency+s.sinPhase)+s.cosAmplitude*Math.cos(angle*s.cosFrequency);
          const x=100+Math.cos(angle)*68*scale,z=-50+Math.sin(angle)*82*scale;
          check(Math.abs(vertices.getX(i)-x)<.00005&&Math.abs(vertices.getZ(i)-z)<.00005,'terrain ignored supplied center/radii');
          check(isSummerPondWater(vertices.getX(i),vertices.getZ(i),1,custom.water),'rendered shoreline and water decisions disagree');
          const j=4*193+i,px=vertices.getX(j),pz=vertices.getZ(j);
          const expectedY=.47+Math.max(0,Math.hypot((px-100)/68,(pz+50)/82)-1.12)*1.1+Math.sin(angle*5)*.3;
          check(Math.abs(vertices.getY(j)-expectedY)<.00005,'terrain height ignored supplied center/radii');
        }
        check(water.material.uniforms.shoreCenter.value.toArray().join(',')==='100,-50'&&water.material.uniforms.shoreRadii.value.toArray().join(',')==='68,82','shader ignored supplied configuration');
        check(JSON.stringify({position:camera.position.toArray(),rotation:camera.rotation.toArray(),quaternion:camera.quaternion.toArray()})===previousPose,'scene builder moved shared camera');
      }finally{customView.dispose();}
      const previousRenderer=JSON.stringify({exposure:renderer.toneMappingExposure,autoUpdate:renderer.shadowMap.autoUpdate,needsUpdate:renderer.shadowMap.needsUpdate});
      const create=document.createElement;
      document.createElement=function(tag,...args){if(tag==='canvas')throw Error('intentional map create failure');return create.call(this,tag,...args);};
      try{await createMapRuntime({scene,camera,renderer,quality:'low'});throw Error('expected creation failure');}
      catch(error){check(error.message==='intentional map create failure','wrong create failure');}
      finally{document.createElement=create;}
      check(scene.children.length===2&&scene.background===background&&scene.fog===fog,'failed construction leaked map state');
      check(JSON.stringify({position:camera.position.toArray(),rotation:camera.rotation.toArray(),quaternion:camera.quaternion.toArray()})===previousPose,'failed construction moved shared camera');
      check(JSON.stringify({exposure:renderer.toneMappingExposure,autoUpdate:renderer.shadowMap.autoUpdate,needsUpdate:renderer.shadowMap.needsUpdate})===previousRenderer,'failed construction changed renderer state');
    }finally{renderer.dispose();renderer.forceContextLoss();}

    const ownScene=new THREE.Scene(),ownCamera=new THREE.PerspectiveCamera(),position=new THREE.Vector3(10,9,20);ownCamera.position.copy(position);
    const equipment=createIdleRod(ownCamera),base=getMapContext(),pool=[{...base.fishPool[0],speed:0,stamina:.001}],AudioBefore=window.Audio,random=Math.random,catches=[];
    let clock=0,fishing;
    try{
      window.Audio=class{constructor(){this.paused=true;this.ended=false;}pause(){this.paused=true;}play(){this.paused=false;return Promise.resolve();}removeAttribute(){}load(){}};
      Math.random=()=>0;
      const {createEncounterTable}=await import('./fish-encounters.js');
      const context={...base,encounters:createEncounterTable([{id:'TILAPIA',percent:100}],{requireAll:false}),waterLevel:7,spawn:{position:position.toArray(),yaw:0,pitch:-.065},isWater:()=>true,fishPool:pool};
      fishing=createFishing({scene:ownScene,camera:ownCamera,player:position,mapContext:context,canvas:{setPointerCapture(){},focus(){},style:{}},idleRod:equipment.root,toast(){},onReady(){},onCast(){},onHook(){},onCaught:name=>catches.push(name),getTime:()=>clock});
      check(fishing.key({code:'Space',repeat:false}),'cast input rejected');clock=1;fishing.update(clock);
      const waiting=fishing.getState();check(waiting.fishName===pool[0].name,'injected fish pool ignored');
      check(waiting.visuals.groundRodCount===1,'waiting ground rod missing');
      check(Math.abs(waiting.visuals.waves.last.landing.position[1]-7.012)<1e-9,'landing ignored water height');
      // Full three-rod hook/net flow is exercised in realistic-lake.cjs; this suite isolates map context ownership.
      fishing.dispose();fishing.dispose();check(ownScene.children.length===0,'fishing resources leaked');
      check(equipment.root.parent===ownCamera,'fishing disposed shared idle rod');equipment.dispose();
    }finally{fishing?.dispose();equipment.dispose();window.Audio=AudioBefore;Math.random=random;}
    check(localStorage.getItem('fisher-realm-inventory-v1')===inventoryBefore,'map lifecycle changed inventory');
    check(localStorage.getItem('fisher-realm-discoveries-v1')===guideBefore,'map lifecycle changed discoveries');
    check(listMaps().map(m=>m.id).join(',')==='summer-pond,amazon-confluence,amazon-flooded-forest,bynoe-harbour,sac-actun','registered production maps differ');
    return {cycles:cycleReports,memory,customShorelineMatchesTerrainAndShader:true,failedConstructionPreservesCamera:true,constructionFailureCleaned:true,reflectionFailureRestored:true,
      injectedWaterAndPool:true,globalSavesPreserved:true,registeredMaps:listMaps()};
  });
  assert.deepEqual(errors,[]);console.log(JSON.stringify(reports));
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}})().catch(error=>{console.error(error);process.exitCode=1;});
