// 觸控裝置與鍵盤共享同一套移動物理；搖桿不直接修改 3D 座標。
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function isTouchDevice(env=globalThis){
  const coarse=env.matchMedia?.("(pointer: coarse)")?.matches===true;
  const mobile=/Android|iPhone|iPad|iPod|Mobile/i.test(env.navigator?.userAgent||"");
  return coarse||mobile;
}
export function joystickVector(dx,dy,radius,deadzone=.12){
  if(!(radius>0)||!Number.isFinite(dx)||!Number.isFinite(dy))return {x:0,y:0,px:0,py:0};
  const length=Math.hypot(dx,dy);
  if(length===0)return {x:0,y:0,px:0,py:0};
  const capped=Math.min(length/radius,1),strength=capped<=deadzone?0:(capped-deadzone)/(1-deadzone);
  return {x:dx/length*strength,y:-dy/length*strength,px:dx/length*capped*radius,py:dy/length*capped*radius};
}
export function combinedInput(keys,touch){
  return {
    forward:clamp(Number(!!keys.KeyW)-Number(!!keys.KeyS)+touch.y,-1,1),
    turn:clamp(Number(!!keys.KeyD)-Number(!!keys.KeyA)+touch.x,-1,1),
    boost:!!(keys.ShiftLeft||keys.ShiftRight||touch.boost),
    jump:!!(keys.Space||touch.jump)
  };
}
export function createTouchControls({stick,knob,boost,jump,read,enabled,canBoost,canJump,onRead}){
  let stickPointer=null,boostPointer=null,jumpQueued=false;
  let x=0,y=0;
  const capture=(el,id)=>{try{el.setPointerCapture?.(id);}catch{}};
  const release=(el,id)=>{try{if(id!==null&&el.hasPointerCapture?.(id))el.releasePointerCapture(id);}catch{}};
  const position=e=>{
    const r=stick.getBoundingClientRect(),radius=Math.min(r.width,r.height)*.30;
    const v=joystickVector(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2,radius);
    x=v.x;y=v.y;knob.style.transform=`translate(calc(-50% + ${v.px}px),calc(-50% + ${v.py}px))`;
  };
  const resetStick=()=>{
    if(stickPointer===null&&x===0&&y===0)return;
    const id=stickPointer;stickPointer=null;x=0;y=0;
    knob.style.transform="translate(-50%,-50%)";stick.classList.remove("engaged");
    release(stick,id);
  };
  const resetBoost=()=>{
    if(boostPointer===null)return;
    const id=boostPointer;boostPointer=null;boost.classList.remove("engaged");boost.setAttribute("aria-pressed","false");release(boost,id);
  };
  function reset(){resetStick();resetBoost();jumpQueued=false;}
  stick.addEventListener("pointerdown",e=>{
    if(!enabled()||stickPointer!==null)return;
    e.preventDefault();stickPointer=e.pointerId;capture(stick,stickPointer);stick.classList.add("engaged");position(e);
  });
  stick.addEventListener("pointermove",e=>{if(e.pointerId===stickPointer){e.preventDefault();if(enabled())position(e);else resetStick();}});
  for(const type of ["pointerup","pointercancel","lostpointercapture"])stick.addEventListener(type,e=>{if(e.pointerId===stickPointer)resetStick();});
  boost.addEventListener("pointerdown",e=>{
    if(!enabled()||!canBoost()||boostPointer!==null)return;
    e.preventDefault();boostPointer=e.pointerId;capture(boost,boostPointer);boost.classList.add("engaged");boost.setAttribute("aria-pressed","true");
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])boost.addEventListener(type,e=>{if(e.pointerId===boostPointer)resetBoost();});
  jump.addEventListener("click",()=>{if(enabled()&&canJump())jumpQueued=true;});
  read.addEventListener("click",()=>{if(enabled())onRead();});
  return {reset,sample(){const input={x,y,boost:boostPointer!==null,jump:jumpQueued};jumpQueued=false;return input;}};
}
