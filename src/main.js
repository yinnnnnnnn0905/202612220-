import * as THREE from "three";
import { planets, sunInfo } from "./planetData.js";
import { ROCKET_RADIUS, SUN_RADIUS, bodyRadius, safeSegment, planarPath, stopBeforeCollision, cameraFraction } from "./navigation.js";
import { SpaceAudio } from "./audio.js";
import { SpaceMusic } from "./music.js";
import { finalQuestions, finalAwards, normalizedFinal, recordFinalAnswer, finalResult, eligibleForFinal } from "./finalChallenge.js";
import { planetTexture, groundTexture, makeAtmosphere } from "./visuals.js";
import { drawFactDiagram, factHint } from "./learning.js";
import { surfaceProfiles, decorateSurface, makeEffects } from "./scenery.js";
import { missionStats, countFirstAnswers, rememberFirst, formatDuration } from "./missionStats.js";
import { drawMap, makeCertificate } from "./flightHud.js";
import {isTouchDevice,combinedInput,createTouchControls} from "./touchControls.js";
import { comparisonMetrics, comparisonRows, cleanExplorerName, achievementList, qualityProfiles } from "./expedition.js";

const $ = (id) => document.getElementById(id);
const canvas = $("scene");
const game=$("game");
let touchDevice=isTouchDevice();
game.classList.toggle("touch-device",touchDevice);
const viewportSize=()=>({width:Math.max(1,game.clientWidth||innerWidth),height:Math.max(1,game.clientHeight||innerHeight)});
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070c1e);
scene.fog = new THREE.FogExp2(0x070c1e, 0.0018);

const initialSize=viewportSize();
const camera = new THREE.PerspectiveCamera(touchDevice&&initialSize.width<initialSize.height?76:62, initialSize.width / initialSize.height, 0.08, 600);
camera.position.set(0,26,56); camera.lookAt(0,0,0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
let quality=touchDevice?"low":"medium";
try{const saved=localStorage.getItem("spaceExplorerQuality");if(saved&&Object.hasOwn(qualityProfiles,saved))quality=saved;}catch{}
function applyQuality(value){
  if(!Object.hasOwn(qualityProfiles,value))return;
  quality=value;const q=qualityProfiles[value];
  renderer.setPixelRatio(Math.min(devicePixelRatio,q.ratio));
  resizeScene();renderer.shadowMap.enabled=q.shadows;
  try{localStorage.setItem("spaceExplorerQuality",value);}catch{}
}
renderer.setPixelRatio(Math.min(devicePixelRatio, qualityProfiles[quality].ratio));
renderer.setSize(initialSize.width,initialSize.height,false);
renderer.shadowMap.enabled = qualityProfiles[quality].shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

// 光源設定
scene.add(new THREE.HemisphereLight(0xb8d2ff, 0x1b1d36, 1.35));
const sunPointLight = new THREE.PointLight(0xffe6b8, 3.2, 260, 0.35);
sunPointLight.position.set(0, 0, 0);
scene.add(sunPointLight);

const surfaceDirLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
surfaceDirLight.position.set(12, 22, 10);
surfaceDirLight.castShadow = true;
surfaceDirLight.shadow.mapSize.set(1024, 1024);
Object.assign(surfaceDirLight.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:65});
surfaceDirLight.shadow.normalBias=.025;
scene.add(surfaceDirLight);

const PLANET_PLANE_Y = 0;

const state = {
  mode: "menu", // menu | flight | landing | explore | knowledge | quiz | final
  target: null,
  current: null,
  view: "third", // third | first；太空飛行與地表探索共用
  shieldImpactUntil: 0,
  selectedFact: null,
  quizIndex: 0,
  selectedAnswer: null,
  quizFeedback: null,
  finalSelection: null,
  paused:false, tutorialOpen:false, speed:0, navOpen:false,
  sound: true,
  keys: {},
  // 飛行鏡頭軌道角（滑鼠拖曳旋轉）
  flightCamYaw: 0,
  flightCamPitch: 0.36,
  // 地表探索角色與鏡頭角
  playerYaw: 0,
  yaw: 0,
  pitch: 0.25,
  dragging: false,
  navigating: false,
  arrivedAtTarget: false,
  approachedPlanetId: null,
  progress: loadProgress(),
  nearby: null,
  messageTimer: null,
  playerVelocityY: 0,
  currentNavPoints: [], cinematic: false, landingFocus: null, walkPhase: 0, engineLevel: 0
};

function loadProgress() {
  try {
    const value=JSON.parse(localStorage.getItem("spaceExplorerProgress_v5"));
    return value && typeof value==="object"&&!Array.isArray(value)?value:{};
  } catch {
    return {};
  }
}
function saveProgress() {
  try { localStorage.setItem("spaceExplorerProgress_v5", JSON.stringify(state.progress)); }
  catch { /* 無法寫入儲存空間時，仍保留本次遊戲的記錄。 */ }
}
function explorerName(){return cleanExplorerName(state.progress.explorerName);}
function bindName(id,refresh=()=>{}){
  const input=$(id);input.value=explorerName();
  input.addEventListener("input",e=>{state.progress.explorerName=cleanExplorerName(e.target.value);saveProgress();refresh();});
}
function stats(){return state.progress.missionStats ||= missionStats(state.progress);}
state.progress.missionStats=missionStats(state.progress);
function collectedFacts(){return planets.reduce((sum,p)=>sum+(state.progress[p.id]?.facts?.length||0),0);}
function planetProgress(id) {
  if (!state.progress[id]) state.progress[id] = { facts: [], quiz: false };
  return state.progress[id];
}
function completedCount() {
  return planets.filter((p) => state.progress[p.id]?.quiz).length;
}
function factDone(id, index) {
  return planetProgress(id).facts.includes(index);
}

// 完整 Web Audio 音效系統。
const audio = new SpaceAudio();
const tracks = Object.fromEntries(["space-voyage","surface-journey","mission-control"].map(name=>[name,new URL(`../assets/${name}.ogg`,import.meta.url).href]));
const music = new SpaceMusic(tracks["space-voyage"], musicUI);
function musicForMode(mode){const name=["explore","knowledge","quiz"].includes(mode)?"surface-journey":mode==="final"?"mission-control":"space-voyage";music.setTrack(tracks[name]);}

function musicUI(){
  const btn=$("music-btn");
  btn.textContent=music.enabled?"🎵 音樂":"♪ 音樂關";
  btn.setAttribute("aria-pressed", String(music.enabled));
  btn.title=music.failed?"背景音樂載入失敗，請確認 assets 資料夾":music.blocked?"請點擊網頁啟用背景音樂":"背景音樂開關";
  $("music-volume").value=Math.round(music.volume*100);
  $("music-volume-value").textContent=Math.round(music.volume*100)+"%";
}
state.sound = audio.enabled;
const playTone = (...args) => audio.tone(...args);
for (const type of ["pointerdown","keydown"]) window.addEventListener(type,()=>audio.unlock(),{once:true});
function audioUI(){
  $("sound-btn").textContent=audio.enabled?"🔊 音效":"🔇 靜音";
  $("sound-btn").setAttribute("aria-pressed",String(audio.enabled));
  $("volume-control").value=Math.round(audio.volume*100);
  $("volume-value").textContent=Math.round(audio.volume*100)+"%";
}
function uiBlocked(){
  return ["modal-layer","help-modal","handbook","pause-modal","settings-menu"].some(id=>!$(id).classList.contains("hidden"));
}

// 觸控控制器：只有偵測到觸控主要輸入的行動裝置才顯示。桌面仍用鍵盤與滑鼠。
const mobileMovement=()=>touchDevice&&!state.paused&&!document.hidden&&!uiBlocked()&&!state.navOpen&&["flight","explore"].includes(state.mode);
const touchControls=createTouchControls({
  stick:$("touch-joystick"),knob:$("touch-knob"),boost:$("touch-boost"),jump:$("touch-jump"),read:$("touch-read"),
  enabled:mobileMovement,canBoost:()=>state.mode==="flight",canJump:()=>state.mode==="explore",onRead:()=>{if(state.mode==="explore")interact();}
});
let touchCameraPointer=null;
function resetTouchCamera(){
  const id=touchCameraPointer;touchCameraPointer=null;
  try{if(id!==null&&canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id);}catch{}
}
function resetTouch(){touchControls.reset();resetTouchCamera();}
function syncControls(){
  const movable=["flight","explore"].includes(state.mode)&&!state.paused&&!uiBlocked()&&!document.hidden;
  $("view-toggle").classList.toggle("hidden",!movable);
  const label=state.view==="first"?"第一人稱":"第三人稱";
  if($("view-toggle-label").textContent!==label)$("view-toggle-label").textContent=label;
  $("view-toggle").setAttribute("aria-pressed",String(state.view==="first"));
  $("view-toggle").setAttribute("aria-label",state.view==="first"?"目前第一人稱，切換至第三人稱":"目前第三人稱，切換至第一人稱");
  const active=mobileMovement();
  $("touch-controls").classList.toggle("hidden",!active);
  $("touch-boost").classList.toggle("hidden",state.mode!=="flight");
  $("touch-jump").classList.toggle("hidden",state.mode!=="explore");
  $("touch-read").classList.toggle("hidden",state.mode!=="explore");
  const readDisabled=state.nearby===null||state.mode!=="explore";
  if($("touch-read").disabled!==readDisabled)$("touch-read").disabled=readDisabled;
  if(!active)resetTouch();
}
function updateDevice(){
  const detected=isTouchDevice();
  if(detected!==touchDevice){touchDevice=detected;game.classList.toggle("touch-device",touchDevice);}
  if(touchDevice)resetTouch();
  resizeScene();syncControls();
}
function resizeScene(){
  const size=viewportSize();camera.aspect=size.width/size.height;
  camera.fov=touchDevice&&size.width<size.height?76:62;
  camera.updateProjectionMatrix();renderer.setSize(size.width,size.height,false);
}
if(touchDevice){$("radar-content").classList.add("hidden");$("radar-toggle").textContent="展開";$("radar-toggle").setAttribute("aria-expanded","false");}
// 星空背景
const starGeometry = new THREE.BufferGeometry();
const starPositions = [];
for (let i = 0; i < 2400; i++) {
  starPositions.push(
    (Math.random() - 0.5) * 360,
    (Math.random() - 0.5) * 240,
    (Math.random() - 0.5) * 360
  );
}
starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
const stars = new THREE.Points(
  starGeometry,
  new THREE.PointsMaterial({ color: 0xd2e2ff, size: 0.19, opacity:.86, transparent:true, depthWrite:false })
);
scene.add(stars);
const farStars=new THREE.BufferGeometry(),farPos=[];
for(let i=0;i<1700;i++){const a=Math.random()*Math.PI*2,z=Math.random()*2-1,r=Math.sqrt(1-z*z)*200;farPos.push(Math.cos(a)*r,z*200,Math.sin(a)*r);}
farStars.setAttribute("position",new THREE.Float32BufferAttribute(farPos,3));
scene.add(new THREE.Points(farStars,new THREE.PointsMaterial({color:0x829dcc,size:.12,transparent:true,opacity:.65,depthWrite:false})));

// 程序化行星紋理產生器，讓八大行星外觀清楚有層次
const textureCache=new Map();
function createPlanetTexture(planet) {
  if(!textureCache.has(planet.id)) textureCache.set(planet.id,planetTexture(planet));
  return textureCache.get(planet.id);
}

function makeLabelSprite(text) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(9, 18, 44, 0.78)";
  ctx.beginPath();
  ctx.roundRect(16, 10, 224, 44, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(155, 200, 255, 0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#eef5ff";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 33, 208);

  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite:false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.4, 1.35, 1);
  return sprite;
}

const solarGroup = new THREE.Group();
scene.add(solarGroup);
const planetMeshes = new Map();
const planetPositions = new Map();
let navigationRoute = null;
let routeTargetRing = null;

function createSolarSystem() {
  // 太陽固定於座標原點 (0, 0, 0)
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_RADIUS, 36, 28),
    new THREE.MeshBasicMaterial({ map:createPlanetTexture({id:"sun",color:0xffd065,secondaryColor:0xe87820,type:"giant"}), color:0xffe5ba })
  );
  sun.position.set(0, PLANET_PLANE_Y, 0);
  solarGroup.add(sun);

  const glowInner = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_RADIUS + 0.65, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0xff9f2e, transparent: true, opacity: 0.10, depthWrite:false })
  );
  glowInner.position.set(0, PLANET_PLANE_Y, 0);
  solarGroup.add(glowInner);

  const glowOuter = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_RADIUS + 1.45, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.035, depthWrite:false })
  );
  glowOuter.position.set(0, PLANET_PLANE_Y, 0);
  solarGroup.add(glowOuter);

  const sunLabel = makeLabelSprite("☀️ 太陽");
  sunLabel.position.set(0, SUN_RADIUS + 2.0, 0);
  solarGroup.add(sunLabel);

  // 八大行星全部嚴格位於 Y = 0 水平平面（XZ 平面）
  planets.forEach((p, i) => {
    const angle = typeof p.angle === "number" ? p.angle : (i * Math.PI * 2) / 8;
    const pos = new THREE.Vector3(
      Math.cos(angle) * p.distance,
      PLANET_PLANE_Y,
      Math.sin(angle) * p.distance
    );
    planetPositions.set(p.id, pos);

    const mat = new THREE.MeshStandardMaterial({
      map: createPlanetTexture(p),
      roughness: 0.82,
      metalness: 0.05
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.size, 36, 26), mat);
    mesh.position.copy(pos);
    mesh.userData.planetId = p.id;
    if (p.id === "uranus") mesh.rotation.z = Math.PI * 0.48; // 天王星側躺自轉軸
    solarGroup.add(mesh);
    if(p.id!=="mercury") mesh.add(makeAtmosphere(p.size,p.color));

    if (p.id === "saturn") {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(p.size * 1.32, p.size * 2.15, 72),
        new THREE.MeshStandardMaterial({
          color: 0xe3cf9f,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
          roughness: 0.7
        })
      );
      ring.rotation.x = -Math.PI / 2.35;
      mesh.add(ring);
      for(const [a,b,tint] of [[1.42,1.53,0x9f855d],[1.74,1.81,0x6f624f],[2.03,2.13,0xe7d7ab]]){
        const band=new THREE.Mesh(new THREE.RingGeometry(p.size*a,p.size*b,96),new THREE.MeshBasicMaterial({color:tint,side:THREE.DoubleSide,transparent:true,opacity:.64,depthWrite:false}));
        band.rotation.x=ring.rotation.x;band.position.y=.012;mesh.add(band);
      }
    }

    const label = makeLabelSprite(`${p.emoji} ${p.name}`);
    label.position.set(pos.x, PLANET_PLANE_Y + p.size + 1.55, pos.z);
    solarGroup.add(label);

    planetMeshes.set(p.id, mesh);

    // 軌道圓環位於 Y = 0 平面
    const orbit = new THREE.Mesh(
      new THREE.RingGeometry(p.distance - 0.04, p.distance + 0.04, 160),
      new THREE.MeshBasicMaterial({
        color: 0x566b99,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.32
      })
    );
    orbit.rotation.x = -Math.PI / 2;
    orbit.position.y = PLANET_PLANE_Y;
    solarGroup.add(orbit);
  });
}
createSolarSystem();

