// Integration test: real Three.js scene objects + simulated DOM and rendering.
// Run with Node.js as a developer check. The game itself needs only Live Server.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {fileURLToPath,pathToFileURL} from "node:url";
const original=fileURLToPath(new URL("../",import.meta.url));
const root=fs.mkdtempSync(path.join(os.tmpdir(),"solar-v8-"));
fs.cpSync(path.join(original,"src"),path.join(root,"src"),{recursive:true});
fs.cpSync(path.join(original,"vendor"),path.join(root,"vendor"),{recursive:true});
class Classes{
  constructor(){this.s=new Set();}
  add(...v){v.forEach(x=>this.s.add(x));}
  remove(...v){v.forEach(x=>this.s.delete(x));}
  contains(v){return this.s.has(v);}
  toggle(v,force){if(force??!this.contains(v)){this.add(v);return true;}this.remove(v);return false;}
}
const ids=new Map(),windowEvents={},downloaded=[];
const touchTest=process.env.TOUCH_TEST==="1";
class Elem{
  constructor(id="",tag=""){this.id=id;this.tag=tag;this.dataset={};this.classList=new Classes();this.style={setProperty(){}};this.disabled=false;this.textContent="";this.events={};this.children=[];this.value=55;this.width=300;this.height=300;}
  addEventListener(name,cb){(this.events[name]??=[]).push(cb);}
  setAttribute(){}
  getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
  set innerHTML(val){this._html=val;this.children=[];for(const m of val.matchAll(/<([a-z0-9]+)\b([^>]*)>/gi)){
    const at=m[2],id=at.match(/\bid="([^"]+)"/)?.[1],dat=at.match(/data-(dest|answer)="([^"]+)"/),cl=at.match(/class="([^"]+)"/)?.[1];
    if(!id&&!dat&&!cl?.includes("close-help"))continue;
    const el=new Elem(id,m[1]);if(id)ids.set(id,el);if(dat)el.dataset[dat[1]]=dat[2];if(cl)el.classList.add(...cl.split(/\s+/));el.disabled=/\bdisabled\b/.test(at);
    this.children.push(el);
  }}
  get innerHTML(){return this._html||"";}
  querySelectorAll(q){return this.children.filter(c=>q==="[data-dest]"?("dest" in c.dataset):q==="[data-answer]"?("answer" in c.dataset):q===".close-help"?c.classList.contains("close-help"):false);}
  click(){if(this.disabled)return;if(this.tag==="a"){downloaded.push(this.download);return;}const old=this.onclick;for(const cb of this.events.click||[])cb({target:this});old?.({target:this});}
  getContext(){const noop=()=>{},grad={addColorStop:noop};return new Proxy({getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),createLinearGradient:()=>grad,createRadialGradient:()=>grad},{get:(o,k)=>o[k]??noop,set:(o,k,v)=>(o[k]=v,true)});}
  toDataURL(){return "data:image/png;base64,";}
}
const body=new Elem();body.innerHTML=fs.readFileSync(path.join(original,"index.html"),"utf8");
const get=id=>{const el=ids.get(id);if(!el)throw new Error("missing DOM "+id);return el;};
const empty=()=>{};
globalThis.document={getElementById:get,createElement:(tag)=>new Elem("",tag),querySelectorAll:q=>body.querySelectorAll(q),addEventListener:empty,hidden:false};
globalThis.window={addEventListener:(name,cb)=>{(windowEvents[name]??=[]).push(cb);}};
globalThis.Audio=class{constructor(){this.paused=true;this.volume=1;}addEventListener(){}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}load(){}};
globalThis.innerWidth=touchTest?390:1366;globalThis.innerHeight=touchTest?844:768;globalThis.devicePixelRatio=1;
globalThis.matchMedia=()=>({matches:touchTest,addEventListener(){}});
const data={};globalThis.localStorage={getItem:k=>data[k]??null,setItem:(k,v)=>data[k]=v};
let now=0;Object.defineProperty(globalThis,"performance",{value:{now:()=>now}});
let frames=[];globalThis.requestAnimationFrame=fn=>frames.push(fn);
globalThis.setTimeout=()=>1;globalThis.clearTimeout=empty;globalThis.HTMLInputElement=class{};
const script=fs.readFileSync(path.join(root,"src/main.js"),"utf8").replace('new THREE.WebGLRenderer({ canvas, antialias: true })','({setPixelRatio(){},setSize(){},shadowMap:{},render(){}})')+'\nexport {state,rocket,camera,planets,planetPositions,solarGroup,noseShield,updateNoseShield,findNearbyPlanet,updateMovement,updateCamera,interact,markerObjects,astronaut,returnToRocket,startGame,triggerFinalChallenge,music,stats,updateTelemetry,syncControls};';
for(const f of fs.readdirSync(path.join(root,"src")).filter(f=>f.endsWith(".js"))){
  const filepath=path.join(root,"src",f);let content=f==="main.js"?script:fs.readFileSync(filepath,"utf8");content=content.replaceAll('from "three"','from "../vendor/three.module.js"');fs.writeFileSync(filepath,content);
}
try{
 const t=await import(pathToFileURL(path.join(root,"src/main.js")).href);
 const challenge=await import(pathToFileURL(path.join(root,"src/finalChallenge.js")).href);
 const THREE=await import(pathToFileURL(path.join(root,"vendor/three.module.js")).href);
 const {SUN_RADIUS,ROCKET_RADIUS}=await import(pathToFileURL(path.join(root,"src/navigation.js")).href);

 const tick=(ms=80)=>{now+=ms;const callbacks=frames;frames=[];for(const fn of callbacks)fn(now);};
 const until=(mode,max=180)=>{for(let i=0;i<max&&t.state.mode!==mode;i++)tick();assert.equal(t.state.mode,mode);};
 const key=code=>{for(const fn of windowEvents.keydown||[])fn({code,repeat:false,preventDefault:empty,target:{}});};
 const drag=(x,y)=>{
    for(const fn of get("scene").events.mousedown||[])fn({button:0});
    for(const fn of windowEvents.mousemove||[])fn({buttons:1,movementX:x,movementY:y});
    for(const fn of windowEvents.mouseup||[])fn({});
 };
 const pointer=(id,kind,pointerId,x=50,y=50)=>{for(const cb of get(id).events[kind]||[])cb({pointerId,clientX:x,clientY:y,pointerType:"touch",preventDefault:empty});};
 const direction=()=>t.camera.getWorldDirection(new THREE.Vector3());
 const within=(v,w)=>assert(v.distanceTo(w)<1e-6,`camera direction ${v.toArray()} vs ${w.toArray()}`);

 get("start-btn").click();assert.equal(t.state.mode,"flight");assert(get("modal-card").innerHTML.includes("新手教學"));
 get("tutorial-next").click();get("tutorial-next").click();get("tutorial-next").click();assert(t.stats().tutorialDone);
 assert(get("flight-panel").classList.contains("hidden"));
 assert(!get("nav-toggle").classList.contains("hidden"));
 assert(get("settings-menu").classList.contains("hidden"));
 assert.equal(get("game").classList.contains("touch-device"),touchTest);
 assert.equal(get("touch-controls").classList.contains("hidden"),!touchTest);
 assert(!get("view-toggle").classList.contains("hidden"));
 get("view-toggle").click();assert.equal(t.state.view,"first");get("view-toggle").click();assert.equal(t.state.view,"third");
 if(touchTest){
   const p=t.rocket.position.clone(),yaw=t.rocket.rotation.y;
   pointer("touch-joystick","pointerdown",1,50,0);
   t.updateMovement(.04);const normal=p.distanceTo(t.rocket.position);assert(normal>.4&&normal<.5);
   const q=t.rocket.position.clone();pointer("touch-boost","pointerdown",2);t.updateMovement(.04);assert(q.distanceTo(t.rocket.position)>.8);
   pointer("touch-boost","pointercancel",2);pointer("touch-joystick","pointerup",1);const stopped=t.rocket.position.clone();t.updateMovement(.04);assert(t.rocket.position.equals(stopped));
   pointer("touch-joystick","pointerdown",3,0,50);t.updateMovement(.04);assert(t.rocket.rotation.y>yaw);
   pointer("touch-joystick","lostpointercapture",3);
   const camYaw=t.state.flightCamYaw;pointer("scene","pointerdown",4,50,50);pointer("scene","pointermove",4,110,75);pointer("scene","pointerup",4);assert.notEqual(t.state.flightCamYaw,camYaw);
   get("view-toggle").click();const locked=t.state.flightCamYaw;pointer("scene","pointerdown",5,50,50);pointer("scene","pointermove",5,110,75);pointer("scene","pointerup",5);assert.equal(t.state.flightCamYaw,locked);get("view-toggle").click();
   pointer("touch-joystick","pointerdown",6,50,0);get("nav-toggle").click();assert(get("touch-controls").classList.contains("hidden"));get("nav-toggle").click();
   const stoppedAfterMenu=t.rocket.position.clone();t.updateMovement(.04);assert(t.rocket.position.equals(stoppedAfterMenu));
   t.rocket.position.copy(p);t.rocket.rotation.y=yaw;t.state.flightCamYaw=0;
   console.log("PASS mobile flight joystick, simultaneous boost, cancel, touch camera, view button, navigation stops input");
 }

 get("settings-toggle").click();assert(!get("settings-menu").classList.contains("hidden"));
 for(const cb of get("quality-select").events.change||[])cb({target:{value:"low"}});
 assert.equal(data.spaceExplorerQuality,"low");
 for(const cb of get("quality-select").events.change||[])cb({target:{value:"high"}});
 assert.equal(data.spaceExplorerQuality,"high");
 key("Escape");assert(get("settings-menu").classList.contains("hidden"));
 get("settings-toggle").click();get("help-btn").click();assert(!get("help-modal").classList.contains("hidden"));assert(get("settings-menu").classList.contains("hidden"));key("Escape");
 get("settings-toggle").click();get("pause-btn").click();assert(t.state.paused);const seconds=t.stats().seconds;tick(100);assert.equal(t.stats().seconds,seconds);get("resume-btn").click();assert(!t.state.paused);
 // Sun knowledge is available ONLY in nearby space.
 const startPosition=t.rocket.position.clone();
 t.rocket.position.set(0,0,90);t.updateMovement(.01);assert(get("sun-info-btn").classList.contains("hidden"));
 t.rocket.position.copy(startPosition);t.updateMovement(.01);assert(!get("sun-info-btn").classList.contains("hidden"));
 get("sun-info-btn").click();assert(!get("modal-layer").classList.contains("hidden"));get("close-sun-modal").click();assert(t.state.progress.sunDiscovered);
 if(touchTest){assert(get("radar-content").classList.contains("hidden"));get("radar-toggle").click();}
 get("radar-toggle").click();assert(get("radar-content").classList.contains("hidden"));get("radar-toggle").click();assert(!get("radar-content").classList.contains("hidden"));
 // Shield is genuinely positioned at the rocket nose and contained in the collision sphere.
 t.updateNoseShield();assert(!t.noseShield.visible);assert(t.noseShield.position.equals(t.rocket.position));
 const cap=t.noseShield.userData.cap;assert(cap.material.transparent);assert.equal(cap.material.color.getHex(),0x37adff);
 const v=new THREE.Vector3();t.noseShield.updateMatrixWorld(true);
 for(const child of t.noseShield.children){
   child.geometry.computeBoundingSphere();
   const geometry=child.geometry.attributes.position;
   for(let i=0;i<geometry.count;i++){
     v.fromBufferAttribute(geometry,i).applyMatrix4(child.matrixWorld);
     assert(v.distanceTo(t.rocket.position)<=ROCKET_RADIUS+1e-6);
   }
 }
 drag(115,54);assert.notEqual(t.state.flightCamYaw,0);
 key("KeyV");t.updateCamera();assert.equal(t.state.view,"first");assert(!get("cockpit").classList.contains("hidden"));assert(!t.rocket.visible);assert(!t.noseShield.visible);
 let before=direction();within(before,new THREE.Vector3(Math.cos(t.rocket.rotation.y),0,-Math.sin(t.rocket.rotation.y)));
 const thirdYaw=t.state.flightCamYaw,thirdPitch=t.state.flightCamPitch;drag(212,140);t.updateCamera();
 within(direction(),before);assert.equal(t.state.flightCamYaw,thirdYaw);assert.equal(t.state.flightCamPitch,thirdPitch);
 const previousYaw=t.rocket.rotation.y;
 t.rocket.position.set(0,0,SUN_RADIUS+ROCKET_RADIUS+.10);t.rocket.rotation.y=Math.PI/2;t.state.keys={KeyW:true};
 t.updateMovement(.04);t.updateCamera();t.updateNoseShield();
 assert(t.state.shieldImpactUntil>now);assert(t.noseShield.visible);assert(t.noseShield.userData.cap.material.opacity>.055);assert(get("cockpit").classList.contains("shield-hit"));
 assert(Math.hypot(t.rocket.position.x,t.rocket.position.z)>=SUN_RADIUS+ROCKET_RADIUS+.08-1e-6);
 within(direction(),new THREE.Vector3(0,0,-1));
 t.state.keys={};
 const impactOpacity=t.noseShield.userData.cap.material.opacity;
 t.updateNoseShield(now+325);assert(t.noseShield.visible);assert(t.noseShield.userData.cap.material.opacity<impactOpacity);
 t.updateNoseShield(now+650);assert(!t.noseShield.visible);assert.equal(t.noseShield.userData.cap.material.opacity,0);assert(!get("cockpit").classList.contains("shield-hit"));
 t.rocket.position.copy(startPosition);t.rocket.rotation.y=previousYaw;t.state.shieldImpactUntil=0;t.updateMovement(.01);key("KeyV");t.updateCamera();assert(t.rocket.visible);assert(!t.noseShield.visible);
 console.log("PASS V10.1: invisible idle shield, impact-only activation, fade-out, collision buffer and locked first-person flight camera");
 for(const [pi,planet] of t.planets.entries()){
    assert(get("flight-panel").classList.contains("hidden"));get("nav-toggle").click();assert(!get("flight-panel").classList.contains("hidden"));
    get("destination-list").querySelectorAll("[data-dest]").find(b=>b.dataset.dest===planet.id).click();assert(t.state.currentNavPoints.length>1,planet.id);
    get("nav-toggle").click();assert(get("flight-panel").classList.contains("hidden"));assert(t.state.currentNavPoints.length>1);
    get("nav-toggle").click();get("land-btn").click();until("flight",180);assert.equal(t.findNearbyPlanet()?.id,planet.id);
    assert(get("flight-panel").classList.contains("hidden"));assert(get("land-btn").classList.contains("hidden"));assert(!get("arrival-note").classList.contains("hidden"));
    get("nav-toggle").click();assert(get("land-btn").classList.contains("hidden"));get("nav-toggle").click();
    if(pi===0){
      const arrivalPosition=t.rocket.position.clone();
      t.rocket.position.copy(startPosition);t.updateMovement(.01);
      assert(!get("land-btn").classList.contains("hidden"));assert(!get("land-btn").disabled);assert(t.state.currentNavPoints.length>1);
      t.rocket.position.copy(arrivalPosition);t.updateMovement(.01);
      assert(get("land-btn").classList.contains("hidden"));assert.equal(t.state.currentNavPoints.length,0);
    }
    if(pi===1){key("KeyV");assert.equal(t.state.view,"first");}
    get("approach-land-btn").click();until("explore",100);assert.equal(t.solarGroup.visible,false);assert(get("right-hud").classList.contains("hidden"));assert(get("nav-toggle").classList.contains("hidden"));assert(get("sun-info-btn").classList.contains("hidden"));
    assert(!t.noseShield.visible);
    if(touchTest){
      t.syncControls();assert(!get("touch-controls").classList.contains("hidden"));assert(!get("touch-jump").classList.contains("hidden"));assert(get("touch-boost").classList.contains("hidden"));
      if(pi===0){
        const p=t.astronaut.position.clone();pointer("touch-joystick","pointerdown",11,50,0);t.updateMovement(.04);assert(t.astronaut.position.distanceTo(p)>.2);pointer("touch-joystick","pointerup",11);
        get("touch-jump").click();t.updateMovement(.04);assert(t.astronaut.position.y>0);
        t.astronaut.position.copy(p);t.state.playerVelocityY=0;
        get("view-toggle").click();assert.equal(t.state.view,"first");get("view-toggle").click();assert.equal(t.state.view,"third");
      }
    }
    if(pi===1){t.updateCamera();assert.equal(t.state.view,"first");assert(!t.astronaut.visible);assert(!get("ground-first-hud").classList.contains("hidden"));key("KeyV");assert(t.astronaut.visible);}
    if(pi===0){
      drag(90,40);assert.notEqual(t.state.yaw,0);
      key("KeyV");t.updateCamera();assert.equal(t.state.view,"first");assert(!t.astronaut.visible);assert(!get("ground-first-hud").classList.contains("hidden"));
      within(direction(),new THREE.Vector3(Math.sin(t.state.playerYaw),0,Math.cos(t.state.playerYaw)));
      const eye=t.astronaut.position.clone().add(new THREE.Vector3(0,1.64,0));assert(t.camera.position.distanceTo(eye)<1e-6);
      const cameraDir=direction(),yaw=t.state.yaw,pitch=t.state.pitch;drag(210,125);t.updateCamera();within(direction(),cameraDir);assert.equal(t.state.yaw,yaw);assert.equal(t.state.pitch,pitch);
      t.state.keys={KeyA:true};t.updateMovement(.04);t.state.keys={};t.updateCamera();within(direction(),new THREE.Vector3(Math.sin(t.state.playerYaw),0,Math.cos(t.state.playerYaw)));
      // Read a real knowledge station while in first person, then return to third person.
      t.astronaut.position.copy(t.markerObjects[0].position);t.astronaut.position.y=0;t.updateMovement(.01);t.interact();assert.equal(t.state.mode,"knowledge");get("fact-done").click();assert.equal(t.state.mode,"explore");t.updateCamera();assert(!t.astronaut.visible);
      key("KeyV");t.updateCamera();assert(t.astronaut.visible);assert(get("ground-first-hud").classList.contains("hidden"));
      console.log("PASS V10 ground first-person eye position, mouse lock, turning, knowledge interaction and restored third person");
    }
    assert(get("surface-profile").textContent.length>10);assert(t.music.track.includes("surface-journey"));
    assert.equal(get("return-btn").disabled,true);
    for(let i=0;i<3;i++){
      t.astronaut.position.copy(t.markerObjects[i].position);t.astronaut.position.y=0;t.updateMovement(.01);t.syncControls();if(touchTest){assert(!get("touch-read").disabled);get("touch-read").click();}else t.interact();assert.equal(t.state.mode,"knowledge");assert(get("touch-controls").classList.contains("hidden"));assert(get("modal-card").innerHTML.includes('id="fact-visual"'));
      get("fact-done").click();assert.equal(t.state.progress[planet.id].facts.length,i+1);
    }
    get("quiz-start-btn").click();assert.equal(t.state.mode,"quiz");
    for(let i=0;i<3;i++){
      const answer=planet.facts[i].answer;
      if(i===0){get("modal-card").querySelectorAll("[data-answer]")[(answer+1)%4].click();get("quiz-confirm").click();assert.equal(t.state.quizFeedback,"wrong");assert(get("quiz-feedback").innerHTML.includes("提示"));get("quiz-confirm").click();}
      get("modal-card").querySelectorAll("[data-answer]")[answer].click();get("quiz-confirm").click();assert.equal(t.state.quizFeedback,"correct");get("quiz-confirm").click();
    }
    assert.equal(t.state.mode,"explore");assert.equal(t.state.progress[planet.id].quiz,true);
    assert.equal(t.state.progress.missionStats.firstAnswers[planet.id+":0"],false);
    assert(get("navigation-progress").textContent.includes(`${pi+1} / 8`));
    // The final event must not start on the surface.
    assert(!t.triggerFinalChallenge());get("return-btn").click();assert.equal(t.state.mode,"landing");
    until(pi===7?"final":"flight",80);assert(t.solarGroup.visible);
    console.log("PASS",planet.name,"safe route, landing, scenery, all diagrams, hints, quiz, takeoff");
 }
 assert(t.music.track.includes("mission-control"));get("final-start").click();
 for(let i=0;i<3;i++){
    const answer=challenge.finalQuestions[i].answer;
    get("modal-card").querySelectorAll("[data-answer]")[i===1?(answer+1)%4:answer].click();get("final-confirm").click();
    assert.equal(t.state.progress.finalChallenge.answers.length,i+1);
    get("final-next").click();
 }
 assert(get("modal-card").innerHTML.includes("星際領航員"));
 get("certificate-name").value="小小探索員";
 for(const cb of get("certificate-name").events.input||[])cb({target:get("certificate-name")});
 assert.equal(t.state.progress.explorerName,"小小探索員");
 get("download-certificate").click();assert.equal(downloaded[0],"星際探險證書.png");
 get("final-handbook").click();assert(get("handbook-content").innerHTML.includes("星際領航員"));assert(get("handbook-content").innerHTML.includes("67%"));assert(get("handbook-content").innerHTML.includes("review-neptune-2"));
 assert.equal(get("handbook-name").value,"小小探索員");
 assert(get("comparison-chart").innerHTML.includes("142,984"));
 for(const cb of get("comparison-metric").events.change||[])cb({target:{value:"temperature"}});
 assert(get("comparison-chart").innerHTML.includes("464"));
 assert(get("comparison-chart").innerHTML.includes("-200"));
 get("handbook-certificate").click();assert.equal(downloaded.length,2);
 get("close-handbook").click();assert.equal(t.state.mode,"flight");
 assert(!t.triggerFinalChallenge());
 get("settings-toggle").click();get("pause-btn").click();get("reset-request").click();get("reset-cancel").click();assert.equal(t.state.progress.neptune.quiz,true);
 get("reset-request").click();get("reset-confirm").click();assert.equal(t.state.mode,"menu");assert.equal(get("planet-counter").textContent,"探索進度 0 / 8");
 assert.equal(Object.keys(JSON.parse(data.spaceExplorerProgress_v5).missionStats.firstAnswers).length,0);
 console.log("PASS V9 collapsible navigation, settings/Escape, proximity sun knowledge, single landing action, route restoration; all eight planets, final award, certificate, handbook, reset");
}catch(e){console.error(e);process.exitCode=1;}finally{fs.rmSync(root,{recursive:true,force:true});}
