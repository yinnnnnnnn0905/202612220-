import assert from 'node:assert/strict';
import {ROCKET_RADIUS,SUN_RADIUS,bodyRadius,safeSegment,planarPath,stopBeforeCollision,cameraFraction} from '../src/navigation.js';
import {planets} from '../src/planetData.js';
const bodies=[{id:'sun',x:0,z:0,radius:SUN_RADIUS},...planets.map(p=>({id:p.id,x:Math.cos(p.angle)*p.distance,z:Math.sin(p.angle)*p.distance,radius:bodyRadius(p)}))];
const obstacles=bodies.map(o=>({...o,radius:o.radius+ROCKET_RADIUS+.08}));
let routes=0, impacts=0, camTests=0;
const starts=[{x:0,z:9.2}];
for(const o of obstacles)for(let i=0;i<24;i++){
  const a=i*Math.PI/12;const origin={x:o.x+Math.cos(a)*(o.radius+.001),z:o.z+Math.sin(a)*(o.radius+.001)};
  if(!safeSegment(origin,origin,obstacles))continue;
  starts.push(origin);
  const far={x:o.x-Math.cos(a)*o.radius*2,z:o.z-Math.sin(a)*o.radius*2};
  const stop=stopBeforeCollision(origin,far,obstacles);
  assert(stop.hit); assert(safeSegment(origin,stop,obstacles)); impacts++;
  const desired={x:origin.x+Math.cos(a)*-11.5,z:origin.z+Math.sin(a)*-11.5,y:1.2};
  const fr=cameraFraction({...origin,y:.3},desired,bodies);
  const camera={x:origin.x+(desired.x-origin.x)*fr,z:origin.z+(desired.z-origin.z)*fr,y:.3+(desired.y-.3)*fr};
  for(const b of bodies) assert(Math.hypot(camera.x-b.x,camera.z-b.z,camera.y)>=b.radius+.44);
  camTests++;
}
for(const start of starts)for(const p of planets){
  const center=bodies.find(o=>o.id===p.id);const a=Math.atan2(start.z-center.z,start.x-center.x);
  let path=null;
  for(let k=0;k<24;k++){
    const theta=a+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12;const stand=bodyRadius(p)+ROCKET_RADIUS+1.35;
    const goal={x:center.x+Math.cos(theta)*stand,z:center.z+Math.sin(theta)*stand};
    if(!safeSegment(goal,goal,obstacles))continue;
    path=planarPath(start,goal,obstacles);if(path)break;
  }
  assert(path,'route '+p.id);
  assert(path.every((x,i)=>!i||safeSegment(path[i-1],x,obstacles)));routes++;
}
console.log({routes,impacts,camTests});