function makeRocket() {
  const group = new THREE.Group();
  // 機頭朝 +X 方向（當 yaw = 0 時沿 +X 前進）
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.6, 2.4, 18),
    new THREE.MeshStandardMaterial({ color: 0xf1f5ff, metalness: 0.32, roughness: 0.3 })
  );
  body.rotation.z = Math.PI / 2;
  body.castShadow = true;
  group.add(body);

  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.51, 0.54, 0.45, 18),
    new THREE.MeshStandardMaterial({ color: 0x4b8ef5, roughness: 0.4 })
  );
  stripe.rotation.z = Math.PI / 2;
  stripe.position.x = 0.55;
  group.add(stripe);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 0.95, 18),
    new THREE.MeshStandardMaterial({ color: 0xff6b5b, metalness: 0.2 })
  );
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 1.66;
  group.add(nose);

  const windowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a487a, metalness: 0.75, roughness: 0.12 })
  );
  windowMesh.position.set(0.25, 0.34, 0);
  group.add(windowMesh);

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.12, 0.72),
      new THREE.MeshStandardMaterial({ color: 0xff6b5b })
    );
    fin.position.set(-0.82, 0, side * 0.55);
    group.add(fin);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.25, 14),
    new THREE.MeshBasicMaterial({ color: 0xffa43b })
  );
  flame.rotation.z = Math.PI / 2;
  flame.position.x = -1.75;
  group.add(flame);
  group.userData.flame = flame;

  const hullTrim = new THREE.MeshStandardMaterial({color:0x314b72,metalness:.55,roughness:.3});
  const engineNozzle=new THREE.Mesh(new THREE.CylinderGeometry(.43,.58,.45,24),hullTrim);
  engineNozzle.rotation.z=Math.PI/2;engineNozzle.position.x=-1.24;group.add(engineNozzle);
  const port=new THREE.Mesh(new THREE.TorusGeometry(.25,.055,10,24),new THREE.MeshStandardMaterial({color:0xc8eaff,metalness:.4,roughness:.25}));
  port.rotation.x=Math.PI/2;port.position.set(.25,.475,0);group.add(port);
  for(const side of [-1,1]){
    const light=new THREE.Mesh(new THREE.SphereGeometry(.095,10,8),new THREE.MeshBasicMaterial({color:side===-1?0x5debd3:0xffa37e}));
    light.position.set(-.85,.10,side*.91);group.add(light);
  }
  const flameCore=new THREE.Mesh(new THREE.ConeGeometry(.16,.92,12),new THREE.MeshBasicMaterial({color:0xffe8aa}));
  flameCore.rotation.z=Math.PI/2;flameCore.position.x=-.18;flame.add(flameCore);
  // 觀察窗外圈、機身金屬分段、起落支架。
  for(const x of [-.66,.90]){
    const collar=new THREE.Mesh(new THREE.TorusGeometry(x<0?.565:.47,.034,8,32),hullTrim);collar.rotation.y=Math.PI/2;collar.position.x=x;group.add(collar);
  }
  for(const side of [-1,1]){const panel=new THREE.Mesh(new THREE.BoxGeometry(.55,.13,.09),new THREE.MeshStandardMaterial({color:0x7eb9e9,metalness:.4,roughness:.35}));panel.position.set(-.14,.35,side*.43);group.add(panel);}
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3;const strut=new THREE.Mesh(new THREE.BoxGeometry(.48,.075,.075),hullTrim);strut.position.set(-1.18,Math.cos(a)*.52,Math.sin(a)*.52);strut.rotation.x=a;group.add(strut);}
  group.traverse(o=>{if(o.isMesh&&o!==flame&&o!==flameCore)o.castShadow=true;});
  scene.add(group);
  return group;
}
// 透明藍色圓形護盾：位置沿火箭機頭 +X 軸，獨立於機身可見性，
// 因此第一人稱仍可看見半透明護盾。所有幾何皆位於現有安全碰撞半徑內。
function makeNoseShield(){
  const group=new THREE.Group();
  group.name="RocketNoseShield";
  const capGeometry=new THREE.SphereGeometry(1,48,24,0,Math.PI*2,0,Math.PI/2);
  capGeometry.scale(.98,.38,.98);
  const cap=new THREE.Mesh(capGeometry,new THREE.MeshBasicMaterial({
    color:0x37adff,transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false,
    blending:THREE.NormalBlending
  }));
  cap.rotation.z=-Math.PI/2;cap.position.x=2.20;
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.98,.026,10,72),new THREE.MeshBasicMaterial({
    color:0x8edcff,transparent:true,opacity:.68,depthWrite:false,blending:THREE.AdditiveBlending
  }));
  rim.rotation.y=Math.PI/2;rim.position.x=2.20;
  const inner=new THREE.Mesh(new THREE.TorusGeometry(.89,.009,8,64),new THREE.MeshBasicMaterial({
    color:0x4bafff,transparent:true,opacity:.29,depthWrite:false,blending:THREE.AdditiveBlending
  }));
  inner.rotation.y=Math.PI/2;inner.position.x=2.27;
  const pulse=new THREE.Mesh(new THREE.TorusGeometry(1.02,.018,8,64),new THREE.MeshBasicMaterial({
    color:0xb9f0ff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending
  }));
  pulse.rotation.y=Math.PI/2;pulse.position.x=2.20;
  group.add(cap,rim,inner,pulse);
  group.userData={cap,rim,inner,pulse};group.visible=false;scene.add(group);
  return group;
}
const rocket = makeRocket();
const noseShield=makeNoseShield();
const effects = makeEffects(scene);
rocket.position.set(0, PLANET_PLANE_Y, 9);

function makeAstronaut() {
  const g = new THREE.Group();
  const suit = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.36, 0.78, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.5 })
  );
  suit.position.y = 0.88;
  g.add(suit);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x99dcff, metalness: 0.3, roughness: 0.15 })
  );
  helmet.position.y = 1.64;
  g.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e4072, metalness: 0.8, roughness: 0.1 })
  );
  visor.position.set(0, 1.64, 0.16);
  g.add(visor);

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.64, 0.25),
    new THREE.MeshStandardMaterial({ color: 0x5c78a8 })
  );
  pack.position.set(0, 0.95, -0.36);
  g.add(pack);

  const fabric=new THREE.MeshStandardMaterial({color:0xe1ecff,roughness:.65});
  const boots=new THREE.MeshStandardMaterial({color:0x3b5477,roughness:.65});
  const limbs=[];
  for(const side of [-1,1]){
    const leg=new THREE.Group();leg.position.set(side*.20,.65,0);
    const calf=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.32,4,10),fabric);calf.position.y=-.26;
    const boot=new THREE.Mesh(new THREE.BoxGeometry(.29,.19,.39),boots);boot.position.set(0,-.55,.06);
    leg.add(calf,boot);g.add(leg);
    const arm=new THREE.Group();arm.position.set(side*.43,1.25,0);
    const sleeve=new THREE.Mesh(new THREE.CapsuleGeometry(.13,.37,4,10),fabric);sleeve.position.y=-.26;
    const glove=new THREE.Mesh(new THREE.SphereGeometry(.14,12,10),boots);glove.position.y=-.52;
    arm.add(sleeve,glove);arm.rotation.z=side*.13;g.add(arm);limbs.push({leg,arm,side});
  }
  const controls=new THREE.Mesh(new THREE.BoxGeometry(.34,.20,.08),new THREE.MeshStandardMaterial({color:0x789ec8}));controls.position.set(0,1.08,.35);g.add(controls);
  const collar=new THREE.Mesh(new THREE.TorusGeometry(.30,.045,8,28),new THREE.MeshStandardMaterial({color:0x7b90ae,metalness:.5}));collar.rotation.x=Math.PI/2;collar.position.y=1.39;g.add(collar);
  const helmetTrim=new THREE.Mesh(new THREE.TorusGeometry(.275,.033,8,32),new THREE.MeshStandardMaterial({color:0xe1edf5,metalness:.5}));helmetTrim.position.set(0,1.64,.32);g.add(helmetTrim);
  for(let i=0;i<3;i++){const indicator=new THREE.Mesh(new THREE.BoxGeometry(.065,.045,.045),new THREE.MeshBasicMaterial({color:[0x82f3ce,0x84ccff,0xf4c67b][i]}));indicator.position.set((i-1)*.09,1.08,.408);g.add(indicator);}
  g.userData.limbs=limbs;
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}
const astronaut = makeAstronaut();
scene.add(astronaut);
astronaut.visible = false;

// =========================================================================
// 同平面安全導航演算法（2D XZ 平面可見圖 + Dijkstra 最短無碰撞路徑）
// 保證所有航線點皆位於 Y = 0 平面，且每條線段都經過嚴格圓形障礙物碰撞檢測
// =========================================================================
function spaceBodies(){
  return [{id:"sun",name:"太陽",x:0,y:0,z:0,radius:SUN_RADIUS},...planets.map(p=>({
    id:p.id,name:p.name,x:planetPositions.get(p.id).x,y:0,z:planetPositions.get(p.id).z,radius:bodyRadius(p)
  }))];
}
function getSpaceObstacles(){return spaceBodies().map(o=>({...o,radius:o.radius+ROCKET_RADIUS+.08}));}
function computeSafePlanarPath(planet){
  const start={x:rocket.position.x,z:rocket.position.z},center=planetPositions.get(planet.id);
  const obstacles=getSpaceObstacles();
  const angle=Math.atan2(start.z-center.z,start.x-center.x);
  const standOff=bodyRadius(planet)+ROCKET_RADIUS+1.35;
  for(let k=0;k<24;k++){
    const a=angle+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12;
    const goal={x:center.x+Math.cos(a)*standOff,z:center.z+Math.sin(a)*standOff};
    if(!safeSegment(goal,goal,obstacles))continue;
    const path=planarPath(start,goal,obstacles);
    if(path)return path.map(p=>new THREE.Vector3(p.x,PLANET_PLANE_Y,p.z));
  }
  return [];
}

function clearNavigationRoute() {
  if (navigationRoute) {
    solarGroup.remove(navigationRoute);
    navigationRoute.geometry.dispose();
    navigationRoute.material.dispose();
    navigationRoute = null;
  }
  if (routeTargetRing) {
    solarGroup.remove(routeTargetRing);
    routeTargetRing.geometry.dispose();
    routeTargetRing.material.dispose();
    routeTargetRing = null;
  }
  state.currentNavPoints = [];
}

function drawNavigationRoute(planet) {
  clearNavigationRoute();
  if (!planet || state.mode !== "flight") return;

  const points = computeSafePlanarPath(planet);
  state.currentNavPoints = points;
  if(points.length<2){
    $("flight-status").textContent="找不到安全航線";
    $("land-btn").disabled=true;
    return;
  }
  $("land-btn").disabled=false;
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineDashedMaterial({
    color: 0x7de8ff,
    dashSize: 1.25,
    gapSize: 0.65,
    transparent: true,
    opacity: 0.96
  });
  navigationRoute = new THREE.Line(geometry, material);
  navigationRoute.computeLineDistances();
  navigationRoute.renderOrder = 6;
  solarGroup.add(navigationRoute);

  // 目的地軌道提示圈（同樣位於 Y = 0 平面）
  const pPos = planetPositions.get(planet.id);
  routeTargetRing = new THREE.Mesh(
    new THREE.RingGeometry(bodyRadius(planet) + 3.2, bodyRadius(planet) + 3.35, 96),
    new THREE.MeshBasicMaterial({
      color: 0x7de8ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72
    })
  );
  routeTargetRing.rotation.x = -Math.PI / 2;
  routeTargetRing.position.set(pPos.x, PLANET_PLANE_Y + 0.02, pPos.z);
  solarGroup.add(routeTargetRing);
}

function pointAlongPolyline(points, progress) {
  const lengths = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = points[i].distanceTo(points[i + 1]);
    lengths.push(len);
    total += len;
  }
  if (total < 1e-5) return points[points.length - 1].clone();
  let remaining = THREE.MathUtils.clamp(progress, 0, 1) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const ratio = lengths[i] ? remaining / lengths[i] : 0;
      const pt = points[i].clone().lerp(points[i + 1], ratio);
      pt.y = PLANET_PLANE_Y;
      return pt;
    }
    remaining -= lengths[i];
  }
  return points[points.length - 1].clone();
}

