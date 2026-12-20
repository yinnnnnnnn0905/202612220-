// 原創教學示意圖與提示（圖形不是精確比例或真實照片）。
export const factVisuals = {
  mercury:[
    ["orbit","水星 88 天","地球 365 天","公轉一圈就是一年","比較兩條軌道的大小與公轉時間。"],
    ["craters","撞擊物","水星地表","缺乏濃厚大氣層","想想大氣層能否阻擋小天體。"],
    ["temperature","白天 約 430°C","夜晚 約 -180°C","大氣層很稀薄","想像沒有保暖外套時，熱量會如何散失。"]
  ],
  venus:[
    ["greenhouse","吸收陽光","熱量不易散出","濃厚二氧化碳大氣","離太陽最近，不一定是表面最熱。"],
    ["cloud","太陽光","硫酸雲層反射","在地球看來明亮","雲層會把許多陽光反射回去。"],
    ["rotation","金星：反向自轉","地球：一般自轉","自轉方向不同","金星的自轉方向和地球相反。"]
  ],
  earth:[
    ["water","約 70% 海洋","約 30% 陸地","藍色星球","從太空看，哪一種顏色占最多？"],
    ["conditions","適合的溫度","液態水","大氣層","生命需要適合的環境，而非只有距離太陽的遠近。"],
    ["moon","地球","月球","反射太陽光・引力影響潮汐","月球不是恆星，本身不會發出可見光。"]
  ],
  mars:[
    ["rust","含鐵岩石","氧化作用","橘紅色表面","想想鐵生鏽後的顏色。"],
    ["mountain","奧林帕斯山 >21 km","聖母峰 約 8.8 km","比較高度（示意）","火星的巨大火山比地球最高峰更高。"],
    ["rover","火衛一","火衛二","探測車尋找過去的水","科學家透過探測車觀察火星環境。"]
  ],
  jupiter:[
    ["size","木星","地球（比較）","木星體積最大","思考哪顆是八大行星中最大的。"],
    ["storm","木星大紅斑","持續多年的風暴","不是固體地形","大紅斑位於大氣中，而非岩石地面。"],
    ["giant","氫氣與氦氣","越深入壓力越大","研究平台為遊戲想像","木星沒有像地球那樣能站立的固體表面。"]
  ],
  saturn:[
    ["rings","冰塊","岩石與塵埃","許多碎片組成光環","遠看像一個圓盤，近看其實是許多碎片。"],
    ["density","平均密度較小：土星","水","密度比較（概念示意）","比較平均密度，而不是行星的大小。"],
    ["moon","土星","泰坦（土衛六）","許多天然衛星","最大的土星衛星是泰坦。"]
  ],
  uranus:[
    ["spectrum","紅光被吸收","藍綠光較多","甲烷影響外觀","甲烷讓天王星的藍綠色特別明顯。"],
    ["tilt","一般行星","天王星 約 98°","側躺的自轉軸","觀察自轉軸相對軌道面的方向。"],
    ["ice","水","氨","甲烷・冰巨行星","冰巨行星內部含有較多水、氨與甲烷等物質。"]
  ],
  neptune:[
    ["distance","地球","海王星","海王星位於八大行星最外側","哪顆行星離太陽最遠？"],
    ["wind","高速大氣風","海王星","最高約 2,100 km/h","距離太陽遙遠，不代表大氣一定平靜。"],
    ["discovery","觀察天王星軌道","數學預測","望遠鏡找到海王星","科學家先用數學預測，再用望遠鏡驗證。"]
  ]
};

export function factHint(id,index){return factVisuals[id]?.[index]?.[4] || "回想知識站中提到的重點。";}

