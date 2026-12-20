import * as THREE from "three";

export const surfaceProfiles = {
  mercury:{label:"隕石坑觀測區",detail:"灰色岩地與隕石坑・幾乎沒有濃厚大氣",fog:0x182134,light:0xffffff,accent:0xc1c8d6},
  venus:{label:"高溫環境研究區",detail:"濃厚黃褐色雲霧・極高表面溫度",fog:0x987348,light:0xffca82,accent:0xffb96c},
  earth:{label:"藍色星球基地",detail:"湖泊、植被與明亮天空",fog:0x76b0dc,light:0xe9f4ff,accent:0x75d7bd},
  mars:{label:"紅色沙漠考察區",detail:"紅色沙塵、岩石與火山地形",fog:0xb46449,light:0xffc0a0,accent:0xffbb83},
  jupiter:{label:"大紅斑觀測站",detail:"彩色雲帶與巨型風暴・虛構高空平台",fog:0xa7806b,light:0xffd4ba,accent:0xffb586},
  saturn:{label:"行星環觀測站",detail:"遠方冰岩環帶・虛構高空平台",fog:0xa49b84,light:0xffe6be,accent:0xe7d5a2},
  uranus:{label:"側躺行星觀測站",detail:"藍綠色大氣與自轉軸示意・虛構平台",fog:0x5e9ba5,light:0xaff4ed,accent:0x83f1e3},
  neptune:{label:"高速風暴觀測站",detail:"深藍色大氣與風帶・虛構高空平台",fog:0x466aa5,light:0xa0c6ff,accent:0x80b8ff}
};

function mesh(geo,color,opts={}){return new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:.76,...opts}));}
function glow(geo,color,opacity=1){return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide}));}