// 手動移動採連續線段檢查；導覽與碰撞共用機體半徑。
function checkRocketCollision(position){
  const hit=getSpaceObstacles().find(o=>Math.hypot(position.x-o.x,position.z-o.z)<o.radius-1e-7);
  return {hit:!!hit,name:hit?.name};
}

// 檢查火箭是否接近某顆星球（觸發接近介紹面板）
function findNearbyPlanet() {
  let closest = null;
  let minEdgeDist = Infinity;
  for (const p of planets) {
    const center = planetPositions.get(p.id);
    const edgeDist = Math.hypot(rocket.position.x - center.x, rocket.position.z - center.z) - bodyRadius(p);
    if (edgeDist <= 5.6 && edgeDist < minEdgeDist) {
      minEdgeDist = edgeDist;
      closest = p;
    }
  }
  return closest;
}

function updateApproachPanel(planet) {
  const card = $("planet-approach-card");
  if (!planet || state.mode !== "flight") {
    card.classList.add("hidden");
    state.approachedPlanetId = null;
    return;
  }

  if(state.approachedPlanetId === planet.id && !card.classList.contains("hidden")) return;
  state.approachedPlanetId=planet.id;
  audio.cue("near");

  const done = !!state.progress[planet.id]?.quiz;
  $("approach-emoji").textContent = planet.emoji;
  $("approach-name").textContent = `${planet.name}（${planet.en}）`;
  $("approach-intro").textContent = planet.intro;
  $("approach-meta").innerHTML = `
    <span class="meta-tag">${planet.categoryLabel}</span>
    <span class="meta-tag">${planet.distanceLabel}</span>
    <span class="meta-tag">${done ? "✓ 已完成探索" : "尚未完成探索"}</span>
  `;
  $("approach-land-btn").textContent = planet.type==="giant"?`🛬 停靠${planet.name}研究站`:`🛬 登陸${planet.name}`;
  card.classList.remove("hidden");
}

// =========================================================================
// 星球探索地表與高空研究基地建置（含碰撞障礙物陣列）
// =========================================================================
let surfaceGroup = null;
let markerObjects = [];
let airyObjects=[];
let surfaceObstacles = []; // { x, z, radius } 避免太空人穿過建築與地形物件

function clearSurface() {
  if (surfaceGroup) {
    scene.remove(surfaceGroup);
    surfaceGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else { if(o.material.map&&!Array.from(textureCache.values()).includes(o.material.map))o.material.map.dispose(); o.material.dispose(); }
      }
    });
  }
  surfaceGroup = new THREE.Group();
  scene.add(surfaceGroup);
  markerObjects = [];
  airyObjects=[];effects.clearPrints();
  surfaceObstacles = [];
}

function createMarker(index, position, fact, done) {
  const group = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.45, 1),
    new THREE.MeshStandardMaterial({
      color: done ? 0x58e2ac : 0x8be9ff,
      emissive: done ? 0x1b9a73 : 0x268dff,
      emissiveIntensity: 1.7,
      roughness: 0.25
    })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.06, 10, 32),
    new THREE.MeshBasicMaterial({ color: done ? 0x6ef2bf : 0x9eeaff })
  );
  ring.rotation.x = Math.PI / 2;

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.16, 1.8, 10),
    new THREE.MeshBasicMaterial({
      color: done ? 0x58e2ac : 0x61caff,
      transparent: true,
      opacity: 0.32
    })
  );
  beam.position.y = -0.8;

  const label = makeLabelSprite(`${done ? "✓" : "💡"} ${fact.title}`);
  label.position.set(0, 1.15, 0);
  label.scale.set(3.8, 0.95, 1);

  const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(.74,.92,.18,24),new THREE.MeshStandardMaterial({color:0x344e71,metalness:.5,roughness:.45}));
  pedestal.position.y=-1.22;
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.82,.045,8,48),new THREE.MeshBasicMaterial({color:done?0x5de0b1:0x69ddff}));
  halo.rotation.x=Math.PI/2;halo.position.y=-1.10;
  const stand=new THREE.Mesh(new THREE.CylinderGeometry(.55,.76,.62,12),new THREE.MeshStandardMaterial({color:0x395872,metalness:.45,roughness:.4}));stand.position.y=-1.03;group.add(stand);
  const screen=new THREE.Mesh(new THREE.BoxGeometry(.55,.34,.055),new THREE.MeshBasicMaterial({color:0x73cddd,transparent:true,opacity:.84}));screen.rotation.x=-.35;screen.position.set(0,-.68,.53);group.add(screen);
  group.add(orb,ring,beam,label,pedestal,halo);group.userData.orb=orb;group.userData.label=label;group.userData.halo=halo;
  group.position.copy(position);
  if (done) orb.scale.setScalar(0.8);
  group.userData.factIndex = index;
  surfaceGroup.add(group);
  markerObjects.push(group);
}

function createSurface(planet) {
  clearSurface();
  surfaceGroup.visible = true;
  solarGroup.visible = false;

  const isGiant = planet.type === "giant";
  const skyColors={mercury:0x101622,venus:0x4c352c,earth:0x476d94,mars:0x492d34,jupiter:0x3b3342,saturn:0x383b4a,uranus:0x163e4a,neptune:0x152a54};
  scene.background.set(skyColors[planet.id]||0x070c1e);
  scene.fog.color.set(surfaceProfiles[planet.id].fog);
  scene.fog.density=planet.id==="venus"?.028:planet.id==="mars"?.015:.006;
  surfaceDirLight.color.set(surfaceProfiles[planet.id].light);
  const baseColor = planet.color;
  const secondaryColor = planet.secondaryColor || planet.color;

  // 火箭停機坪碰撞半徑（中心 0, 0）
  surfaceObstacles.push({ x: 0, z: 0, radius: 2.10, height:4 });

  if (isGiant) {
    // 氣體巨行星／冰巨行星：設計成高空懸浮研究平台與觀測站（不讓玩家站在不存在的固體地面）
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(15.5, 14.2, 0.7, 64),
      new THREE.MeshStandardMaterial({ color: 0x26395c, metalness: 0.45, roughness: 0.45 })
    );
    deck.position.y = -0.35;
    deck.receiveShadow = true;
    surfaceGroup.add(deck);

    // 平台外圍發光護欄光環
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(15.3, 0.14, 12, 72),
      new THREE.MeshBasicMaterial({ color: 0x7dd8ff })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.25;
    surfaceGroup.add(rim);

    // 地板分區與沿外緣的護欄、燈帶。
    const railMat=new THREE.MeshStandardMaterial({color:0x779abe,metalness:.55,roughness:.4});
    for(let i=0;i<32;i++){
      const a=i*Math.PI*2/32,b=(i+1)*Math.PI*2/32;
      const post=new THREE.Mesh(new THREE.BoxGeometry(.13,.95,.13),railMat);post.position.set(Math.cos(a)*15.05,.48,Math.sin(a)*15.05);surfaceGroup.add(post);
      const rail=new THREE.Mesh(new THREE.BoxGeometry(15.05*2*Math.sin(Math.PI/32),.10,.10),railMat);
      rail.position.set(15.05*(Math.cos(a)+Math.cos(b))/2,.92,15.05*(Math.sin(a)+Math.sin(b))/2);rail.rotation.y=-(a+b)/2-Math.PI/2;surfaceGroup.add(rail);
    }
    const deckLine=new THREE.Mesh(new THREE.RingGeometry(10.1,10.16,80),new THREE.MeshBasicMaterial({color:0x82cfe8,side:THREE.DoubleSide}));
    deckLine.rotation.x=-Math.PI/2;deckLine.position.y=.014;surfaceGroup.add(deckLine);
    // 中央研究基地天線塔與能量柱（設置碰撞半徑）
    const towers = [
      { x: -8.5, z: -7.5, r: 1.3 },
      { x: 8.5, z: -7.5, r: 1.3 },
      { x: 0, z: -10.5, r: 1.6 }
    ];
    towers.forEach((t) => {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(t.r * 0.85, t.r, 2.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x4b6896, metalness: 0.5, roughness: 0.4 })
      );
      base.position.set(t.x, 1.1, t.z);
      base.castShadow = true;
      surfaceGroup.add(base);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(t.r * 0.85, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0x89d4ff, emissive: 0x1b4c80, roughness: 0.2 })
      );
      dome.position.set(t.x, 2.2, t.z);
      surfaceGroup.add(dome);

      surfaceObstacles.push({ x: t.x, z: t.z, radius: t.r + 0.25 });
    });

    // 平台下方與周圍流動的行星大氣雲層
    for (let i = 0; i < 18; i++) {
      const cloud = new THREE.Mesh(
        new THREE.SphereGeometry(2.6 + (i % 4) * 0.9, 18, 14),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? baseColor : secondaryColor,
          transparent: true,
          opacity: 0.26
        })
      );
      const a = (i / 18) * Math.PI * 2;
      const dist = 17 + (i % 3) * 4;
      cloud.position.set(Math.cos(a) * dist, -3.5 + (i % 3) * 1.4, Math.sin(a) * dist);
      surfaceGroup.add(cloud);
    }

    const planetBelow=new THREE.Mesh(new THREE.SphereGeometry(45,64,40),new THREE.MeshStandardMaterial({map:createPlanetTexture(planet),roughness:.94}));
    planetBelow.position.y=-51;surfaceGroup.add(planetBelow);
    if (planet.id === "saturn") {
      // 土星高空站遠方壯觀行星環弧線
      const skyRing = new THREE.Mesh(
        new THREE.RingGeometry(24, 34, 72),
        new THREE.MeshBasicMaterial({
          color: 0xe3cf9f,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.35
        })
      );
      skyRing.rotation.x = Math.PI / 2.6;
      skyRing.position.set(0, 6, -18);
      surfaceGroup.add(skyRing);
    }
  } else {
    // 岩石行星固體地表
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(48, 96),
      new THREE.MeshStandardMaterial({ map:groundTexture(planet), roughness: 0.95 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    surfaceGroup.add(floor);

    const rockMat = new THREE.MeshStandardMaterial({ color: secondaryColor, roughness: 0.92 });
    const rockCoords = [
      [-9, 4, 0.9], [-11, -3, 1.1], [10, 3, 0.85], [11, -5, 1.05],
      [-4, -10, 0.95], [4, -11, 0.9], [-7, 9, 0.8], [8, 9, 0.95]
    ];
    rockCoords.forEach(([rx, rz, rad], idx) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), rockMat);
      rock.position.set(rx, rad * 0.55, rz);
      rock.rotation.set(idx * 0.7, idx * 1.1, 0);
      rock.castShadow = true;
      surfaceGroup.add(rock);
      surfaceObstacles.push({ x: rx, z: rz, radius: rad + 0.25 });
    });

    // 外圍山脊、碎石與簡化地形：不妨礙可走動的探索區。
    for(let i=0;i<21;i++){
      const a=i*Math.PI*2/21,r=18+(i%4)*3,h=1.8+(i%5)*1.2;
      const ridge=new THREE.Mesh(new THREE.ConeGeometry(4+(i%3)*1.6,h,6),new THREE.MeshStandardMaterial({color:secondaryColor,flatShading:true,roughness:1}));
      ridge.position.set(Math.cos(a)*r,h*.35,Math.sin(a)*r);ridge.rotation.y=i*.6;surfaceGroup.add(ridge);
    }
    for(let i=0;i<35;i++){
      const a=i*2.399,r=4+(i%11)*.93;const x=Math.cos(a)*r,z=Math.sin(a)*r;
      if(Math.hypot(x,z)<3)continue;
      const pebble=new THREE.Mesh(new THREE.DodecahedronGeometry(.10+(i%4)*.045,0),rockMat);pebble.position.set(x,.1,z);surfaceGroup.add(pebble);
    }
    if(planet.id==="mercury"||planet.id==="mars"){
      for(const [x,z,r] of [[-10,1,1.7],[4,10,1.45],[9,-8,1.5]]){
        const crater=new THREE.Mesh(new THREE.CircleGeometry(r,36),new THREE.MeshStandardMaterial({color:secondaryColor,roughness:1}));crater.rotation.x=-Math.PI/2;crater.position.set(x,.013,z);
        const lip=new THREE.Mesh(new THREE.TorusGeometry(r,.13,6,36),rockMat);lip.rotation.x=Math.PI/2;lip.position.set(x,.055,z);surfaceGroup.add(crater,lip);
      }
    }
    if (planet.id === "mars") {
      // 火星奧林帕斯山模型
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(3.2, 3.8, 12),
        new THREE.MeshStandardMaterial({ color: 0x91412f, roughness: 0.9 })
      );
      mountain.position.set(-9.5, 1.9, -9.5);
      mountain.castShadow = true;
      surfaceGroup.add(mountain);
      surfaceObstacles.push({ x: -9.5, z: -9.5, radius: 3.1 });
    }

    if (planet.id === "earth") {
      // 地球藍色湖泊與綠樹
      const lake = new THREE.Mesh(
        new THREE.CircleGeometry(3.6, 32),
        new THREE.MeshStandardMaterial({ color: 0x2685d6, roughness: 0.2 })
      );
      lake.rotation.x = -Math.PI / 2;
      lake.position.set(8.5, 0.02, -6.5);
      surfaceGroup.add(lake);

      const treePositions = [
        [-11, 6], [-12, -2], [-6, -11], [5, -12], [12, 5], [10, 9]
      ];
      treePositions.forEach(([tx, tz]) => {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8),
          new THREE.MeshStandardMaterial({ color: 0x76513a })
        );
        trunk.position.y = 0.45;
        const leaves = new THREE.Mesh(
          new THREE.ConeGeometry(0.85, 1.7, 10),
          new THREE.MeshStandardMaterial({ color: 0x39975b })
        );
        leaves.position.y = 1.5;
        tree.add(trunk, leaves);
        tree.position.set(tx, 0, tz);
        surfaceGroup.add(tree);
        surfaceObstacles.push({ x: tx, z: tz, radius: 0.75 });
      });
    }
  }

  airyObjects=decorateSurface(surfaceGroup,planet,surfaceObstacles,makeLabelSprite);

  // 停機坪底座
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.4, 0.22, 32),
    new THREE.MeshStandardMaterial({ color: 0x647b9f, metalness: 0.55, roughness: 0.35 })
  );
  pad.position.set(0, 0.11, 0);
  pad.receiveShadow = true;
  surfaceGroup.add(pad);
  const padRing=new THREE.Mesh(new THREE.TorusGeometry(1.88,.035,8,48),new THREE.MeshBasicMaterial({color:0x80e0fb}));padRing.rotation.x=Math.PI/2;padRing.position.y=.235;surfaceGroup.add(padRing);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;const lamp=new THREE.Mesh(new THREE.BoxGeometry(.24,.04,.14),new THREE.MeshBasicMaterial({color:0x9aeaff}));
    lamp.position.set(Math.cos(a)*1.95,.24,Math.sin(a)*1.95);lamp.rotation.y=-a;surfaceGroup.add(lamp);
  }

  // 3 個知識探索點（避開障礙物並設置互動提示）
  const markerPositions = [
    new THREE.Vector3(-6.2, 1.35, -3.5),
    new THREE.Vector3(6.2, 1.35, -3.8),
    new THREE.Vector3(0, 1.35, 7.2)
  ];
  planet.facts.forEach((fact, i) => {
    createMarker(i, markerPositions[i], fact, factDone(planet.id, i));
  });

  // 放置降落後的火箭與太空人
  rocket.position.set(0, 1.66, 0);
  rocket.rotation.set(0, 0, Math.PI / 2); // 垂直停靠在停機坪上
  rocket.visible = true; rocket.userData.flame.visible=false;

  astronaut.position.set(0, 0, 3.2);
  state.playerYaw = 0; // 面向第一個可見探索點，避免一開始撞上火箭
  astronaut.rotation.y = state.playerYaw;
  astronaut.visible = true;

  state.yaw = 0;
  state.pitch = 0.22;
  state.playerVelocityY = 0;
}

