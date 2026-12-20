// NASA/NSSDC Planetary Fact Sheet (metric), rounded values.
// https://nssdc.gsfc.nasa.gov/planetary/factsheet/
// Giant planet temperatures refer to atmospheric reference levels, not ground.
export const planetMetrics={
  mercury:[4879,88,167],venus:[12104,224.7,464],earth:[12756,365.2,15],
  mars:[6792,687,-65],jupiter:[142984,4331,-110],saturn:[120536,10747,-140],
  uranus:[51118,30589,-195],neptune:[49528,59800,-200]
};
export const comparisonMetrics={
  diameter:{title:"行星直徑",unit:"公里",index:0,scale:142984,format:v=>Math.round(v).toLocaleString("zh-TW")},
  orbit:{title:"公轉一圈",unit:"地球日",index:1,scale:59800,format:v=>v.toLocaleString("zh-TW")},
  temperature:{title:"平均溫度",unit:"°C",index:2,scale:500,format:v=>String(v)}
};
export function comparisonRows(planets,metric){
  const m=comparisonMetrics[metric]||comparisonMetrics.diameter;
  return planets.map(p=>{const value=planetMetrics[p.id][m.index];return {...p,value,display:m.format(value),width:Math.abs(value)/m.scale*100};});
}
export function cleanExplorerName(value){return typeof value==="string"?Array.from(value.replace(/[\u0000-\u001f\u007f]/g,"").trim()).slice(0,20).join(""):"";}
export function achievementList(progress,planets,finalResult){
  const visited=planets.filter(p=>progress[p.id]?.quiz).length;
  const facts=planets.reduce((n,p)=>n+(progress[p.id]?.facts?.length||0),0);
  const rocky=planets.filter(p=>p.type==="rocky").every(p=>progress[p.id]?.quiz);
  const giants=planets.filter(p=>p.type==="giant").every(p=>progress[p.id]?.quiz);
  return [
    {title:"初次出航",detail:"完成第一顆行星",icon:"✦",done:visited>=1},
    {title:"知識收藏家",detail:"蒐集全部 24 個知識點",icon:"▤",done:facts===24},
    {title:"岩石地質學家",detail:"完成四顆岩石行星",icon:"◆",done:rocky},
    {title:"雲端觀測員",detail:"完成四顆巨行星",icon:"◉",done:giants},
    {title:"太陽系全制霸",detail:"完成全部八顆行星",icon:"✷",done:visited===8},
    {title:"完美領航",detail:"最終挑戰三題全對",icon:"✵",done:finalResult?.score===3},
    {title:"神祕彩蛋",detail:progress.sunDiscovered?"已在太陽附近閱讀恆星知識":"找到太陽附近的額外知識",icon:"☀",done:progress.sunDiscovered===true}
  ];
}
export const qualityProfiles={low:{ratio:.85,shadows:false,particles:false},medium:{ratio:1.25,shadows:true,particles:true},high:{ratio:2,shadows:true,particles:true}};
