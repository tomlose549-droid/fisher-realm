// Called only when an exhausted fish has hit a bank. Search the map's own
// water predicate for a way back into the normal close-range retrieve.
export function shoreRoute(start,player,isWater,limit,grace){
  const distance=(x,z)=>Math.hypot(x-player.x,z-player.z);
  function clear(a,b){
    const dx=b.x-a.x,dz=b.z-a.z;
    const steps=Math.ceil(Math.hypot(dx,dz)/.05);
    for(let i=1;i<steps;i++)if(!isWater(a.x+dx*i/steps,a.z+dz*i/steps))return false;
    return isWater(b.x,b.z);
  }

  // One-metre grid anchored at the last wet point. Both banks are explored
  // together, so a concave bank cannot send the fish circling the wrong way.
  const width=4*Math.ceil(limit)+1;
  const queue=[{...start,key:0}],seen=new Set([0]);
  for(let i=0;i<queue.length;i++){
    const a=queue[i];
    if(distance(a.x,a.z)<=grace){
      // Remove visible intermediate nodes. The next target is at the end.
      const route=[];
      for(let end=a;end!==queue[0];){
        route.push({x:end.x,z:end.z});
        let from=end.parent;
        while(from.parent&&clear(from.parent,end))from=from.parent;
        end=from;
      }
      return route;
    }
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const key=a.key+dx+dz*width;
      if(seen.has(key))continue;
      const x=a.x+dx,z=a.z+dz;
      if(distance(x,z)>limit||!isWater(x,z)){seen.add(key);continue;}
      if(!isWater(x-dx*.5,z-dz*.5)||(!i&&!clear(a,{x,z})))continue;
      seen.add(key);queue.push({x,z,key,parent:a});
    }
  }
  // A disconnected pocket has no valid path. Never tow across dry land.
  return [];
}