// =========================================================================
// UI 與流程控制
// =========================================================================
function showMessage(text, duration = 2200) {
  const el = $("center-message");
  el.textContent = text;
  el.classList.toggle("celebrate",text.includes("🏆")||text.includes("取得稱號"));
  el.classList.remove("hidden");
  clearTimeout(state.messageTimer);
  state.messageTimer = setTimeout(() => el.classList.add("hidden"), duration);
}

// UI 收合不影響實體航線、選擇目標或探索紀錄。
function setNavOpen(open) {
  state.navOpen=Boolean(open)&&state.mode==="flight";
  $("nav-toggle").classList.toggle("hidden",state.mode!=="flight");
  $("flight-panel").classList.toggle("hidden",!state.navOpen);
  $("nav-toggle").setAttribute("aria-expanded",String(state.navOpen));
  $("nav-toggle").title=state.navOpen?"收合星際導航":"展開星際導航";
  $("nav-toggle").setAttribute("aria-label",state.navOpen?"收合星際導航":"展開星際導航");
  $("nav-toggle-icon").textContent=state.navOpen?"‹":"☰";
  if(state.navOpen){state.keys={};state.dragging=false;resetTouch();canvas.classList.remove("dragging");}
  syncControls();
}
function settingsOpen() {
  return !$("settings-menu").classList.contains("hidden");
}
function setSettingsOpen(open) {
  const show=Boolean(open)&&["flight","explore","landing"].includes(state.mode);
  $("settings-menu").classList.toggle("hidden",!show);
  $("settings-toggle").setAttribute("aria-expanded",String(show));
  if(show){state.keys={};state.dragging=false;resetTouch();canvas.classList.remove("dragging");}
  syncControls();
}
function isNearSun() {
  return state.mode==="flight"&&Math.hypot(rocket.position.x,rocket.position.z)-SUN_RADIUS<=5.6;
}
function updateSunControl(){
  $("sun-info-btn").classList.toggle("hidden",!isNearSun());
}
// 左欄只負責自動導航，抵達已選目的地後不再出現第二顆登陸按鈕。
function updateFlightAction(near=findNearbyPlanet()){
  const target=planets.find(p=>p.id===state.target);
  const arrived=state.mode==="flight"&&Boolean(target&&near?.id===target.id);
  state.arrivedAtTarget=arrived;
  const button=$("land-btn");
  button.classList.toggle("hidden",arrived);
  $("arrival-note").classList.toggle("hidden",!arrived);
  const actionText=target?`🚀 自動航行前往${target.name}`:"🚀 開始自動航行";
  if(button.textContent!==actionText)button.textContent=actionText;
  const disabled=state.mode!=="flight"||!target||arrived||state.currentNavPoints.length<2;
  if(button.disabled!==disabled)button.disabled=disabled;
  if(target&&state.mode==="flight"){
    const status=arrived?`已抵達${target.name}附近`:state.currentNavPoints.length<2?"找不到安全航線":state.progress[target.id]?.quiz?"已完成・可再次探索":"已規劃安全航線";
    if($("flight-status").textContent!==status)$("flight-status").textContent=status;
  }
}
function setMode(mode) {
  state.mode = mode;
  state.nearby=null;resetTouch();
  state.speed=0;
  musicForMode(mode);
  $("radar-panel").classList.toggle("hidden",mode!=="flight");
  $("right-hud").classList.toggle("hidden",mode!=="flight");
  $("sun-info-btn").classList.add("hidden");
  setSettingsOpen(false);
  $("settings-toggle").disabled=!["flight","explore","landing"].includes(mode);
  setNavOpen(false);
  $("pause-btn").disabled=!["flight","explore"].includes(mode);
  $("time-counter").classList.toggle("hidden",mode==="menu");
  state.keys={};state.dragging=false; canvas.classList.remove("dragging");
  state.engineLevel=0;
  if(mode!=="landing"){state.cinematic=false;state.landingFocus=null;}
  $("landing-status").classList.toggle("hidden",mode!=="landing");
  $("cockpit").classList.toggle("hidden",mode!=="flight"||state.view!=="first");
  $("ground-first-hud").classList.toggle("hidden",mode!=="explore"||state.view!=="first");
  if(mode!=="flight"){state.shieldImpactUntil=0;noseShield.visible=false;$("cockpit").classList.remove("shield-hit");}
  $("explore-panel").classList.toggle("hidden", mode !== "explore");
  if (mode !== "flight") { $("planet-approach-card").classList.add("hidden");state.approachedPlanetId=null; }
  $("interaction-tip").classList.add("hidden");
  syncControls();
}

function openModal(html) {
  state.keys={}; state.dragging=false; resetTouch(); $("modal-card").innerHTML = html;
  $("modal-layer").classList.remove("hidden");
  syncControls();
}
function closeModal() {
  $("modal-layer").classList.add("hidden");
  syncControls();
}

function updateCounter() {
  const count = completedCount();
  $("planet-counter").textContent = `探索進度 ${count} / 8`;
  const navProgress = $("navigation-progress");
  if (navProgress) navProgress.textContent = `${count} / 8 已完成`;
  const status = $("final-title");
  const result = finalResult(state.progress.finalChallenge);
  status.classList.toggle("hidden", count !== 8);
  status.textContent = result ? `${result.award.icon} ${result.award.name}` : "✦ 最終挑戰待完成";
  status.style.color = result?.award.color || "#b7d2ff";
}

function updateDestinationUI() {
  $("destination-list").innerHTML = planets
    .map((p) => {
      const done = !!state.progress[p.id]?.quiz;
      const factCount=state.progress[p.id]?.facts?.length||0;
      return `<button class="destination-btn ${state.target === p.id ? "active" : ""} ${done ? "completed" : ""}" data-dest="${p.id}">
        <span class="dest-left"><span>${p.emoji}</span>${p.name}</span>
        <span class="dest-progress">${factCount}/3 ${done ? '<b class="done-check">✓</b>' : ""}</span>
      </button>`;
    })
    .join("");

  $("destination-list")
    .querySelectorAll("[data-dest]")
    .forEach((btn) =>
      btn.addEventListener("click", () => {
        if (state.navigating || state.mode !== "flight"||uiBlocked()) return;
        audio.cue("select");
        state.target = btn.dataset.dest;
        state.arrivedAtTarget = false;
        updateDestinationUI();

        const p = planets.find((x) => x.id === state.target);
        $("target-name").textContent = p.name;
        $("flight-status").textContent = state.progress[p.id]?.quiz
          ? "已完成・可再次探索"
          : "已規劃安全航線";
        $("land-btn").disabled = false;
        $("land-btn").textContent = `🚀 自動航行前往${p.name}`;
        $("bottom-tip").textContent = `已設定目的地「${p.name}」，可點擊自動航行或手動駕駛前往！`;
        const near=findNearbyPlanet();
        if(near?.id===p.id)clearNavigationRoute();else drawNavigationRoute(p);
        updateApproachPanel(near);updateFlightAction(near);updateSunControl();
        if(state.arrivedAtTarget)$("bottom-tip").textContent=`已在${p.name}附近，請使用右側介紹卡片登陸／停靠。`;
      })
    );
}

function startGame() {
  music.start();
  setMode("flight");
  state.target = null;
  state.arrivedAtTarget = false;
  state.navigating = false;
  rocket.visible = true;
  astronaut.visible = false;
  solarGroup.visible = true;
  if (surfaceGroup) surfaceGroup.visible = false;
  clearNavigationRoute();

  // 火箭初始位置安全放置在太陽與水星之間的安全軌道（Y = 0 平面）
  rocket.position.set(0, PLANET_PLANE_Y, 9.2);
  rocket.rotation.set(0, 0, 0);
  camera.position.set(-10,4,9.2);
  state.flightCamYaw = 0;
  state.flightCamPitch = 0.38;

  $("target-name").textContent = "尚未選擇";
  $("flight-status").textContent = "請選擇星球";
  $("land-btn").disabled = true;
  $("land-btn").textContent = "🚀 開始自動航行";
  updateDestinationUI();
  updateCounter();
  updateApproachPanel(findNearbyPlanet());updateFlightAction();updateSunControl();
  rocket.userData.flame.visible=true; scene.background.set(0x070c1e);scene.fog.color.copy(scene.background);scene.fog.density=.0018;surfaceDirLight.color.set(0xfff1d6); audio.cue("start"); showMessage("星際探險隊出發！請選擇目標行星");
  if (!triggerFinalChallenge() && completedCount() === 8) {
    $("bottom-tip").textContent = "已取得星際稱號！可在探險手冊查看，或繼續自由飛行。";
  } else if(state.mode==="flight"&&!stats().tutorialDone) {showTutorial(0);}
}

// =========================================================================
// 自動航行（沿同平面安全虛線平滑移動）
// =========================================================================
function startAutoNavigation() {
  const planet = planets.find((p) => p.id === state.target);
  if (!planet || state.navigating || state.mode !== "flight"||uiBlocked()) return;

  drawNavigationRoute(planet);
  const routePoints = state.currentNavPoints.slice();
  if (routePoints.length < 2) return;

  state.navigating = true;
  setMode("landing");
  state.engineLevel=.65;
  $("landing-label").textContent=`自動航行 · ${planet.name}`;
  $("landing-bar").style.width="0%";
  rocket.userData.flame.visible=true;
  $("flight-status").textContent = `自動航行前往${planet.name}中`;
  $("land-btn").disabled = true;
  audio.cue("navigation");
  showMessage(`🚀 自動航行啟動，正沿安全航線前往${planet.name}！`, 2400);

  const totalDist = routePoints.reduce(
    (sum, pt, idx) => (idx > 0 ? sum + pt.distanceTo(routePoints[idx - 1]) : 0),
    0
  );
  const duration = Math.min(9500, Math.max(2400, totalDist * 55));
  const began = performance.now();

  const flyStep = (now) => {
    const t = Math.min(1, (now - began) / duration);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    $("landing-bar").style.width=(t*100)+"%";
    const prevPos = rocket.position.clone();
    const nextPos = pointAlongPolyline(routePoints, eased);
    nextPos.y = PLANET_PLANE_Y;
    rocket.position.copy(nextPos);

    const dir = nextPos.clone().sub(prevPos);
    if (dir.lengthSq() > 1e-6) {
      rocket.rotation.y = Math.atan2(-dir.z, dir.x);
    }
    rocket.rotation.x = 0;
    rocket.rotation.z = 0;
    rocket.userData.flame.scale.setScalar(1.0 + Math.random() * 0.4);

    if (t < 1) {
      requestAnimationFrame(flyStep);
    } else {
      rocket.position.copy(routePoints[routePoints.length - 1]);
      rocket.position.y = PLANET_PLANE_Y;
      state.navigating = false;
      state.arrivedAtTarget = true;
      setMode("flight");
      $("flight-status").textContent = `已抵達${planet.name}附近`;
      $("bottom-tip").textContent = `已抵達${planet.name}附近！請在右側介紹卡片按下「登陸星球」。`;
      audio.cue("near"); clearNavigationRoute();
      showMessage(`✨ 已抵達${planet.name}附近！`);
      updateApproachPanel(planet);
      updateFlightAction(planet);updateSunControl();
    }
  };

  requestAnimationFrame(flyStep);
}

