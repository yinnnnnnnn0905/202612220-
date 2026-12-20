import assert from "node:assert/strict";
import {isTouchDevice,joystickVector,combinedInput,createTouchControls} from "../src/touchControls.js";
const env=(coarse,ua)=>({matchMedia:()=>({matches:coarse}),navigator:{userAgent:ua}});
assert.equal(isTouchDevice(env(false,"Windows desktop")),false);
assert.equal(isTouchDevice(env(true,"iPad MacIntel")),true);
assert.equal(isTouchDevice(env(false,"Android Mobile")),true);
assert.deepEqual(joystickVector(0,0,30),{x:0,y:0,px:0,py:0});
assert.equal(joystickVector(0,-60,30).y,1);
assert.equal(joystickVector(60,0,30).x,1);
assert.equal(joystickVector(0,60,30).y,-1);
assert.equal(joystickVector(-60,0,30).x,-1);
const diag=joystickVector(60,-60,30);assert(Math.abs(Math.hypot(diag.x,diag.y)-1)<1e-10);
assert.equal(joystickVector(1,1,30).x,0);
assert.equal(combinedInput({KeyW:true,KeyA:true},{x:0,y:0}).forward,1);
assert.equal(combinedInput({KeyW:true},{x:0,y:-1}).forward,0);
function element(){
  const listeners={},captured=new Set();
  return {style:{},classList:{add(){},remove(){}},setAttribute(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
    addEventListener(n,f){(listeners[n]??=[]).push(f);},setPointerCapture:id=>captured.add(id),
    hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id),
    fire(n,id,x=50,y=50){for(const f of listeners[n]||[])f({pointerId:id,clientX:x,clientY:y,preventDefault(){}});}};
}
const stick=element(),knob=element(),boost=element(),jump=element(),read=element();
let enabled=true,flight=true,reading=0;
const c=createTouchControls({stick,knob,boost,jump,read,enabled:()=>enabled,canBoost:()=>flight,canJump:()=>!flight,onRead:()=>reading++});
stick.fire("pointerdown",1,50,0);boost.fire("pointerdown",2);
assert.deepEqual(c.sample(),{x:0,y:1,boost:true,jump:false});
stick.fire("pointermove",3,0,50);assert.equal(c.sample().y,1);
stick.fire("pointercancel",1);assert.deepEqual(c.sample(),{x:0,y:0,boost:true,jump:false});
boost.fire("lostpointercapture",2);assert.equal(c.sample().boost,false);
flight=false;jump.fire("click",3);assert.equal(c.sample().jump,true);assert.equal(c.sample().jump,false);
read.fire("click",3);assert.equal(reading,1);
stick.fire("pointerdown",4,100,50);enabled=false;stick.fire("pointermove",4,0,50);assert.equal(c.sample().x,0);
enabled=true;stick.fire("pointerdown",5,0,50);jump.fire("click",6);c.reset();assert.deepEqual(c.sample(),{x:0,y:0,boost:false,jump:false});
console.log("PASS touch detection, joystick deadzone and direction, multi-touch boost, cancellation, jump, read, reset");
