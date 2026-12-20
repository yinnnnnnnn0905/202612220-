export function missionStats(progress){
  const raw=progress?.missionStats;
  const firstAnswers={};
  for(const [key,value] of Object.entries(raw?.firstAnswers||{}))if(typeof value==="boolean"&&/^(mercury|venus|earth|mars|jupiter|saturn|uranus|neptune):[0-2]$/.test(key))firstAnswers[key]=value;
  return {seconds:Number.isFinite(raw?.seconds)?Math.max(0,raw.seconds):0, firstAnswers, tutorialDone:raw?.tutorialDone===true};
}
export function countFirstAnswers(stats){const values=Object.values(stats.firstAnswers);return {correct:values.filter(Boolean).length,total:values.length};}
export function rememberFirst(stats,planet,index,correct){const key=`${planet}:${index}`;if(!(key in stats.firstAnswers))stats.firstAnswers[key]=!!correct;}
export function formatDuration(seconds){const minutes=Math.floor(Math.max(0,seconds)/60);return minutes<60?`${minutes} 分 ${Math.floor(seconds%60)} 秒`:`${Math.floor(minutes/60)} 小時 ${minutes%60} 分`;}