// =========================================================================
// 明顯可見的火箭降落動畫，完成後切換至星球探索場景
// =========================================================================
function beginLandingSequence(planet) {
  if(!planet||state.navigating||state.mode!=="flight"||uiBlocked()||findNearbyPlanet()?.id!==planet.id)return;
  state.navigating=true; setMode("landing"); state.cinematic=true;state.engineLevel=.55;
  $("center-message").classList.add("hidden");
  clearNavigationRoute(); audio.cue("land");
  $("landing-label").textContent=planet.type==="giant"?`接近${planet.name} · 準備停靠研究站`:`接近${planet.name} · 準備垂直降落`;
  $("landing-bar").style.width="0%";
  scene.background.set(0x070c1e);scene.fog.color.copy(scene.background);scene.fog.density=.0018;surfaceDirLight.color.set(0xfff1d6);
  // 電影鏡頭使用隔離的比例示意場景；其他行星及軌道隱藏。
  solarGroup.visible=false;
  const cinematicGroup=new THREE.Group();scene.add(cinematicGroup);
  const globe=new THREE.Mesh(new THREE.SphereGeometry(8.8,64,40),new THREE.MeshStandardMaterial({map:createPlanetTexture(planet),roughness:.84}));
  globe.position.set(0,-8.8,0);cinematicGroup.add(globe);
  if(planet.id!=="mercury")globe.add(makeAtmosphere(8.8,planet.color));
  if(planet.id==="saturn"){
    const ring=new THREE.Mesh(new THREE.RingGeometry(12,18.8,100),new THREE.MeshBasicMaterial({color:0xd8c18a,side:THREE.DoubleSide,transparent:true,opacity:.64,depthWrite:false}));
    ring.rotation.x=-1.15;globe.add(ring);
  }
  rocket.position.set(0,10,0);rocket.rotation.set(0,0,Math.PI/2);rocket.visible=true;rocket.userData.flame.visible=true;
  astronaut.visible=false;state.landingFocus=new THREE.Vector3(0,4,0);
  camera.position.set(13,9,20);camera.lookAt(state.landingFocus);
  const began=performance.now(),duration=4700;
  let local=false;
  function frame(now){
    const t=Math.min(1,(now-began)/duration);
    $("landing-bar").style.width=(t*100)+"%";
    if(t<.48){
      const u=t/.48;rocket.position.y=10-u*4;globe.rotation.y+=.002;
      state.landingFocus.set(0,2.6,0);
      camera.position.set(13-3*u,9-2*u,20-2*u);
      rocket.userData.flame.scale.setScalar(.85+.15*Math.sin(now*.025));
    }else{
      if(!local){
        local=true;scene.remove(cinematicGroup);
        cinematicGroup.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
        state.current=planet.id;createSurface(planet);astronaut.visible=false;
        rocket.position.set(0,7.5,0);rocket.userData.flame.visible=true;
        camera.position.set(9,5.4,12);
        $("landing-label").textContent=planet.type==="giant"?"研究平台 · 最後停靠":"地表 · 最後降落";
        $("scene-transition").classList.add("flash");setTimeout(()=>$("scene-transition").classList.remove("flash"),350);
      }
      const u=(t-.48)/.52,ease=1-Math.pow(1-u,2);
      rocket.position.y=THREE.MathUtils.lerp(7.5,1.66,ease);
      rocket.userData.flame.scale.setScalar(.22+(1-u)*.8);
      state.engineLevel=.55*(1-u);
      state.landingFocus.set(0,Math.max(1.6,rocket.position.y*.55),0);
      camera.position.set(9-u*1.4,5.4-u*.8,12-u*1.8);
    }
    if(t<1)requestAnimationFrame(frame);
    else{
      rocket.position.set(0,1.66,0);rocket.userData.flame.visible=false;
      astronaut.visible=true;state.navigating=false;state.arrivedAtTarget=false;
      setMode("explore");updateExploreUI();audio.cue("touch");
      showMessage(`成功${planet.type==="giant"?"停靠":"登陸"}${planet.name}！開始探索`);
      $("bottom-tip").textContent=touchDevice?"靠近三個發光的知識站，點擊閱讀。":"靠近三個發光的知識站，按 E 閱讀。";
    }
  }
  requestAnimationFrame(frame);
}

function updateExploreUI() {
  const p = planets.find((x) => x.id === state.current);
  if (!p) return;
  const pr = planetProgress(p.id);
  const count = pr.facts.length;
  $("current-planet").textContent = p.name;
  $("surface-profile").textContent=surfaceProfiles[p.id].label+"・"+surfaceProfiles[p.id].detail;
  $("planet-emoji").textContent = p.emoji;
  $("progress-text").textContent = `${count} / 3`;
  $("knowledge-progress").style.width = `${(count / 3) * 100}%`;
  $("quiz-start-btn").disabled = count !== 3 || pr.quiz;
  $("quiz-start-btn").textContent = pr.quiz
    ? "測驗已完成 ✓"
    : count === 3
    ? "🧠 開始星球小挑戰"
    : `收集 3 個知識點後開啟測驗（目前 ${count}/3）`;
  $("task-note").textContent = pr.quiz
    ? (eligibleForFinal(completedCount(), state.progress.finalChallenge)
      ? "八大行星全部完成！請點擊「返回太空」，接收指揮中心的最終任務。"
      : "這顆星球的探索與測驗都已完成！可點擊「返回太空」繼續探索。")
    : count === 3
    ? "太棒了！三個知識探索點都已讀完，請點擊下方按鈕開始問答挑戰！"
    : `星球上還有 ${3 - count} 個發光的知識探索點等你去發現喔！`;
  $("return-btn").disabled=!pr.quiz;
  updateCounter();
}

function showKnowledge(index) {
  const p = planets.find((x) => x.id === state.current);
  const fact = p.facts[index];
  state.selectedFact = index;
  setMode("knowledge");
  audio.cue("fact");

  openModal(`
    <div class="eyebrow">${p.name}・知識探索點 ${index + 1} / 3</div>
    <h2>${fact.title}</h2>
    <canvas id="fact-visual" class="fact-visual" role="img" aria-label="${fact.title}的科學示意圖"></canvas>
    <small class="diagram-caption">科學概念示意・非真實比例</small>
    <p>${fact.text}</p>
    <div class="feedback">🔎 探險小提示：記住這段重點知識，等一下的星球挑戰題就會考到喔！</div>
    <button id="fact-done" class="primary-btn">我學會了，繼續探索</button>
  `);

  drawFactDiagram($("fact-visual"),p,index);
  $("fact-done").addEventListener("click", () => {
    const pr = planetProgress(p.id);
    if (!pr.facts.includes(index)) pr.facts.push(index);
    saveProgress();
    closeModal();
    setMode("explore");
    updateExploreUI();

    if (markerObjects[index]) {
      markerObjects[index].userData.orb.scale.setScalar(0.8);
      const mark=markerObjects[index], oldLabel=mark.userData.label;
      mark.remove(oldLabel);oldLabel.material.map.dispose();oldLabel.material.dispose();
      const label=makeLabelSprite("✓ "+fact.title);label.position.set(0,1.15,0);label.scale.set(3.8,.95,1);
      mark.add(label);mark.userData.label=label;
      markerObjects[index].children.forEach((c) => {
        if (c!==markerObjects[index].userData.label && c.material && c.material.color) {
          c.material.color.set(0x58e2ac);
          if (c.material.emissive) c.material.emissive.set(0x1b9a73);
        }
      });
    }
    audio.cue("fact");
    showMessage(`已收集知識點（${pr.facts.length} / 3）！`);
  });
}

function startQuiz() {
  const p = planets.find((x) => x.id === state.current);
  if (!p || planetProgress(p.id).facts.length !== 3 || planetProgress(p.id).quiz) return;
  state.quizIndex = 0;
  state.selectedAnswer = null;
  state.quizFeedback = null;
  setMode("quiz");
  renderQuiz();
}

function renderQuiz() {
  const p = planets.find((x) => x.id === state.current);
  const q = p.facts[state.quizIndex];
  state.selectedAnswer = null;
  state.quizFeedback = null;
  const labels = ["A", "B", "C", "D"];

  openModal(`
    <div class="eyebrow">${p.name}・星球小挑戰</div>
    <h2>第 ${state.quizIndex + 1} 題 / 共 ${p.facts.length} 題</h2>
    <p>${q.question}</p>
    <div class="option-list">
      ${q.options
        .map(
          (o, i) =>
            `<button class="option-btn" data-answer="${i}"><b>${labels[i]}.</b> ${o}</button>`
        )
        .join("")}
    </div>
    <div id="quiz-feedback"></div>
    <button id="quiz-confirm" class="primary-btn" disabled>確認答案</button>
  `);

  $("modal-card")
    .querySelectorAll("[data-answer]")
    .forEach((btn) =>
      btn.addEventListener("click", () => {
        if (state.quizFeedback) return;
        audio.cue("click");
        state.selectedAnswer = Number(btn.dataset.answer);
        $("modal-card")
          .querySelectorAll("[data-answer]")
          .forEach((b) => b.classList.toggle("selected", b === btn));
        $("quiz-confirm").disabled = false;
      })
    );

  $("quiz-confirm").addEventListener("click", () => {
    if (state.quizFeedback || state.selectedAnswer === null) return;
    const correct = state.selectedAnswer === q.answer;
    rememberFirst(stats(),p.id,state.quizIndex,correct); saveProgress();
    state.quizFeedback = correct ? "correct" : "wrong";

    $("modal-card")
      .querySelectorAll("[data-answer]")
      .forEach((b, i) => {
        b.disabled = true;
        if (i === q.answer && correct) b.classList.add("correct");
        else if (i === state.selectedAnswer) b.classList.add("wrong");
      });

    const correctLabel = labels[q.answer];
    $("quiz-feedback").innerHTML = `
      <div class="feedback ${correct ? "good" : "bad"}">
        ${correct ? `🎉 答對了！真棒！<br>${q.explain}` : `💡 再想一想！提示：${factHint(p.id,state.quizIndex)}<br>可以再試一次，或展開解說複習。<details class="answer-review"><summary>查看正確答案及解說</summary><b>${correctLabel}. ${q.options[q.answer]}</b><br>${q.explain}</details>`}
      </div>
    `;

    audio.cue(correct?"correct":"wrong");

    $("quiz-confirm").textContent = correct
      ? state.quizIndex === p.facts.length - 1
        ? "完成測驗並解鎖紀錄"
        : "下一題"
      : "重新作答本題";
    $("quiz-confirm").disabled = false;

    $("quiz-confirm").onclick = () => {
      if (!correct) {
        renderQuiz();
        return;
      }
      if (state.quizIndex < p.facts.length - 1) {
        state.quizIndex++;
        renderQuiz();
      } else {
        finishQuiz();
      }
    };
  });
}

function finishQuiz() {
  const p = planets.find((x) => x.id === state.current);
  planetProgress(p.id).quiz = true;
  saveProgress();
  closeModal();
  setMode("explore");
  updateExploreUI();
  updateDestinationUI();
  updateCounter();
  audio.cue("complete");
  showMessage(`🏆 ${p.name}探索紀錄已解鎖！`);
  $("bottom-tip").textContent = `${p.name}任務完成！點擊「返回太空」繼續探索其他行星。`;

  if (eligibleForFinal(completedCount(), state.progress.finalChallenge)) {
    showMessage("八大行星探索完成！返回太空接收最終任務", 3000);
    $("bottom-tip").textContent = "8 / 8 全部完成！請返回太空接受星際最終挑戰。";
  }
}

function returnToRocket() {
  if(state.mode!=="explore"||!state.current||!planetProgress(state.current).quiz||uiBlocked())return;
  const planet=planets.find(p=>p.id===state.current);
  setMode("landing");state.navigating=true;state.cinematic=true;state.engineLevel=.85;state.landingFocus=new THREE.Vector3(0,2.2,0);
  astronaut.visible=false;rocket.visible=true;rocket.rotation.set(0,0,Math.PI/2);rocket.position.set(0,1.66,0);rocket.userData.flame.visible=true;
  $("landing-label").textContent=`離開${planet.name}・火箭升空`;audio.cue("return");
  const began=performance.now(),duration=4200;let lastCountdown=0;
  function lift(now){
    const t=Math.min(1,(now-began)/duration),u=Math.max(0,(t-.30)/.70);
    const count=Math.max(1,Math.ceil(3*(1-t/.30)));
    if(t<.30&&count!==lastCountdown){lastCountdown=count;playTone(440+60*(3-count),.11,"sine",.06);}
    $("landing-label").textContent=t<.30?`引擎預熱・${count}`:`離開${planet.name}・火箭升空`;
    rocket.position.y=1.66+13*u*u;rocket.userData.flame.scale.setScalar(.28+t*1.25);state.engineLevel=.35+.55*t;
    camera.position.set(10,5+t*5,13);state.landingFocus.set(0,rocket.position.y*.75,0);$("landing-bar").style.width=(t*100)+"%";
    if(t<1)requestAnimationFrame(lift);else{effects.clearPrints();$("scene-transition").classList.add("flash");setTimeout(()=>$("scene-transition").classList.remove("flash"),350);completeReturnToRocket();}
  }
  requestAnimationFrame(lift);
}
function completeReturnToRocket() {
  setMode("flight");
  rocket.visible = true;
  astronaut.visible = false;
  solarGroup.visible = true;
  if (surfaceGroup) surfaceGroup.visible = false;
  clearNavigationRoute();

  const visitedPlanet = planets.find((p) => p.id === state.current);
  if (visitedPlanet) {
    const center = planetPositions.get(visitedPlanet.id);
    const outward = new THREE.Vector3(center.x, 0, center.z).normalize();
    rocket.position.copy(center).add(outward.multiplyScalar(bodyRadius(visitedPlanet) + ROCKET_RADIUS + 1.8));
    rocket.position.y = PLANET_PLANE_Y;
    rocket.rotation.set(0, Math.atan2(-outward.z, outward.x), 0);
  } else {
    rocket.position.set(0, PLANET_PLANE_Y, 9.2);
    rocket.rotation.set(0, 0, 0);
  }

  rocket.userData.flame.visible=true; scene.background.set(0x070c1e); scene.fog.color.copy(scene.background);scene.fog.density=.0018;surfaceDirLight.color.set(0xfff1d6);
  camera.position.copy(rocket.position).add(new THREE.Vector3(-8,4,6));
  state.target = null;
  state.arrivedAtTarget = false;
  state.navigating = false;
  $("target-name").textContent = "尚未選擇";
  $("flight-status").textContent = "請選擇下一站";
  $("land-btn").disabled = true;
  $("land-btn").textContent = "🚀 開始自動航行";
  updateDestinationUI();
  updateCounter();
  updateApproachPanel(findNearbyPlanet());updateFlightAction();updateSunControl();
  showMessage("🚀 已返回太空！請選擇下一個目的地");
  $("bottom-tip").textContent = "從左側星際導航選擇下一顆行星，或自由駕駛探索太陽系。";
  triggerFinalChallenge();
}

