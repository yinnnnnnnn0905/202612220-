// XZ 平面幾何。獨立於 Three.js，方便使用 Node 測試。
export const ROCKET_RADIUS = 2.75;
export const SUN_RADIUS = 4.6;
export const bodyRadius = p => p.id === "saturn" ? p.size * 2.15 : p.size;
export function segmentDistance(a,b,c) {
  const dx=b.x-a.x, dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((c.x-a.x)*dx+(c.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(a.x+t*dx-c.x,a.z+t*dz-c.z);
}
export function safeSegment(a,b,obstacles) {
  return obstacles.every(o=>segmentDistance(a,b,o)>=o.radius-1e-7);
}
// 保留機身、鏡頭和星球之間的空間，快飛時也不跨越碰撞邊界。
export function stopBeforeCollision(a,b,obstacles){
  if(safeSegment(a,b,obstacles)) return {x:b.x,z:b.z,hit:null};
  let lo=0,hi=1;
  for(let i=0;i<24;i++){
    const t=(lo+hi)/2, p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
    if(safeSegment(a,p,obstacles)) lo=t; else hi=t;
  }
  const hit=obstacles.find(o=>segmentDistance(a,b,o)<o.radius-1e-7);
  return {x:a.x+(b.x-a.x)*lo,z:a.z+(b.z-a.z)*lo,hit};
}
// 可見圖：每條邊都驗證碰撞，無安全路線時不使用危險的後備路線。
export function planarPath(start,goal,obstacles){
  if(!safeSegment(start,start,obstacles)||!safeSegment(goal,goal,obstacles))return null;
  if(safeSegment(start,goal,obstacles))return [start,goal];
  const nodes=[start,goal];
  for(const o of obstacles){
    const r=o.radius+.65;
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12, p={x:o.x+Math.cos(a)*r,z:o.z+Math.sin(a)*r};
      if(safeSegment(p,p,obstacles))nodes.push(p);
    }
  }
  const n=nodes.length, dist=Array(n).fill(Infinity), prev=Array(n).fill(-1), seen=Array(n).fill(false);
  dist[0]=0;
  for(let i=0;i<n;i++){
    let u=-1;
    for(let j=0;j<n;j++)if(!seen[j]&&(u===-1||dist[j]<dist[u]))u=j;
    if(u===-1||!Number.isFinite(dist[u])||u===1)break;
    seen[u]=true;
    for(let v=0;v<n;v++){
      if(seen[v]||v===u)continue;
      const d=dist[u]+Math.hypot(nodes[u].x-nodes[v].x,nodes[u].z-nodes[v].z);
      if(d<dist[v]&&safeSegment(nodes[u],nodes[v],obstacles)){dist[v]=d;prev[v]=u;}
    }
  }
  if(prev[1]===-1)return null;
  const path=[]; for(let i=1;i!==-1;i=prev[i])path.unshift(nodes[i]);
  return path.every((p,i)=>i===0||safeSegment(path[i-1],p,obstacles))?path:null;
}
// 沿著鏡頭目標到預定位置的射線，在第一個球面之前停下。
export function cameraFraction(origin,end,bodies,clearance=.45){
  const dx=end.x-origin.x,dy=end.y-origin.y,dz=end.z-origin.z;
  const A=dx*dx+dy*dy+dz*dz;
  if(A<1e-10)return 1;
  let fraction=1;
  for(const o of bodies){
    const x=origin.x-o.x,y=origin.y-(o.y||0),z=origin.z-o.z;
    const r=o.radius+clearance,B=x*dx+y*dy+z*dz,C=x*x+y*y+z*z-r*r;
    const disc=B*B-A*C;
    if(C<=0)return 0;
    if(disc>=0){
      const t=(-B-Math.sqrt(disc))/A;
      if(t>=0&&t<=1)fraction=Math.min(fraction,Math.max(0,t-.002));
    }
  }
  return fraction;
}
