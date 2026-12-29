// Run only when the aquarium models change. Use the same front elevation as
// the editor, without requiring any WebGL readbacks on the player's machine.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(__dirname,'..'),output=path.join(root,'aquarium-images');

async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
    args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage();
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!=='http://aquarium.local')return route.abort();
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
      if(/^\/aquarium-images\/paintings\/[a-z]+\.webp$/i.test(url.pathname)){
        return route.fulfill({path:path.join(root,url.pathname),contentType:'image/webp'});
      }
      if(!/^\/(?:vendor\/|rendering\/)?[a-z0-9.-]+\.js$/i.test(url.pathname))return route.abort();
      await route.fulfill({path:path.join(root,url.pathname),contentType:'text/javascript'});
    });
    await page.goto('http://aquarium.local/');
    const pictures=await page.evaluate(async only=>{
      const T=await import('/vendor/three.module.js');
      const {buildAquariumModel}=await import('/rendering/aquarium.js');
      const {furniture,decor,isTank}=await import('/aquarium-layout.js');
      const {hangings,paintings,wallItem}=await import('/aquarium-plots.js');
      const renderer=new T.WebGLRenderer({antialias:true});
      renderer.setSize(150,104,false);
      const stage=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,10);
      const floor=new T.Mesh(new T.PlaneGeometry(6,6),new T.MeshBasicMaterial({color:0xf0f5f0}));
      floor.rotation.x=-Math.PI/2;
      stage.background=new T.Color(0xf0f5f0);
      const key=new T.DirectionalLight(0xfff1cf,2);key.position.set(-3,5,4);
      stage.add(floor,key,new T.HemisphereLight(0xffffff,0xa0bbac,1.8));
      const images={};
      for(const type of Object.keys({...furniture,...decor,...hangings})){
        if(isTank({type})||(only.length&&!only.includes(type)))continue;
        const g=new T.Group();
        const loaded=paintings[type]&&new Promise((resolve,reject)=>{
          T.DefaultLoadingManager.onLoad=resolve;
          T.DefaultLoadingManager.onError=reject;
        });
        buildAquariumModel(g,type,{value:0},1);
        if(loaded)await loaded;
        stage.add(g);
        const bounds=new T.Box3().setFromObject(g);
        floor.visible=!wallItem({type});
        if(floor.visible)bounds.min.y=0;
        const mid=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
        const h=Math.max(size.x/1.44,size.y,size.z*.48)*.58;
        Object.assign(cam,{left:-h*1.44,right:h*1.44,top:h,bottom:-h});cam.updateProjectionMatrix();
        cam.position.set(0,mid.y+(wallItem({type})?0:.52),3);cam.lookAt(0,mid.y,0);
        renderer.render(stage,cam);
        images[type]=renderer.domElement.toDataURL('image/webp',.96);
        g.removeFromParent();
      }
      renderer.dispose();return images;
    },process.argv.slice(2));
    await fs.mkdir(output,{recursive:true});
    for(const [type,data] of Object.entries(pictures)){
      if(!/^[a-z]+$/i.test(type)||!data.startsWith('data:image/webp;base64,'))throw Error('Invalid preview '+type);
      await fs.writeFile(path.join(output,type+'.webp'),Buffer.from(data.split(',')[1],'base64'));
    }
    console.log('Generated',Object.keys(pictures).length,'aquarium previews');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
