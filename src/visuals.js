import * as THREE from "three";
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const color = n => "#"+n.toString(16).padStart(6,"0");
// 以程式生成原創卡通風格的行星紋理，而非依賴遠端圖檔。
export function planetTexture(p){
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  const rand=rng(401+p.id.split("").reduce((s,c)=>s+c.charCodeAt(0),0));
  const base=new THREE.Color(p.color), accent=new THREE.Color(p.secondaryColor||p.color);
  ctx.fillStyle=color(p.color);ctx.fillRect(0,0,w,h);
  const im=ctx.getImageData(0,0,w,h),outColor=new THREE.Color();
  const pal=p.id==="jupiter"||p.id==="saturn"||p.id==="venus"||p.type==="giant";
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w*Math.PI*2,v=y/h*Math.PI;
    const n=(Math.sin(u*5+Math.sin(v*9))*Math.sin(v*7)+.5*Math.sin(u*13+v*17)+.25*Math.cos(u*27-v*13))/1.75;
    const band=Math.sin(v*(p.id==="jupiter"?28:19)+.2*Math.sin(u*6)+.11*Math.cos(u*19));
    const k=pal?.45+.30*band+.13*n:.4+.29*n;
    const noise=(rand()-.5)*.028;
    const c=outColor.copy(base).lerp(accent,Math.max(0,Math.min(1,k))).multiplyScalar(1.07+noise+.10*n).convertLinearToSRGB();
    const i=(y*w+x)*4;im.data[i]=THREE.MathUtils.clamp(c.r*255,0,255);
    im.data[i+1]=THREE.MathUtils.clamp(c.g*255,0,255);im.data[i+2]=THREE.MathUtils.clamp(c.b*255,0,255);im.data[i+3]=255;
  }
  ctx.putImageData(im,0,0);
  if(p.id==="earth"){
    // 簡化示意大陸輪廓，綠色植被及極地冰帽。
    const shapes=[[[.08,.22],[.16,.11],[.25,.16],[.29,.29],[.24,.35],[.29,.45],[.22,.47],[.16,.34],[.10,.35]],[[.24,.49],[.34,.49],[.37,.61],[.3,.86],[.26,.77],[.21,.59]],[[.46,.25],[.51,.17],[.63,.19],[.72,.12],[.85,.23],[.87,.34],[.76,.41],[.66,.36],[.61,.44],[.56,.37],[.5,.36]],[[.45,.42],[.58,.38],[.61,.54],[.55,.69],[.5,.79],[.46,.59]],[[.78,.61],[.87,.59],[.92,.72],[.86,.78],[.77,.71]],[[.40,.08],[.46,.06],[.48,.16],[.43,.21]]];
    shapes.forEach((pts,i)=>{
      const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,"#82ba79");g.addColorStop(.44,"#438c59");g.addColorStop(.63,"#b4b16c");g.addColorStop(1,"#58865f");
      ctx.fillStyle=g;ctx.strokeStyle="#a6caa1";ctx.lineWidth=2;ctx.beginPath();
      pts.forEach(([x,y],j)=>j?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));ctx.closePath();ctx.fill();ctx.stroke();
    });
    ctx.fillStyle="#e4f4ff";ctx.fillRect(0,0,w,11);ctx.fillRect(0,h-18,w,18);
  }
  if(p.id==="mercury"||p.id==="mars"){
    for(let i=0;i<110;i++){
      const x=rand()*w,y=rand()*h,r=4+rand()*25;
      const g=ctx.createRadialGradient(x-r*.15,y+r*.14,r*.14,x,y,r);g.addColorStop(0,"#00000030");g.addColorStop(.65,"#00000016");g.addColorStop(.81,"#f9e8c55c");g.addColorStop(1,"#ffffff00");ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
  }
  if(p.id==="jupiter"){
    for(let i=0;i<6;i++){ctx.fillStyle=i%2?"#9d402d":"#c47a52";ctx.beginPath();ctx.ellipse(w*.65,h*.62,84-i*11,38-i*4,-.12,0,Math.PI*2);ctx.fill();}
  }
  if(p.id==="earth"||p.id==="venus"||p.type==="giant"){
    for(let i=0;i<95;i++){
      const x=rand()*w,y=rand()*h,rx=14+rand()*80,ry=2+rand()*13;
      ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,p.id==="earth"?"#ffffff9c":"#fff5db34");g.addColorStop(1,"#ffffff00");ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
  }
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export function groundTexture(p){
  const c=document.createElement("canvas");c.width=c.height=512;const ctx=c.getContext("2d"),rand=rng(904+p.id.charCodeAt(0)),w=c.width,h=c.height;
  const palette={mercury:[136,139,143],venus:[159,114,65],earth:[94,139,91],mars:[167,78,49]};
  const base=palette[p.id]||[95,103,114],im=ctx.getImageData(0,0,w,h);
  // 多層可平鋪的噪聲、沙粒與波紋，各岩石行星材質都不同。
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w*Math.PI*2,v=y/h*Math.PI*2;
    const waves=Math.sin(u*4+Math.cos(v*3))*Math.sin(v*6)+.35*Math.sin(u*12+v*8)+.19*Math.sin(u*36-v*24);
    const ripple=p.id==="mars"?Math.sin(v*24+u*4+Math.sin(u*3))*5:p.id==="venus"?Math.sin(u*7+Math.sin(v*5))*6:0;
    const n=waves*11+ripple+(rand()-.5)*20, i=(y*w+x)*4;
    for(let k=0;k<3;k++)im.data[i+k]=Math.max(0,Math.min(255,base[k]+n));im.data[i+3]=255;
  }
  ctx.putImageData(im,0,0);
  for(let i=0;i<2500;i++){
    const x=rand()*w,y=rand()*h,r=.4+rand()*2.5;
    ctx.fillStyle=i%2?"#00000012":p.id==="earth"?"#c0d7a333":"#ffe4bf20";ctx.beginPath();ctx.ellipse(x,y,r,r*.63,rand()*3,0,Math.PI*2);ctx.fill();
  }
  if(p.id==="mercury"){for(let i=0;i<12;i++){const x=rand()*w,y=rand()*h,r=8+rand()*17;const g=ctx.createRadialGradient(x,y,r*.15,x,y,r);g.addColorStop(0,"#151d2b24");g.addColorStop(.75,"#151d2b30");g.addColorStop(.90,"#d5d9df50");g.addColorStop(1,"#ffffff00");ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}}
  if(p.id==="venus"){for(let i=0;i<30;i++){let x=rand()*w,y=rand()*h;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<5;j++){x+=rand()*22-8;y+=rand()*13-6;ctx.lineTo(x,y);}ctx.strokeStyle="#663d2535";ctx.lineWidth=1.2;ctx.stroke();}}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(6,6);t.anisotropy=4;return t;
}
export function makeAtmosphere(radius,colorValue){
  return new THREE.Mesh(new THREE.SphereGeometry(radius*1.045,40,30),new THREE.ShaderMaterial({
    uniforms:{tint:{value:new THREE.Color(colorValue)}},
    vertexShader:`varying vec3 n;varying vec3 v;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 tint;varying vec3 n;varying vec3 v;void main(){float rim=pow(1.0-max(dot(normalize(n),normalize(v)),0.0),3.5);gl_FragColor=vec4(tint,rim*.44);}`,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  }));
}
