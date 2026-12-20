// 由相同的世界座標繪製 2D 雷達；距離與速度皆為遊戲單位。
export function drawMap(canvas,planets,positions,rocket,route,target,progress){
  const ctx=canvas.getContext("2d");if(!ctx)return;
  const w=canvas.width,h=canvas.height,cx=w/2,cy=h/2,scale=Math.min(w,h)*.44/98;
  const xy=(x,z)=>[cx+x*scale,cy+z*scale];
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle="#071724";ctx.fillRect(0,0,w,h);
  ctx.strokeStyle="#5192a634";ctx.lineWidth=1;
  for(let i=1;i<=4;i++){ctx.beginPath();ctx.arc(cx,cy,i*22*scale,0,Math.PI*2);ctx.stroke();}
  ctx.beginPath();ctx.moveTo(cx,0);ctx.lineTo(cx,h);ctx.moveTo(0,cy);ctx.lineTo(w,cy);ctx.stroke();
  for(const p of planets){ctx.beginPath();ctx.arc(cx,cy,p.distance*scale,0,Math.PI*2);ctx.strokeStyle="#49708b63";ctx.stroke();}
  if(route.length>1){ctx.beginPath();ctx.strokeStyle="#6de6de";ctx.lineWidth=2;ctx.setLineDash([5,4]);route.forEach((p,i)=>{const [x,y]=xy(p.x,p.z);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();ctx.setLineDash([]);}
  ctx.beginPath();ctx.arc(cx,cy,5,0,Math.PI*2);ctx.fillStyle="#ffd17b";ctx.fill();
  for(const p of planets){const pos=positions.get(p.id),[x,y]=xy(pos.x,pos.z);ctx.beginPath();ctx.arc(x,y,Math.max(3,p.size*scale),0,Math.PI*2);ctx.fillStyle="#"+p.color.toString(16).padStart(6,"0");ctx.fill();if(p.id===target){ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.strokeStyle="#b1f7f1";ctx.stroke();}ctx.fillStyle=progress[p.id]?.quiz?"#7fe9b8":"#d1e4f2";ctx.font="bold 13px sans-serif";const label=p.name+(progress[p.id]?.quiz?"✓":""),labelW=ctx.measureText(label)?.width??label.length*13;const lx=x+8+labelW>w-3?Math.max(3,x-labelW-8):x+8,ly=Math.max(13,Math.min(h-4,y-6));ctx.lineWidth=3;ctx.strokeStyle="#071724";ctx.strokeText(label,lx,ly);ctx.fillText(label,lx,ly);}
  const [x,y]=xy(rocket.position.x,rocket.position.z),heading=-rocket.rotation.y;
  ctx.save();ctx.translate(x,y);ctx.rotate(heading);ctx.beginPath();ctx.moveTo(8,0);ctx.lineTo(-5,-4.5);ctx.lineTo(-2,0);ctx.lineTo(-5,4.5);ctx.closePath();ctx.fillStyle="#efffff";ctx.fill();ctx.restore();
}
export function makeCertificate(canvas,award,score,facts,time,name=""){
  canvas.width=1200;canvas.height=800;const ctx=canvas.getContext("2d");if(!ctx)return;
  const g=ctx.createLinearGradient(0,0,1200,800);g.addColorStop(0,"#102b46");g.addColorStop(1,"#081629");ctx.fillStyle=g;ctx.fillRect(0,0,1200,800);
  ctx.strokeStyle=award.color;ctx.lineWidth=5;ctx.strokeRect(32,32,1136,736);ctx.strokeStyle="#83a4ba";ctx.lineWidth=1.5;ctx.strokeRect(48,48,1104,704);
  for(let i=0;i<90;i++){let x=70+((i*127.31)%1060),y=70+((i*91.7)%650);ctx.fillStyle="#95d8f280";ctx.beginPath();ctx.arc(x,y,1+i%3*.4,0,Math.PI*2);ctx.fill();}
  function t(s,y,size,col="#f0f7ff",weight=600){ctx.fillStyle=col;ctx.font=`${weight} ${size}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;ctx.textAlign="center";ctx.fillText(s,600,y,1060);}
  t("宇宙小旅行｜星際探險隊",115,29,"#bfe6f1");t("星 際 探 險 證 書",188,48);
  ctx.beginPath();ctx.arc(600,300,84,0,Math.PI*2);ctx.lineWidth=3;ctx.strokeStyle=award.color;ctx.stroke();t(award.icon,332,86,award.color);
  t(award.name,432,62,award.color,800);t(name?("授予探險員："+name):"授予星際探險員",490,34);t("完成八大行星探索及最終綜合挑戰",532,24);
  t(`行星 8 / 8    知識站 ${facts} / 24    最終答對 ${score} / 3`,580,26,"#deefff");
  t(`探索時間  ${time}`,621,25,"#aadec9");t("星際指揮中心・學習成果紀錄",714,24,"#9fbfda");
}
