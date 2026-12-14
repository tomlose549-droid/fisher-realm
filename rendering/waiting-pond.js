import {assetUrl} from '../release-assets.js';

// index.html starts the first session before the manifest. Keep the same browsing
// context across all later loads: moving an iframe between parents reloads it.
export function openPond(root){
  if(root.hidden)return;
  let frame=document.getElementById('waiting-pond');
  if(!frame){
    // Compatibility with a cached HTML entry.
    frame=document.createElement('iframe');
    frame.id='waiting-pond';
    frame.className='waiting-pond';
    frame.title='等待小游戏 · 池塘捞鱼';
    frame.src=assetUrl('waiting/pond.html');
    document.body.append(frame);
  }
  if(frame.pondRoot===root)return;
  frame.pondRoot=root;
  frame.pond?.resume();
}

export function finishPond(root){
  const frame=document.getElementById('waiting-pond');
  if(frame?.pondRoot!==root||!frame.pond)return;
  root.classList.add('pond-ready');
  return frame.pond.finish();
}

export function removePond(root){
  const frame=document.getElementById('waiting-pond');
  if(frame?.pondRoot!==root)return;
  frame.pond?.pause();
  frame.pondRoot=null;
  root.classList.remove('pond-active','pond-ready');
}