// 八顆行星都完成後，必須回到太空才接收最終事件。
// 已確認的每題答案立刻儲存，重新整理也不會重置分數。
function triggerFinalChallenge() {
  if (state.mode !== "flight" || !solarGroup.visible || !eligibleForFinal(completedCount(), state.progress.finalChallenge)) return false;
  setMode("final");
  clearTimeout(state.messageTimer);
  $("center-message").classList.add("hidden");
  $("bottom-tip").textContent = "星際指揮中心來電・最終任務";
  if (finalResult(state.progress.finalChallenge)) { showFinalResult(); return true; }
  audio.cue("finalSignal");
  const { answers } = normalizedFinal(state.progress.finalChallenge);
  openModal(`
    <section class="final-event">
      <div class="eyebrow final-eyebrow"><span class="signal-dot"></span> 星際指揮中心・通訊接通</div>
      <div class="final-emblem signal-emblem" aria-hidden="true">✦</div>
      <h2>最後的星際任務</h2>
      <p>探險員，歡迎返回太空！你已成功完成八大行星的探索。指揮中心有三道綜合挑戰題，請運用旅途中學到的知識回答。</p>
      <div class="final-stats"><div><strong>8 / 8</strong><span>行星完成</span></div><div><strong>24 / 24</strong><span>知識站</span></div><div><strong>${answers.length} / 3</strong><span>最終答題</span></div></div>
      <p class="final-rule">每題只有一次確認機會，答錯也能繼續。完成後，將依答對題數頒發專屬星際稱號。</p>
      <button id="final-start" class="primary-btn">${answers.length ? "繼續最終挑戰" : "接收任務・開始挑戰"}</button>
    </section>
  `);
  $("final-start").addEventListener("click", renderFinalQuestion);
  return true;
}

function renderFinalQuestion() {
  if (state.mode !== "final") return;
  const { answers } = normalizedFinal(state.progress.finalChallenge);
  const index = answers.length;
  if (index === finalQuestions.length) { showFinalResult(); return; }
  const q = finalQuestions[index];
  const labels = ["A", "B", "C", "D"];
  state.finalSelection = null;
  openModal(`
    <div class="eyebrow final-eyebrow">星際指揮中心・最終綜合挑戰</div>
    <div class="final-steps" aria-label="第 ${index + 1} 題，共三題">
      ${finalQuestions.map((_, i) => `<span class="${i < index ? "answered" : i === index ? "active" : ""}">${i < index ? "✓" : i + 1}</span>`).join("")}
    </div>
    <h2>第 ${index + 1} 題 / 共 3 題</h2>
    <p>${q.question}</p>
    <div class="option-list">${q.options.map((option, i) => `<button class="option-btn" data-answer="${i}"><b>${labels[i]}.</b> ${option}</button>`).join("")}</div>
    <div id="final-feedback" aria-live="polite"></div>
    <button id="final-confirm" class="primary-btn" disabled>確認答案</button>
    <button id="final-next" class="primary-btn hidden">${index === 2 ? "領取星際稱號" : "前往下一題"}</button>
  `);
  const buttons = $("modal-card").querySelectorAll("[data-answer]");
  const confirm = $("final-confirm");
  const next = $("final-next");
  buttons.forEach(btn => btn.addEventListener("click", () => {
    if (normalizedFinal(state.progress.finalChallenge).answers.length !== index) return;
    state.finalSelection = Number(btn.dataset.answer);
    buttons.forEach(b => b.classList.toggle("selected", b === btn));
    confirm.disabled = false;
    audio.cue("click");
  }));
  confirm.addEventListener("click", () => {
    if (state.mode !== "final") return;
    const updated = recordFinalAnswer(state.progress.finalChallenge, index, state.finalSelection);
    if (!updated) return;
    state.progress.finalChallenge = updated;
    saveProgress();
    const correct = state.finalSelection === q.answer;
    buttons.forEach((b, i) => {
      b.disabled = true;
      if (i === q.answer) b.classList.add("correct");
      else if (i === state.finalSelection) b.classList.add("wrong");
    });
    $("final-feedback").innerHTML = `<div class="feedback ${correct ? "good" : "bad"}">${correct ? "✓ 回答正確！" : `正確答案：<b>${labels[q.answer]}. ${q.options[q.answer]}</b>`}<br>${q.explain}</div>`;
    audio.cue(correct ? "correct" : "wrong");
    confirm.disabled = true;
    confirm.classList.add("hidden");
    next.classList.remove("hidden");
    updateCounter();
  });
  next.addEventListener("click", () => {
    if (normalizedFinal(state.progress.finalChallenge).answers.length === index + 1) renderFinalQuestion();
  });
}

function showFinalResult() {
  const result = finalResult(state.progress.finalChallenge);
  if (!result) return;
  const { score, award, answers } = result;
  audio.cue("all");
  updateCounter();
  openModal(`
    <section class="final-award" style="--award-color:${award.color}">
      <div class="eyebrow final-eyebrow">任務完成・星際稱號授勳</div>
      <div class="final-emblem award-emblem" aria-hidden="true">${award.icon}</div>
      <p class="award-label">星際指揮中心授予你</p>
      <h2 class="award-title">${award.name}</h2>
      <div class="final-score"><strong>${score}</strong><span> / 3 題正確</span></div>
      <div class="score-results">${answers.map((a, i) => `<span class="${a === finalQuestions[i].answer ? "right" : "review"}">第 ${i + 1} 題 ${a === finalQuestions[i].answer ? "✓" : "待複習"}</span>`).join("")}</div>
      <p>${award.description}</p>
      <div class="award-scale">${finalAwards.map((item, i) => `<div class="${i === score ? "earned" : ""}"><span>${i} 題</span><b>${item.name}</b>${i === score ? '<span class="earned-tag">已取得</span>' : ""}</div>`).join("")}</div>
      <details class="certificate-preview"><summary>查看我的星際探險證書</summary><canvas id="certificate-preview-canvas" class="certificate-canvas" aria-label="星際探險證書"></canvas></details>
      <label class="name-field">證書署名（選填）<input id="certificate-name" maxlength="20" placeholder="輸入你的探險員暱稱" autocomplete="off"></label>
      <button id="download-certificate" class="primary-btn">下載星際探險證書（PNG）</button>
      <button id="final-handbook" class="secondary-btn">查看探險手冊</button>
      <button id="final-continue" class="secondary-btn">繼續太空自由飛行</button>
    </section>
  `);
  const leave = () => {
    state.progress.finalChallenge = { ...normalizedFinal(state.progress.finalChallenge), acknowledged: true };
    saveProgress();
    closeModal();
    setMode("flight");
    $("bottom-tip").textContent = `已取得「${award.name}」稱號！可繼續自由飛行。`;
    showMessage(`${award.icon} 已取得稱號：${award.name}`, 2600);
  };
  const refreshCertificate=()=>makeCertificate($("certificate-preview-canvas"),award,score,collectedFacts(),formatDuration(stats().seconds),explorerName());
  bindName("certificate-name",refreshCertificate);refreshCertificate();
  $("download-certificate").addEventListener("click",downloadCertificate);
  $("final-handbook").addEventListener("click", () => { leave(); openHandbook(); });
  $("final-continue").addEventListener("click", leave);
}

function showSunKnowledgeModal() {
  const first=!state.progress.sunDiscovered;
  state.progress.sunDiscovered=true;saveProgress();
  if(first)audio.cue("complete");
  openModal(`
    <div class="eyebrow">SOLAR SYSTEM STAR</div>
    <div class="modal-emoji">☀️</div>
    <h2>${sunInfo.title}</h2>
    <p>${sunInfo.text}</p>
    <div class="feedback">${sunInfo.tips}</div>
    <div class="feedback good">☀️ 彩蛋成就：恆星觀測已解鎖！不影響 8/8 行星進度。</div>
    <button id="close-sun-modal" class="primary-btn">知道了</button>
  `);
  $("close-sun-modal").addEventListener("click", closeModal);
}

function openHandbook() {
  const result = completedCount() === 8 ? finalResult(state.progress.finalChallenge) : null;
  const finalEntry = result ? `<div class="handbook-item handbook-award" style="--award-color:${result.award.color}">
      <b>${result.award.icon} ${result.award.name}</b>
      <small>最終綜合挑戰：${result.score} / 3 題正確・已取得稱號</small>
      <small>${result.award.description}</small>
      <label class="name-field">證書署名（選填）<input id="handbook-name" maxlength="20" placeholder="探險員暱稱" autocomplete="off"></label>
      <button id="handbook-certificate" class="secondary-btn">下載我的證書</button>
    </div>` : completedCount() === 8 ? '<div class="handbook-item"><b>✦ 星際最終挑戰</b><small>返回太空後接收最後的綜合任務。</small></div>' : "";
  const recorded=countFirstAnswers(stats());
  const learningSummary=`<div class="learning-summary"><div><b>${completedCount()}/8</b><small>行星</small></div><div><b>${collectedFacts()}/24</b><small>知識站</small></div><div><b>${recorded.total?Math.round(recorded.correct/recorded.total*100)+"%":"—"}</b><small>首次答對率</small></div><small class="summary-note">已記錄 ${recorded.total} / 24 題首次作答・探索時間 ${formatDuration(stats().seconds)}<br>舊版已完成題目無首次作答資料，不納入計算。</small></div>`;
  $("handbook-content").innerHTML =
    learningSummary + finalEntry + `<section class="handbook-item comparison-panel">
      <h3>行星比較</h3>
      <label class="quality-setting">比較項目<select id="comparison-metric"><option value="diameter">直徑（公里）</option><option value="orbit">公轉週期（地球日）</option><option value="temperature">平均溫度（°C）</option></select></label>
      <div id="comparison-chart"></div>
      <small>科學數據：NASA/NSSDC Planetary Fact Sheet。巨行星溫度為大氣參考值；遊戲場景非真實比例。</small>
    </section>
    <section class="handbook-item"><h3>探索成就</h3><div class="achievements">${achievementList(state.progress,planets,result).map(a=>`<div class="achievement ${a.done?"earned":""}"><span>${a.done?a.icon:"◇"}</span><div><b>${a.title}</b><small>${a.detail}</small></div><span>${a.done?"✓":"未解鎖"}</span></div>`).join("")}</div></section>
    <div class="handbook-item handbook-sun">
      <b>☀️ ${sunInfo.title}</b>
      <small>${sunInfo.text}</small>
    </div>` +
    planets
      .map((p) => {
        const pr = state.progress[p.id] || { facts: [], quiz: false };
        return `<div class="handbook-item ${pr.quiz ? "done" : ""}">
          <b>${p.emoji} ${p.name}（${p.en}） ${pr.quiz ? "✓ 已完成" : "— 尚未完成"}</b>
          <small>知識探索 ${pr.facts.length} / 3 ・ 星球測驗 ${pr.quiz ? "已通過" : "未完成"}</small>
          ${p.facts.map((f,i)=>pr.facts.includes(i)?`<details class="handbook-fact"><summary>✓ ${f.title}</summary><p>${f.text}</p><canvas id="review-${p.id}-${i}" class="fact-visual" aria-label="${f.title}示意圖"></canvas></details>`:`<small class="unread-fact">🔒 尚未收集的知識站 ${i+1}</small>`).join("")}
        </div>`;
      })
      .join("");
  $("handbook").classList.remove("hidden");
  if(result){bindName("handbook-name");$("handbook-certificate").addEventListener("click",downloadCertificate);}
  $("comparison-metric").value="diameter";
  $("comparison-metric").addEventListener("change",e=>renderComparison(e.target.value));
  renderComparison("diameter");
  for(const p of planets)for(let i=0;i<p.facts.length;i++)if(state.progress[p.id]?.facts?.includes(i))drawFactDiagram($(`review-${p.id}-${i}`),p,i);
}

function renderComparison(metric){
  const m=comparisonMetrics[metric]||comparisonMetrics.diameter;
  $("comparison-chart").innerHTML=comparisonRows(planets,metric).map(p=>`<div class="comparison-row"><b>${p.name}</b><div class="comparison-track ${metric==="temperature"?"temperature-track":""}"><i class="${p.value<0?"cold":""}" style="--bar:${p.width}%;--planet:#${p.color.toString(16).padStart(6,"0")}"></i></div><span>${p.display} ${m.unit}</span></div>`).join("");
}
function updateNearby() {
  if (state.mode !== "explore") return;
  let nearest = null;
  let nearestDist = 999;
  markerObjects.forEach((m, i) => {
    const d = Math.hypot(astronaut.position.x - m.position.x, astronaut.position.z - m.position.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = i;
    }
  });
  state.nearby = nearestDist < 2.6 ? nearest : null;
  const modalOpen = !$("modal-layer").classList.contains("hidden");
  $("interaction-tip").classList.toggle("hidden", state.nearby === null || modalOpen);

  if (state.nearby !== null) {
    const p = planets.find((x) => x.id === state.current);
    const alreadyRead = factDone(p.id, state.nearby);
    $("interaction-tip").innerHTML = alreadyRead
      ? `按下 <b>${touchDevice?"閱讀":"E"}</b> 重新閱讀「${p.facts[state.nearby].title}」✓`
      : `按下 <b>${touchDevice?"閱讀":"E"}</b> 閱讀「${p.facts[state.nearby].title}」`;
  }
}