export function drawFactDiagram(canvas,planet,index){
  const v=factVisuals[planet.id][index], [kind,a,b,c]=v;
  const ctx=canvas.getContext("2d"); if(!ctx)return;
  canvas.width=760;canvas.height=250;
  const w=760,h=250, tint="#"+planet.color.toString(16).padStart(6,"0");
  ctx.clearRect(0,0,w,h);
  const gradient=ctx.createLinearGradient(0,0,w,h);gradient.addColorStop(0,"#142942");gradient.addColorStop(1,"#091727");ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  function label(text,x,y,size=20,col="#e4f2ff"){ctx.fillStyle=col;ctx.textAlign="center";ctx.textBaseline="middle";ctx.font=`600 ${size}px "Noto Sans TC",sans-serif`;ctx.fillText(text,x,y,340);}
  function circle(x,y,r,col){ctx.beginPath();ctx.fillStyle=col;ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  function line(x,y,x2,y2,col="#9fdaf2",wide=3){ctx.strokeStyle=col;ctx.lineWidth=wide;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();}
  function arrow(x,y,x2,y2,col="#bceaff"){line(x,y,x2,y2,col,4);const ang=Math.atan2(y2-y,x2-x);line(x2,y2,x2-12*Math.cos(ang-.55),y2-12*Math.sin(ang-.55),col,4);line(x2,y2,x2-12*Math.cos(ang+.55),y2-12*Math.sin(ang+.55),col,4);}
  function orbit(x,y,rx,ry,col="#6c8dba"){ctx.beginPath();ctx.strokeStyle=col;ctx.lineWidth=3;ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.stroke();}
  function sphere(x,y,r,col=tint){const g=ctx.createRadialGradient(x-r*.32,y-r*.35,2,x,y,r);g.addColorStop(0,"#f0e9dc");g.addColorStop(.4,col);g.addColorStop(1,"#172339");circle(x,y,r,g);}
  function band(x,y,width,height,col){ctx.fillStyle=col;ctx.fillRect(x,y,width,height);}
  if(kind==="orbit"||kind==="distance"){
    circle(380,105,21,"#ffcd69");orbit(380,105,92,37);orbit(380,105,265,76);sphere(472,105,12,kind==="orbit"?tint:"#71bafa");sphere(115,105,17,kind==="orbit"?"#71bafa":tint);label(a,570,184);label(b,190,184);
  }else if(kind==="craters"){
    band(68,133,624,29,"#777d89");[170,340,550].forEach((x,i)=>{orbit(x,133,37+i*5,10,"#b8b9b9");circle(x,135,12,"#424956");});
    arrow(298,34,340,114,"#ffcf78");circle(290,25,12,"#b6afa4");label(a,225,32);label(b,570,175);
  }else if(kind==="temperature"||kind==="mountain"||kind==="density"){
    const isTemp=kind==="temperature";const isMountain=kind==="mountain";
    if(isTemp){line(300,32,300,180,"#cbd8e6",2);band(300,57,344,41,"#ff9970");band(156,124,144,41,"#78b7ff");label("0°C",300,194,16);label(a,468,76,18);label(b,172,111,17);}else{band(115,56,isMountain?500:315,47,"#8cd9e1");band(115,131,isMountain?210:455,47,"#668add");label(a,365,79);label(b,365,155);}
  }else if(kind==="greenhouse"||kind==="cloud"){
    sphere(385,125,65,tint);orbit(385,125,87,87,"#e5d59b");circle(112,55,25,"#ffdc78");arrow(145,70,310,115,"#ffe090");
    if(kind==="cloud"){arrow(322,80,205,30,"#fff5bf");arrow(345,65,310,15,"#fff5bf");}else{arrow(445,126,515,64,"#ff9870");arrow(515,64,454,114,"#ff9870");}
    label(a,175,170);label(b,596,170);
  }else if(kind==="rotation"||kind==="tilt"){
    sphere(223,96,48,tint);sphere(535,96,48,"#71a9d8");
    if(kind==="tilt"){line(223,30,223,162,"#c4ecff",5);line(466,85,603,107,"#ffda86",5);}else{orbit(223,96,65,20);arrow(172,84,150,97);orbit(535,96,65,20);arrow(589,84,612,98);}
    label(a,223,183);label(b,535,183);
  }else if(kind==="water"){
    circle(380,101,68,"#4fa7ed");ctx.fillStyle="#6fd1a2";ctx.beginPath();ctx.moveTo(380,101);ctx.arc(380,101,68,-Math.PI/2,-Math.PI/2+Math.PI*.6);ctx.closePath();ctx.fill();label(a,185,103);label(b,580,103);
  }else if(kind==="conditions"||kind==="ice"||kind==="discovery"||kind==="rust"){
    [a,b,c].forEach((s,i)=>{let x=126+i*254;circle(x,91,47,["#345d7a","#2f747d","#645c87"][i]);label((kind==="conditions"?["☀","≈","◌"]:kind==="ice"?["H₂O","NH₃","CH₄"]:kind==="rust"?["Fe","O₂","Fe＋O"]:["◉","∑","⌕"])[i],x,90,kind==="ice"?28:32);label(s,x,159,17);if(i<2)arrow(x+57,91,x+192,91);});
  }else if(kind==="moon"){
    sphere(335,106,63,tint);orbit(335,106,170,76);sphere(504,106,22,"#acb8c9");label(a,335,186);label(b,550,150);
  }else if(kind==="rover"){
    circle(190,49,16,"#bbbdc4");circle(570,41,12,"#939bac");label(a,190,80);label(b,570,74);band(284,118,192,49,"#a7bde7");band(355,88,13,33,"#a7bde7");band(350,83,46,13,"#b3dded");[309,380,450].forEach(x=>circle(x,174,19,"#394961"));
  }else if(kind==="size"){
    sphere(265,106,77,tint);sphere(535,106,15,"#5ebaff");label(a,265,199);label(b,535,150);
  }else if(kind==="storm"||kind==="wind"){
    for(let i=0;i<6;i++)band(75,43+25*i,610,21,i%2?tint:"#708aac");
    if(kind==="storm"){for(let i=0;i<5;i++){ctx.beginPath();ctx.fillStyle=i%2?"#ffae7d":"#b95842";ctx.ellipse(405,115,111-15*i,45-6*i,0,0,Math.PI*2);ctx.fill();}}else{for(let i=0;i<3;i++)arrow(150+30*i,78+38*i,590-20*i,78+38*i,"#cdefff");}
    label(a,380,30);
  }else if(kind==="giant"){
    sphere(380,104,70,tint);for(let i=0;i<4;i++)orbit(380,104,63-12*i,63-12*i,"#d1e8f066");band(305,27,150,13,"#90e8e5");label(a,160,90);label(b,595,130);
  }else if(kind==="rings"){
    sphere(380,103,54,tint);orbit(380,103,124,33,"#e9d2a1");orbit(380,103,141,42,"#b9a77e");for(let i=0;i<15;i++){let t=i*2.4;circle(380+Math.cos(t)*137,103+Math.sin(t)*40,3+i%4,"#f1e5cf");}label(a,160,175);label(b,590,175);
  }else if(kind==="spectrum"){
    sphere(380,108,65,"#83d7df");arrow(100,67,300,87,"#ff7c78");line(289,79,303,93,"#ff7c78");line(289,93,303,79,"#ff7c78");arrow(456,90,650,53,"#70d3ff");arrow(458,124,650,161,"#7de1a6");label(a,175,180);label(b,590,202);
  }else{sphere(380,105,58,tint);label(a,165,105);label(b,590,105);}
  if(!["conditions","ice","discovery","rust"].includes(kind))label(c,380,228,18,"#a9d8eb");
}
