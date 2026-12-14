import {assetUrl} from '../release-assets.js';

// A short cached load should never wait for the pond, its script or its images.
const sessions=new WeakMap();
export function openPond(root){
  if(sessions.has(root)||root.hidden)return;
  const session={};
  sessions.set(root,session);
  session.timer=setTimeout(()=>{
    if(root.hidden)return;
    const frame=document.createElement('iframe');
    session.frame=frame;
    frame.className='waiting-pond';
    frame.title='等待小游戏 · 池塘捞鱼';
    frame.pondReady=finish=>{
      if(sessions.get(root)!==session||session.ending)return;
      session.finish=finish;
      root.classList.add('pond-active');
    };
    frame.src=assetUrl('waiting/pond.html');
    root.append(frame);
  },200);
}

export function finishPond(root){
  const session=sessions.get(root);
  if(!session)return;
  clearTimeout(session.timer);
  if(!session.finish)return;
  root.classList.add('pond-ready');
  return session.ending??=session.finish();
}

export function removePond(root){
  const session=sessions.get(root);
  if(!session)return;
  sessions.delete(root);
  clearTimeout(session.timer);
  session.frame?.remove();
  root.classList.remove('pond-active','pond-ready');
}