function interact() {
  if (state.mode === "explore" && state.nearby !== null && !uiBlocked()&&!state.paused) {
    showKnowledge(state.nearby);
  }
}

// =========================================================================
// 鏡頭控制（支援滑鼠上下左右旋轉視角，以及第一／第三人稱切換）
// =========================================================================
function updateNoseShield(now=performance.now()){
  const spaceFlight=state.mode==="flight";
  const first=spaceFlight&&state.view==="first";
  const strength=spaceFlight?THREE.MathUtils.clamp((state.shieldImpactUntil-now)/650,0,1):0;
  // 實體碰撞才啟動護盾；最後一次撞擊後 650ms 淡出至完全隱藏。
  noseShield.visible=strength>0;
  $("cockpit").classList.toggle("shield-hit",first&&strength>.02);
  if(!spaceFlight)return;
  noseShield.position.copy(rocket.position);
  noseShield.quaternion.copy(rocket.quaternion);
  const {cap,rim,inner,pulse}=noseShield.userData;
  // 所有部分同步淡出，避免只剩外圈懸浮在機頭。第一人稱降低透明度。
  cap.material.opacity=strength*(first?.195:.43);
  rim.material.opacity=strength*.98;
  inner.material.opacity=strength*.76;
  pulse.material.opacity=strength*.76;
  pulse.scale.setScalar(1+(1-strength)*.10);
}
function updateCamera() {
  const inSpace=state.mode==="flight" || state.mode==="final" || (state.mode==="landing"&&!state.cinematic);
  $("cockpit").classList.toggle("hidden",state.mode!=="flight"||state.view!=="first");
  $("ground-first-hud").classList.toggle("hidden",state.mode!=="explore"||state.view!=="first");
  if(inSpace){
    const first=state.mode==="flight"&&state.view==="first";
    rocket.visible=!first;
    const yaw=rocket.rotation.y+state.flightCamYaw;
    const target=rocket.position.clone().add(new THREE.Vector3(0,.30,0));
    const bodies=spaceBodies();
    if(first){
      const nosePos=rocket.position.clone().add(new THREE.Vector3(Math.cos(rocket.rotation.y)*2.35,.35,-Math.sin(rocket.rotation.y)*2.35));
      // 第一人稱固定看向火箭機頭；不讀取第三人稱的滑鼠偏移。
      const heading=rocket.rotation.y;
      const forward=new THREE.Vector3(Math.cos(heading),0,-Math.sin(heading));
      camera.position.copy(target).lerp(nosePos,cameraFraction(target,nosePos,bodies));
      camera.lookAt(camera.position.clone().add(forward));
    }else{
      const d=11.5,c=Math.cos(state.flightCamPitch)*d;
      const desired=rocket.position.clone().add(new THREE.Vector3(-Math.cos(yaw)*c,Math.max(1.15,Math.sin(state.flightCamPitch)*d),Math.sin(yaw)*c));
      const smoothed=camera.position.clone().lerp(desired,.15);
      camera.position.copy(target).lerp(smoothed,cameraFraction(target,smoothed,bodies));
      camera.lookAt(target);
    }
  }else if(state.mode==="landing"&&state.cinematic){
    rocket.visible=true;camera.lookAt(state.landingFocus||rocket.position);
  }else if(["explore","knowledge","quiz"].includes(state.mode)&&surfaceGroup?.visible){
    const first=state.view==="first";
    astronaut.visible=!first;
    rocket.visible=true;
    if(first){
      // 鏡頭在太空人頭部高度；角色本體隱藏，避免眼睛落在安全帽內。
      const heading=state.playerYaw;
      camera.position.copy(astronaut.position).add(new THREE.Vector3(0,1.64,0));
      const forward=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
      camera.lookAt(camera.position.clone().add(forward));
      return;
    }
    const yaw=state.playerYaw+state.yaw;
    const horizontal=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const target=astronaut.position.clone().add(new THREE.Vector3(0,1.18,0));
    const d=6.2*Math.cos(state.pitch);
    const desired=astronaut.position.clone().add(new THREE.Vector3(-horizontal.x*d,Math.max(.85,2+Math.sin(state.pitch)*4.5),-horizontal.z*d));
    // 地表鏡頭以具高度的保守碰撞球避開火箭與大型障礙。
    const ob=surfaceObstacles.map(o=>({...o,y:1.15,radius:Math.max(o.radius,o.height?o.height*.42:1.12)}));
    const smoothed=camera.position.clone().lerp(desired,.17);
    const frac=cameraFraction(target,smoothed,ob,.18);
    // 太空人可以位於保守球體邊緣；至少保留可看見角色的距離。
    camera.position.copy(target).lerp(smoothed,Math.max(.16,frac));
    camera.position.y=Math.max(.8,camera.position.y);camera.lookAt(target);
  }else{
    camera.position.lerp(new THREE.Vector3(0,26,56),.03);camera.lookAt(0,0,0);
  }
}

let lastCollisionMessage = -Infinity;
function showCollisionMessage(bodyName) {
  const now = performance.now();
  state.shieldImpactUntil=now+650;
  if (now - lastCollisionMessage > 1300) {
    audio.cue("collision");
    showMessage(`⚠️ 前方是「${bodyName}」，已啟動防撞護盾！`, 1500);
    lastCollisionMessage = now;
  }
}

let lastRouteUpdate=0;
function updateMovement(dt) {
  state.walking=false;
  if(uiBlocked()||state.paused||document.hidden){resetTouch();state.keys={};if(state.mode!=="landing")state.engineLevel=0;state.speed=0;return;}
  const input=combinedInput(state.keys,touchControls.sample());
  if (state.mode === "flight") {
    const speed = input.boost ? 22 : 11;
    const turnSpeed = 1.85;
    rocket.rotation.y -= input.turn * turnSpeed * dt;

    // 火箭穩定在太陽系水平平面（Y = 0）飛行，不會莫名往下掉
    const heading = rocket.rotation.y;
    const forward = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
    const proposed = rocket.position.clone();
    proposed.addScaledVector(forward,input.forward * speed * dt);
    proposed.y = PLANET_PLANE_Y;

    // 限制最遠飛行範圍，避免飛出太陽系迷失方向
    const radialDist = Math.hypot(proposed.x, proposed.z);
    if (radialDist > 98) {
      proposed.x *= 98 / radialDist;
      proposed.z *= 98 / radialDist;
    }

    const motion=stopBeforeCollision(rocket.position,proposed,getSpaceObstacles());
    const traveled=Math.hypot(rocket.position.x-motion.x,rocket.position.z-motion.z);
    const moved=traveled>.001;
    rocket.position.set(motion.x,PLANET_PLANE_Y,motion.z);
    if(motion.hit&&Math.abs(input.forward)>.001)showCollisionMessage(motion.hit.name);
    state.speed=moved&&dt>0?traveled/dt:0;
    state.engineLevel=moved?(input.boost?1:.52)*Math.abs(input.forward):0;
    rocket.userData.flame.visible=moved;

    rocket.rotation.z = -0.07*input.forward;
    rocket.userData.flame.scale.setScalar(
      input.forward>0 ? 1.1 + Math.random() * 0.45 : 0.65 + Math.random() * 0.3
    );

    const nearPlanet=findNearbyPlanet();
    const target=planets.find(p=>p.id===state.target);
    if(target&&!state.navigating){
      if(nearPlanet?.id===target.id){
        if(state.currentNavPoints.length)clearNavigationRoute();
      }else if((moved&&performance.now()-lastRouteUpdate>90)||state.arrivedAtTarget){
        lastRouteUpdate=performance.now();drawNavigationRoute(target);
      }
    }
    updateApproachPanel(nearPlanet);updateFlightAction(nearPlanet);updateSunControl();
  }

  if (state.mode === "explore") {
    const speed = 6.0;
    state.playerYaw -= input.turn * 2.1 * dt;

    const forward = new THREE.Vector3(Math.sin(state.playerYaw), 0, Math.cos(state.playerYaw));
    const proposed = astronaut.position.clone();
    proposed.addScaledVector(forward,input.forward * speed * dt);

    // 限制在探索平台／圓形場地範圍內（半徑 14.3）
    const distFromCenter = Math.hypot(proposed.x, proposed.z);
    if (distFromCenter > 14.3) {
      proposed.x *= 14.3 / distFromCenter;
      proposed.z *= 14.3 / distFromCenter;
    }

    // 檢查是否撞到火箭停機坪、岩石、建築或研究塔（不可穿模）
    const astroRadius = 0.45;
    let blocked = false;
    for (const obs of surfaceObstacles) {
      if (Math.hypot(proposed.x - obs.x, proposed.z - obs.z) < obs.radius + astroRadius) {
        blocked = true;
        break;
      }
    }
    const walked=!blocked&&Math.hypot(proposed.x-astronaut.position.x,proposed.z-astronaut.position.z)>.001;
    state.walking=walked&&astronaut.position.y<.05;
    if(walked&&astronaut.position.y<.05){state.walkPhase+=dt*10;audio.step();const p=planets.find(p=>p.id===state.current);if(p?.type==="rocky"&&qualityProfiles[quality].particles)effects.step(dt,astronaut.position,state.playerYaw);}
    const swing=walked&&astronaut.position.y<.05?Math.sin(state.walkPhase)*.48:0;
    astronaut.userData.limbs?.forEach(({leg,arm,side})=>{leg.rotation.x=swing*side;arm.rotation.x=-swing*side;});
    if (!blocked) {
      astronaut.position.x = proposed.x;
      astronaut.position.z = proposed.z;
    }

    astronaut.rotation.y = state.playerYaw;

    // 跳躍物理
    if (input.jump && astronaut.position.y <= 0.01) {
      state.playerVelocityY = 5.6;
      playTone(420, 0.09);
    }
    state.playerVelocityY -= 14 * dt;
    astronaut.position.y = Math.max(0, astronaut.position.y + state.playerVelocityY * dt);
    if (astronaut.position.y === 0) state.playerVelocityY = 0;

    updateNearby();
  }
}

const clock = new THREE.Clock();
let lastSave=stats().seconds,lastHud=0;
function animate() {
  requestAnimationFrame(animate);
  const elapsed=clock.getDelta(),dt = Math.min(elapsed, 0.04);
  syncControls();
  if(state.mode!=="menu"&&!state.paused&&!document.hidden){
    stats().seconds+=Math.min(elapsed,.3);
    if(stats().seconds-lastSave>=10){lastSave=stats().seconds;saveProgress();}
  }
  if(state.paused){audio.thrust(0);audio.ambience(null);renderer.render(scene,camera);return;}
  updateMovement(dt);
  updateCamera();
  updateNoseShield();
  audio.thrust(document.hidden?0:state.engineLevel);
  const now=performance.now(),current=planets.find(p=>p.id===state.current);
  effects.update(dt,now,rocket,qualityProfiles[quality].particles&&(state.mode==="flight"&&state.engineLevel>.85||state.mode==="landing"&&!state.cinematic),qualityProfiles[quality].particles&&state.mode==="landing"&&state.cinematic&&surfaceGroup?.visible&&rocket.position.y<7,!!surfaceGroup?.visible,current?.type==="rocky",state.view==="first");
  effects.walkDust(dt,astronaut.position,qualityProfiles[quality].particles&&state.mode==="explore"&&state.walking&&current?.type==="rocky",current?.color);
  audio.ambience(state.mode==="explore"&&!uiBlocked()&&!document.hidden?state.current:null);
  if(qualityProfiles[quality].particles&&surfaceGroup?.visible)airyObjects.forEach((o,i)=>{o.position.y+=Math.sin(now*.0006+i)*dt*.14;o.rotation.y+=dt*.025;});
  if(now-lastHud>100){lastHud=now;updateTelemetry();}

  stars.rotation.y += 0.00006;
  planetMeshes.forEach((m, id) => {
    // 金星逆向自轉
    m.rotation.y += id === "venus" ? -0.0012 : 0.0018;
  });
  markerObjects.forEach((m, i) => {
    m.userData.orb.position.y=Math.sin(performance.now()*.0025+i)*.16;
    m.userData.orb.rotation.y+=.016;
  });

  renderer.render(scene, camera);
}

function updateTelemetry(){
  $("time-counter").textContent=formatDuration(stats().seconds);
  if(state.mode!=="flight")return;
  const heading=((Math.round(-rocket.rotation.y*180/Math.PI)%360)+360)%360;
  const h=String(heading).padStart(3,"0")+"°";
  const target=state.target?planetPositions.get(state.target):null;
  const dist=target?Math.hypot(target.x-rocket.position.x,target.z-rocket.position.z).toFixed(1):"—";
  $("radar-heading-value").textContent=h;$("cockpit-heading").textContent=h;
  $("radar-distance").textContent=dist;$("cockpit-distance").textContent=dist;
  $("cockpit-speed").textContent=state.speed.toFixed(1);
  $("cockpit-target").textContent=state.target?planets.find(p=>p.id===state.target)?.name||"自由航行":"自由航行";
  $("cockpit-engine").textContent=state.engineLevel>.85?"加速":state.engineLevel>0?"航行":"待機";
  $("thrust-bars").style.setProperty("--thrust",String(Math.round(state.engineLevel*100))+"%");
  if(!$("radar-content").classList.contains("hidden"))drawMap($("radar-map"),planets,planetPositions,rocket,state.currentNavPoints,state.target,state.progress);
}