// 僅將細節放在探索站外緣，或在可行走區加入無碰撞的小裝飾。
export function decorateSurface(group,p,obstacles,labelSprite){
  const prof=surfaceProfiles[p.id];
  const far=(geo,color,x,y,z)=>{const obj=mesh(geo,color);obj.position.set(x,y,z);group.add(obj);return obj;};
  const airy=[];
  if(p.type==="giant"){
    const deck=glow(new THREE.RingGeometry(12.4,12.52,96),prof.accent,.8);deck.rotation.x=-Math.PI/2;deck.position.y=.025;group.add(deck);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      const panel=glow(new THREE.BoxGeometry(.5,.055,1.1),prof.accent,.72);panel.position.set(Math.cos(a)*13.25,.035,Math.sin(a)*13.25);panel.rotation.y=-a;group.add(panel);
    }
    // 每個平台有不同的儀器與特色模型，不代表真實行星地表。
    const standX=0,standZ=-7.5;
    const foot=far(new THREE.CylinderGeometry(1.0,1.25,.35,20),0x3e5672,standX,.18,standZ);
    obstacles.push({x:standX,z:standZ,radius:1.27,height:2.2});
    const lab=new THREE.Group();lab.position.set(standX,1.35,standZ);group.add(lab);
    const stem=mesh(new THREE.CylinderGeometry(.12,.23,1.2,12),0x92b4c7);stem.position.y=-.55;lab.add(stem);
    if(p.id==="jupiter"){
      for(let i=0;i<5;i++){const ring=glow(new THREE.TorusGeometry(.95-.16*i,.045,8,40),i%2?0xffca98:0xe76d55);ring.scale.y=.5;ring.rotation.x=-.4;ring.position.z=i*.018;lab.add(ring);}
      lab.rotation.y=.6;
    }else if(p.id==="saturn"){
      const ball=mesh(new THREE.SphereGeometry(.55,24,16),0xe8c28a);const ring=glow(new THREE.RingGeometry(.72,1.16,64),0xf8deae,.85);ring.rotation.x=-.94;lab.add(ball,ring);
    }else if(p.id==="uranus"){
      const ball=mesh(new THREE.SphereGeometry(.68,24,16),0x89d9e5);const axis=glow(new THREE.CylinderGeometry(.025,.025,2.1,8),0xe3fdff);axis.rotation.z=1.71;const plane=glow(new THREE.RingGeometry(.75,1,48),0x91dbe4,.55);plane.rotation.x=-Math.PI/2;lab.add(ball,axis,plane);
    }else{
      for(let i=0;i<5;i++){const ring=glow(new THREE.TorusGeometry(.35+i*.14,.035,8,32),0x87bdff,.8);ring.rotation.x=Math.PI/2;ring.position.y=i*.18-.36;lab.add(ring);}
    }
    const label=labelSprite(prof.label);label.position.set(standX,2.7,standZ);label.scale.set(4,.9,1);group.add(label);
    for(let i=0;i<14;i++){
      const a=i*2.4,r=21+i%4*4;
      const streak=glow(new THREE.SphereGeometry(1,12,8),p.id==="jupiter"?0xffb79a:prof.accent,.14);
      streak.scale.set(8+i%3*2, .32+(i%3)*.16,1.3);streak.position.set(Math.cos(a)*r,1.5+i%4,Math.sin(a)*r);streak.rotation.y=a;group.add(streak);airy.push(streak);
    }
  }else{
    // 各場景的遠景裝飾不侵入 14.3 的可走動半徑。
    if(p.id==="mercury"){
      const sun=glow(new THREE.SphereGeometry(5.2,30,20),0xffdb9a);sun.position.set(-38,19,-48);group.add(sun);
      for(let i=0;i<12;i++){const a=i*2.4,r=15.6+(i%3)*3;const pit=glow(new THREE.CircleGeometry(1.4+(i%4)*.5,36),0x454a55,.7);pit.rotation.x=-Math.PI/2;pit.position.set(Math.cos(a)*r,.022,Math.sin(a)*r);group.add(pit);}
    }else if(p.id==="venus"){
      for(let i=0;i<11;i++){const a=i*2.4,r=24+i%4*4;const cloud=glow(new THREE.SphereGeometry(1,16,10),i%2?0xeac07e:0xffc067,.22);cloud.scale.set(10,2.8,5);cloud.position.set(Math.cos(a)*r,5+i%4*2,Math.sin(a)*r);group.add(cloud);airy.push(cloud);}
      for(let i=0;i<6;i++){const a=i*Math.PI/3;const ridge=far(new THREE.ConeGeometry(5,8+i%3*2,7),0xa66035,Math.cos(a)*29,3.2,Math.sin(a)*29);ridge.rotation.y=a;}
    }else if(p.id==="earth"){
      for(let i=0;i<10;i++){const a=i*2.4,r=21+i%3*7;const cloud=glow(new THREE.SphereGeometry(1,16,10),0xe9f6ff,.73);cloud.scale.set(5+i%3,1.15,2.5);cloud.position.set(Math.cos(a)*r,10+i%3*3,Math.sin(a)*r);group.add(cloud);airy.push(cloud);}
      for(let i=0;i<11;i++){const a=i*2.4,r=16.5+i%3*2;far(new THREE.CylinderGeometry(.15,.25,1.3,8),0x89674a,Math.cos(a)*r,.65,Math.sin(a)*r);far(new THREE.IcosahedronGeometry(1.2,1),0x4e996d,Math.cos(a)*r,1.9,Math.sin(a)*r);}
      const moon=glow(new THREE.SphereGeometry(2.3,30,20),0xdde6ec);moon.position.set(34,21,-42);group.add(moon);
    }else if(p.id==="mars"){
      const rover=new THREE.Group();rover.position.set(10.5,0,0);group.add(rover);
      const body=mesh(new THREE.BoxGeometry(1.6,.5,.9),0xb9c5d2);body.position.y=.68;rover.add(body);
      for(let i=0;i<3;i++)for(let s of [-1,1]){const wheel=mesh(new THREE.CylinderGeometry(.24,.24,.23,14),0x293343);wheel.rotation.x=Math.PI/2;wheel.position.set((i-1)*.61,.27,s*.51);rover.add(wheel);}
      const mast=mesh(new THREE.BoxGeometry(.1,.75,.1),0xe0e7ec);mast.position.set(.38,1,0);rover.add(mast);const eye=mesh(new THREE.BoxGeometry(.4,.22,.26),0x496786);eye.position.set(.38,1.43,0);rover.add(eye);
      obstacles.push({x:10.5,z:0,radius:1.18,height:1.5});
      for(let i=0;i<12;i++){const a=i*2.4,r=19+i%3*4;const dust=glow(new THREE.SphereGeometry(1,12,8),0xd78566,.14);dust.scale.set(6,.5,2);dust.position.set(Math.cos(a)*r,1+i%3*.65,Math.sin(a)*r);group.add(dust);airy.push(dust);}
    }
  }
  // 更明顯的遠景輪廓：不在玩家移動範圍內新增障礙物。
  if(p.id==="mercury"){
    for(let i=0;i<7;i++){const a=i*.9;const rim=mesh(new THREE.TorusGeometry(2.1+i%3*.5,.25,7,32),0x777b85);rim.rotation.x=Math.PI/2;rim.position.set(Math.cos(a)*24,.06,Math.sin(a)*24);group.add(rim);}
  }else if(p.id==="venus"){
    for(let i=0;i<3;i++){const a=2.6+i*1.1;const plume=glow(new THREE.SphereGeometry(1,12,10),0xcda76c,.22);plume.scale.set(2.6,6,2.6);plume.position.set(Math.cos(a)*29,7,Math.sin(a)*29);group.add(plume);airy.push(plume);}
  }else if(p.id==="earth"){
    for(let i=0;i<4;i++){const ridge=far(new THREE.ConeGeometry(7,10+i*2,8),0x5d798d,-28+i*8,4,-31);ridge.castShadow=true;far(new THREE.ConeGeometry(2.7,3.4,8),0xe5edf1,-28+i*8,8+i, -31);}
  }else if(p.id==="mars"){
    const volcano=far(new THREE.CylinderGeometry(2.4,9,5.5,16),0xa6533b,-23,2.75,-19);volcano.castShadow=true;
    const top=glow(new THREE.CircleGeometry(2,32),0x71382e,.95);top.rotation.x=-Math.PI/2;top.position.set(-23,5.51,-19);group.add(top);
  }else if(p.type==="giant"){
    // 遠方觀測平台下方的分層雲帶，形狀及色彩各有特色。
    const bands=p.id==="jupiter"?[0xffc19b,0xb86d50,0xe6a576]:p.id==="saturn"?[0xe2c38c,0xece1b6,0xbaa47c]:p.id==="uranus"?[0x82d1db,0x97e5df,0x4b9eae]:[0x5279d5,0x304d9c,0x80a9e8];
    for(let i=0;i<9;i++){const a=i*2.4;const cloud=glow(new THREE.SphereGeometry(1,16,10),bands[i%3],.22);cloud.scale.set(14+i%3*4,.95,4);cloud.position.set(Math.cos(a)*33,-3-i%3*1.4,Math.sin(a)*33);cloud.rotation.y=a;group.add(cloud);airy.push(cloud);}
    if(p.id==="jupiter"){const storm=glow(new THREE.SphereGeometry(1,24,12),0xdb7758,.60);storm.scale.set(10,.25,6);storm.position.set(15,-6,-25);group.add(storm);}
    if(p.id==="neptune"){for(let i=0;i<3;i++){const band=glow(new THREE.TorusGeometry(4+i*2,.07,8,48),0x95c8ff,.42);band.rotation.x=1.28;band.position.set(-12,4+i*.4,-29);group.add(band);airy.push(band);}}
  }
  return airy;
}

