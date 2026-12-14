// Classic script, freshly loaded before any game modules or import map resolution.
(async()=>{
  const splash=document.querySelector('#loading');
  let pond;
  try{
    if(!HTMLScriptElement.supports?.('importmap'))throw new Error('请使用支持模块映射的最新 Chrome 或 Edge。');
    const base=new URL('./',document.baseURI);
    const manifestUrl=new URL('package.json',base);
    manifestUrl.searchParams.set('check',Date.now()+'-'+Math.random().toString(36).slice(2));
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    let manifest;
    try{
      const response=await fetch(manifestUrl,{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw new Error('版本清单请求失败：'+response.status);
      manifest=await response.json();
    }finally{clearTimeout(timer);}
    if(typeof manifest.version!=='string'||!/^\d+\.\d+\.\d+(?:-[\da-z.-]+)?(?:\+[\da-z.-]+)?$/i.test(manifest.version))throw new Error('版本号无效。');
    const release=manifest.fisherRealm;
    if(release?.modules?.includes('account-panel.js')&&!document.querySelector('#world-account')){const next=new URL(location.href);if(next.searchParams.get('account-ui')===manifest.version)throw new Error('账号页面仍是旧版本，请稍后重新加载。存档已保留。');next.searchParams.set('account-ui',manifest.version);location.replace(next.href);return;}
    if(release?.modules?.includes('render-settings.js')&&(!document.querySelector('#max-fps')||(release.modules.includes('rendering/scene.js')&&!document.querySelector('#auto-render')))){const next=new URL(location.href);if(next.searchParams.get('scene-ui')===manifest.version)throw new Error('页面仍是旧版本，请稍后重试。存档已保留。');next.searchParams.set('scene-ui',manifest.version);location.replace(next.href);return;}
    if(!release||!Array.isArray(release.modules)||!release.modules.includes('main.js')||!Array.isArray(release.styles)||!release.styles.length||!Array.isArray(release.preloadImages))throw new Error('版本资源清单无效。');
    const localPath=path=>{
      if(typeof path!=='string'||!path||path.startsWith('/')||path.includes('..')||/[\\:?#]/.test(path))throw new Error('资源路径无效。');
      const url=new URL(path,base);if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw new Error('资源路径超出游戏目录。');return url;
    };
    // Validate the whole manifest before installing any release state.
    for(const path of [...release.modules,...release.styles,...release.preloadImages])localPath(path);
    const assetUrl=path=>{const url=new URL(path,base);if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw new Error('资源路径超出游戏目录。');url.searchParams.set('v',manifest.version);return url.href;};
    globalThis.fisherRelease=Object.freeze({version:manifest.version,assetUrl});
    document.querySelector('#game-version').textContent='V'+manifest.version;
    const imports=Object.fromEntries(release.modules.map(path=>[localPath(path).href,assetUrl(path)]));imports.three=assetUrl('vendor/three.module.js');for(const path of release.modules)if(path.startsWith('vendor/addons/'))imports['three/addons/'+path.slice('vendor/addons/'.length)]=assetUrl(path);
    const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports});document.head.append(map);
    // Do not start rendering until the versioned stylesheet is available.
    await Promise.all(release.styles.map(path=>new Promise((resolve,reject)=>{
      const link=document.createElement('link');link.rel='stylesheet';link.href=assetUrl(path);
      const timeout=setTimeout(()=>reject(new Error('样式加载超时。')),30000);
      link.onload=()=>{clearTimeout(timeout);resolve();};link.onerror=()=>{clearTimeout(timeout);reject(new Error('样式加载失败。'));};document.head.append(link);
    })));
    document.querySelector('#bootstrap-style')?.remove();
    for(const path of release.preloadImages){const link=document.createElement('link');link.rel='preload';link.as='image';link.href=assetUrl(path);link.fetchPriority='low';document.head.append(link);}
    void import('./rendering/waiting-pond.js').then(ui=>{
      pond=ui;
      if(!splash.hidden&&!document.getElementById('waiting-pond'))ui.openPond(splash);
    }).catch(()=>{});
    await import('./world-map.js');
  }catch(error){if(pond)await pond.finishPond(splash);pond?.removePond(splash);console.error(error);showGameError('加载游戏失败，请检查网络后重新加载。详情：'+error.message);}
})();