const tutorialSteps=[
  {title:"駕駛你的火箭",text:touchDevice?"拖動左下搖桿，上下前進／後退，左右旋轉。按住右側加速。點右上視角按鈕切換第一／第三人稱，第三人稱在空白畫面滑動觀察。":"使用 W / S 控制前後，A / D 旋轉火箭，Shift 加速。第三人稱按住滑鼠左鍵可上下左右觀察；V 或右上視角按鈕可切換第一與第三人稱，第一人稱固定看向前方。",art:touchDevice?'<div class="tutorial-route"><span>🎮</span><i></i><span>🚀</span></div>':'<div class="tutorial-keys"><kbd>W</kbd><div><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><kbd>V</kbd></div>'},
  {title:"前往一顆行星",text:"點擊左側星際導航標籤展開清單，再選擇目的地，平面虛線會避開行星和太陽。點擊自動航行，或自行駕駛；接近星球後按登陸／停靠。右側雷達可以確認位置。",art:'<div class="tutorial-route"><span>🚀</span><i></i><span>🪐</span></div>'},
  {title:"探索、答題與取得稱號",text:touchDevice?"用搖桿在地表或研究平台尋找三座發光知識站，靠近後點「閱讀」。可用跳躍按鈕及視角按鈕。讀完三個知識點並通過測驗才能返回太空。完成八顆行星會接到最後的三題挑戰。":"在地表或研究平台尋找三座發光知識站，靠近按 E。按 V 或視角按鈕也可切換太空人第一／第三人稱。讀完三個知識點並通過小測驗後才能返回太空。完成八顆行星會接到最後的三題挑戰。",art:'<div class="tutorial-route"><span>✦</span><i></i><span>✓</span><i></i><span>🏅</span></div>'}
];
function showTutorial(index){
  state.tutorialOpen=true;const item=tutorialSteps[index];
  openModal(`<div class="eyebrow">飛行員新手教學・${index+1}/3</div><div class="tutorial-art">${item.art}</div><h2>${item.title}</h2><p>${item.text}</p><div class="tutorial-dots">${tutorialSteps.map((_,i)=>`<i class="${i===index?"active":""}"></i>`).join("")}</div><button id="tutorial-next" class="primary-btn">${index===2?"完成教學・開始探索":"下一步"}</button><button id="tutorial-skip" class="secondary-btn">略過教學</button>`);
  const done=()=>{stats().tutorialDone=true;state.tutorialOpen=false;saveProgress();closeModal();$("bottom-tip").textContent="點擊左側星際導航標籤，選擇任一行星，開始探索！";};
  $("tutorial-next").addEventListener("click",()=>index===2?done():showTutorial(index+1));
  $("tutorial-skip").addEventListener("click",done);
}
function pauseMission(){
  if(!["flight","explore"].includes(state.mode)||uiBlocked()||state.paused)return;
  state.paused=true;resetTouch();state.keys={};state.dragging=false;state.engineLevel=0;state.speed=0;canvas.classList.remove("dragging");audio.thrust(0);music.setVisible(false);saveProgress();
  $("pause-summary").textContent=`已探索 ${completedCount()} / 8 顆行星，收集 ${collectedFacts()} / 24 個知識點。探索時間 ${formatDuration(stats().seconds)}。`;
  $("reset-confirmation").classList.add("hidden");$("reset-request").classList.remove("hidden");
  $("pause-modal").classList.remove("hidden");
}
function resumeMission(){
  state.paused=false;state.keys={};$("pause-modal").classList.add("hidden");$("help-modal").classList.add("hidden");music.setVisible(!document.hidden);
}
function resetMission(){
  if(!state.paused||$("reset-confirmation").classList.contains("hidden"))return;
  resumeMission();state.progress={missionStats:missionStats({})};lastSave=0;state.current=null;state.target=null;state.view="third";state.shieldImpactUntil=0;state.cinematic=false;state.navigating=false;state.tutorialOpen=false;
  clearNavigationRoute();effects.clearPrints();if(surfaceGroup)surfaceGroup.visible=false;
  scene.background.set(0x070c1e);scene.fog.color.copy(scene.background);scene.fog.density=.0018;surfaceDirLight.color.set(0xfff1d6);
  music.stop();saveProgress();updateCounter();createStartScreen();
}
function downloadCertificate(){
  const result=finalResult(state.progress.finalChallenge);if(!result||completedCount()!==8)return;
  const c=document.createElement("canvas");makeCertificate(c,result.award,result.score,collectedFacts(),formatDuration(stats().seconds),explorerName());
  const a=document.createElement("a");a.download="星際探險證書.png";a.href=c.toDataURL("image/png");a.click();
}

// =========================================================================
// 事件監聽器
// =========================================================================
function toggleView(){
  if(!["flight","explore"].includes(state.mode)||state.paused||uiBlocked())return;
  state.view=state.view==="third"?"first":"third";
  state.dragging=false;resetTouchCamera();canvas.classList.remove("dragging");
  audio.cue("switch");updateCamera();updateNoseShield();syncControls();
  const place=state.mode==="flight"?"駕駛艙":"太空人";
  showMessage(state.view==="first"?`👁️ ${place}第一人稱・視角鎖定`:"已切換為第三人稱跟隨視角",1100);
}
$("view-toggle").addEventListener("click",toggleView);
window.addEventListener("keydown", (e) => {
  if(e.code==="Escape"){
    e.preventDefault();if(e.repeat)return;
    if(settingsOpen()){setSettingsOpen(false);return;}
    if(!$("help-modal").classList.contains("hidden")){$("help-modal").classList.add("hidden");return;}
    if(state.paused){resumeMission();return;}
    if(!$("handbook").classList.contains("hidden")){$("handbook").classList.add("hidden");return;}
    if(!$("modal-layer").classList.contains("hidden")){
      if(state.mode==="knowledge"){closeModal();setMode("explore");}
      else if(["flight","explore"].includes(state.mode)&&stats().tutorialDone)closeModal();
      return;
    }
    if(["flight","explore"].includes(state.mode))pauseMission();
    return;
  }
  if(e.target instanceof HTMLInputElement||uiBlocked()||state.paused)return;
  state.keys[e.code] = true;
  if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  if (e.code === "KeyV" && !e.repeat && ["flight","explore"].includes(state.mode)) {
    toggleView();
  }
  if (e.code === "KeyE" && !e.repeat) interact();
});
window.addEventListener("keyup", (e) => {state.keys[e.code]=false;});
window.addEventListener("blur",()=>{resetTouch();state.keys={};state.dragging=false;state.engineLevel=0;audio.thrust(0);audio.ambience(null);canvas.classList.remove("dragging");});
document.addEventListener("visibilitychange",()=>{if(document.hidden){resetTouch();state.keys={};audio.thrust(0);audio.ambience(null);saveProgress();}music.setVisible(!document.hidden&&!state.paused);});
window.addEventListener("pagehide",()=>{resetTouch();saveProgress();});
window.addEventListener("pointerdown",()=>{if(music.blocked)music.sync();});
window.addEventListener("keydown",()=>{if(music.blocked)music.sync();});

canvas.addEventListener("mousedown", (e) => {
  if (
    e.button === 0 &&
    (state.mode === "explore" || state.mode === "flight") &&
    state.view === "third" &&
    !uiBlocked()&&!state.paused
  ) {
    state.dragging = true;
    canvas.classList.add("dragging");
  }
});
window.addEventListener("mouseup", () => {
  state.dragging = false;
  canvas.classList.remove("dragging");
});
window.addEventListener("mousemove", (e) => {
  if (state.view!=="third" || !state.dragging || !(e.buttons&1) || uiBlocked() || state.paused) {state.dragging=false;canvas.classList.remove("dragging");return;}
  rotateCameraDrag(e.movementX,e.movementY);
});
function rotateCameraDrag(dx,dy){
  if (state.mode === "explore") {
    state.yaw -= dx * 0.0045;
    state.pitch = THREE.MathUtils.clamp(state.pitch + dy * 0.004, -0.15, 0.85);
  } else if (state.mode === "flight") {
    state.flightCamYaw -= dx * 0.0045;
    state.flightCamPitch = THREE.MathUtils.clamp(
      state.flightCamPitch + dy * 0.004,
      -0.45,
      1.15
    );
  }
}
let cameraTouchX=0,cameraTouchY=0;
canvas.addEventListener("pointerdown",e=>{
  if(!mobileMovement()||e.pointerType==="mouse"||state.view!=="third"||touchCameraPointer!==null)return;
  e.preventDefault();touchCameraPointer=e.pointerId;cameraTouchX=e.clientX;cameraTouchY=e.clientY;
  try{canvas.setPointerCapture?.(e.pointerId);}catch{}
});
canvas.addEventListener("pointermove",e=>{
  if(e.pointerId!==touchCameraPointer)return;
  if(!mobileMovement()||state.view!=="third"){resetTouchCamera();return;}
  e.preventDefault();rotateCameraDrag(e.clientX-cameraTouchX,e.clientY-cameraTouchY);
  cameraTouchX=e.clientX;cameraTouchY=e.clientY;
});
for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,e=>{if(e.pointerId===touchCameraPointer)resetTouchCamera();});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("resize",updateDevice);
globalThis.visualViewport?.addEventListener("resize",resizeScene);
globalThis.matchMedia?.("(pointer: coarse)")?.addEventListener?.("change",updateDevice);

$("land-btn").addEventListener("click", () => {
  const planet=planets.find(p=>p.id===state.target);
  if(!planet||state.mode!=="flight"||uiBlocked()||findNearbyPlanet()?.id===planet.id)return;
  startAutoNavigation();
});

$("approach-land-btn").addEventListener("click", () => {
  const planet = planets.find((p) => p.id === state.approachedPlanetId);
  if (planet) beginLandingSequence(planet);
});

$("radar-toggle").addEventListener("click",()=>{const hidden=$("radar-content").classList.toggle("hidden");$("radar-toggle").textContent=hidden?"展開":"收合";$("radar-toggle").setAttribute("aria-expanded",String(!hidden));});
$("nav-toggle").addEventListener("click",()=>{if(!uiBlocked()&&!state.paused)setNavOpen(!state.navOpen);});
$("settings-toggle").addEventListener("click",()=>{
  if(settingsOpen()){setSettingsOpen(false);return;}
  if(!uiBlocked()&&!state.paused)setSettingsOpen(true);
});
$("quality-select").value=quality;
$("quality-select").addEventListener("change",e=>applyQuality(e.target.value));
$("settings-close").addEventListener("click",()=>setSettingsOpen(false));
document.addEventListener("pointerdown",e=>{
  if(settingsOpen()&&!$("settings-menu").contains(e.target)&&!$("settings-toggle").contains(e.target))setSettingsOpen(false);
});
$("pause-btn").addEventListener("click",()=>{setSettingsOpen(false);pauseMission();});
$("resume-btn").addEventListener("click",resumeMission);
$("pause-help").addEventListener("click",()=>$("help-modal").classList.remove("hidden"));
$("reset-request").addEventListener("click",()=>{$("reset-confirmation").classList.remove("hidden");$("reset-request").classList.add("hidden");});
$("reset-cancel").addEventListener("click",()=>{$("reset-confirmation").classList.add("hidden");$("reset-request").classList.remove("hidden");});
$("reset-confirm").addEventListener("click",resetMission);
$("quiz-start-btn").addEventListener("click", startQuiz);
$("return-btn").addEventListener("click", returnToRocket);
$("sun-info-btn").addEventListener("click",()=>{if(isNearSun()&&!uiBlocked())showSunKnowledgeModal();});
$("handbook-btn").addEventListener("click",()=>{if(["flight","explore"].includes(state.mode)&&!uiBlocked())openHandbook();});
$("close-handbook").addEventListener("click", () => {state.keys={};$("handbook").classList.add("hidden");});
$("help-btn").addEventListener("click", () => {setSettingsOpen(false);$("help-modal").classList.remove("hidden");});
document
  .querySelectorAll(".close-help")
  .forEach((b) => b.addEventListener("click", () => $("help-modal").classList.add("hidden")));

$("sound-btn").addEventListener("click", () => {
  audio.unlock();audio.setSettings(!audio.enabled,audio.volume);state.sound=audio.enabled;audioUI();
  if(audio.enabled)audio.cue("click");
});

$("volume-control").addEventListener("input",e=>{audio.unlock();audio.setSettings(audio.enabled,Number(e.target.value)/100);audioUI();});
audioUI();
$("music-btn").addEventListener("click",()=>music.setEnabled(!music.enabled));
$("music-volume").addEventListener("input",e=>music.setVolume(Number(e.target.value)/100));
musicUI();
$("modal-layer").addEventListener("click", (e) => {
  if (e.target === $("modal-layer") && state.mode !== "quiz" && state.mode !== "menu" && state.mode !== "final" && !state.tutorialOpen) {
    closeModal();
    if (state.mode === "knowledge") setMode("explore");
  }
});

function createStartScreen() {
  setMode("menu");
  solarGroup.visible = true;
  if (surfaceGroup) surfaceGroup.visible = false;
  rocket.visible = false;
  astronaut.visible = false;

  openModal(`
    <div class="start-art"><div class="start-orbit"></div><span>🚀</span></div>
    <div class="eyebrow">太陽系探索任務</div>
    <h2>宇宙小旅行：星際探險隊</h2>
    <p>歡迎來到 3D 太陽系探索教育遊戲！你將扮演一名太空探索員，駕駛火箭拜訪太陽系的八大行星，探索行星知識並挑戰星球問答！完成八大行星後，還有三題最終挑戰等著你。</p>
    <div class="menu-stats"><span><b>8</b>顆行星</span><span><b>24</b>個知識點</span><span><b>27</b>道挑戰題</span></div>
    <p class="save-status">${completedCount()||collectedFacts()?`本機已儲存：${completedCount()}/8 行星・${collectedFacts()}/24 知識點`:"探索紀錄會自動儲存在此瀏覽器。"}</p>
    <button id="start-btn" class="primary-btn">${completedCount()||collectedFacts()?"繼續太空旅行":"開始太空旅行"}</button>
    <button id="start-help" class="secondary-btn">先看操作說明</button>
  `);
  $("start-btn").addEventListener("click", () => {
    closeModal();
    startGame();
  });
  $("start-help").addEventListener("click", () => $("help-modal").classList.remove("hidden"));
}

updateCounter();
createStartScreen();
animate();