// 粒子池固定容量：加速星光、停機坪粒子和地面腳印可重複使用。
export function makeEffects(scene){
  const num=46, positions=new Float32Array(num*6), traces=new THREE.BufferGeometry();
  traces.setAttribute("position",new THREE.BufferAttribute(positions,3));
  const streaks=new THREE.LineSegments(traces,new THREE.LineBasicMaterial({color:0x9de5ff,transparent:true,opacity:.62,depthWrite:false}));
  streaks.frustumCulled=false;streaks.visible=false;scene.add(streaks);
  const count=60, dustPos=new Float32Array(count*3), dustGeo=new THREE.BufferGeometry();
  dustGeo.setAttribute("position",new THREE.BufferAttribute(dustPos,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xf4c3a0,size:.19,transparent:true,opacity:.56,depthWrite:false}));dust.frustumCulled=false;dust.visible=false;scene.add(dust);
  const printMat=new THREE.MeshBasicMaterial({color:0x3e3c43,transparent:true,opacity:.30,depthWrite:false});
  const printGeo=new THREE.CircleGeometry(.15,10),prints=[];
  for(let i=0;i<38;i++){const mark=new THREE.Mesh(printGeo,printMat);mark.rotation.x=-Math.PI/2;mark.scale.set(.72,1.5,1);mark.visible=false;scene.add(mark);prints.push(mark);}
  const walkPos=new Float32Array(18*3),walkGeo=new THREE.BufferGeometry();
  walkGeo.setAttribute("position",new THREE.BufferAttribute(walkPos,3));
  const walkCloud=new THREE.Points(walkGeo,new THREE.PointsMaterial({color:0xb89b88,size:.115,transparent:true,opacity:.35,depthWrite:false}));
  walkCloud.visible=false;walkCloud.frustumCulled=false;scene.add(walkCloud);
  let walkAge=0;
  let printIndex=0,stepTime=0;
  return {
    clearPrints(){prints.forEach(p=>p.visible=false);walkCloud.visible=false;printIndex=0;stepTime=0;},
    walkDust(dt,position,active,color){
      walkCloud.visible=!!active;if(!active)return;walkAge+=dt;
      walkCloud.material.color.set(color||0xb89b88);
      for(let i=0;i<18;i++){const life=(walkAge*2+i*.13)%1,a=i*2.4;walkPos[i*3]=position.x+Math.cos(a)*(.12+life*.55);walkPos[i*3+1]=.06+life*.3;walkPos[i*3+2]=position.z+Math.sin(a)*(.12+life*.55);}
      walkGeo.attributes.position.needsUpdate=true;
    },
    step(dt,position,yaw){stepTime+=dt;if(stepTime<.24)return;stepTime=0;const mark=prints[printIndex%prints.length],side=printIndex%2?1:-1;mark.position.set(position.x+Math.cos(yaw)*.18*side,.045,position.z-Math.sin(yaw)*.18*side);mark.rotation.set(-Math.PI/2,0,-yaw);mark.visible=true;printIndex++;},
    update(dt,time,rocket,boost,groundThrust,showPrints,rocky,firstPerson){
      streaks.visible=boost;
      if(boost){const yaw=rocket.rotation.y,fx=Math.cos(yaw),fz=-Math.sin(yaw),sx=-fz,sz=fx;for(let i=0;i<num;i++){const phase=((i*.618+time*.00065)%1),along=5+phase*28,side=(Math.sin(i*12.97)*11),y=Math.cos(i*6.47)*8;const p=i*6;positions[p]=rocket.position.x+fx*along+sx*side;positions[p+1]=y;positions[p+2]=rocket.position.z+fz*along+sz*side;positions[p+3]=positions[p]-fx*(firstPerson?3.5:2.3);positions[p+4]=y;positions[p+5]=positions[p+2]-fz*(firstPerson?3.5:2.3);}traces.attributes.position.needsUpdate=true;}
      dust.visible=groundThrust;
      if(groundThrust){for(let i=0;i<count;i++){const life=(i*.173+time*.0008)%1,a=i*2.4;const r=.3+life*3.5;dustPos[i*3]=Math.cos(a)*r;dustPos[i*3+1]=.15+life*.65;dustPos[i*3+2]=Math.sin(a)*r;}dustGeo.attributes.position.needsUpdate=true;dust.material.color.set(rocky?0xe3b28b:0xa3e2f7);}
      if(!showPrints)prints.forEach(p=>p.visible=false);
    }
  };
}
