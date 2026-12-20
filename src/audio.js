// 原創合成音效：沒有外部音檔，只有一條引擎循環與共用音量控制。
export class SpaceAudio {
  constructor(){
    this.ctx=null; this.master=null; this.engine=null; this.sources=new Set();
    this.enabled=true; this.volume=.55; this.lastStep=0; this.lastCue={};
    try{const s=JSON.parse(localStorage.getItem("spaceAudioV6")||"{}"); this.enabled=s.enabled!==false; if(Number.isFinite(s.volume))this.volume=Math.max(0,Math.min(1,s.volume));}catch{}
  }
  unlock(){
    try{
      if(!this.ctx){
        this.ctx=new (window.AudioContext||window.webkitAudioContext)();
        const c=this.ctx; this.master=c.createGain(); this.master.gain.value=this.enabled?this.volume:0;
        this.master.connect(c.destination);
        const buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate), data=buffer.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
        this.noise=buffer;
        const source=c.createBufferSource(); source.buffer=buffer; source.loop=true;
        const filter=c.createBiquadFilter();filter.type="lowpass";filter.frequency.value=150;
        const gain=c.createGain();gain.gain.value=0; source.connect(filter).connect(gain).connect(this.master);
        source.start(); this.engine={source,filter,gain};
        const wind=c.createBufferSource();wind.buffer=buffer;wind.loop=true;
        const windFilter=c.createBiquadFilter();windFilter.type="bandpass";windFilter.frequency.value=240;windFilter.Q.value=.65;
        const windGain=c.createGain();windGain.gain.value=0;wind.connect(windFilter).connect(windGain).connect(this.master);wind.start();
        this.wind={filter:windFilter,gain:windGain};
      }
      if(this.ctx.state==="suspended")this.ctx.resume().catch(()=>{});
    }catch{}
  }
  setSettings(enabled,volume){
    this.enabled=enabled; this.volume=Math.max(0,Math.min(1,volume));
    if(this.master){const t=this.ctx.currentTime;this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(enabled?this.volume:0,t,.018);}
    if(!enabled&&this.ctx){for(const s of this.sources)try{s.stop();}catch{} this.sources.clear();this.thrust(0);this.ambience(null);}
    try{localStorage.setItem("spaceAudioV6",JSON.stringify({enabled,volume:this.volume}));}catch{}
  }
  tone(freq=520,duration=.12,type="sine",gain=.06,delay=0,endFreq=freq){
    if(!this.enabled||!this.ctx||this.ctx.state!=="running")return;
    const c=this.ctx,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();
    o.type=type;o.frequency.setValueAtTime(Math.max(40,freq),t);o.frequency.exponentialRampToValueAtTime(Math.max(40,endFreq),t+duration);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.018);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(g).connect(this.master);this.sources.add(o);
    o.onended=()=>{this.sources.delete(o);o.disconnect();g.disconnect();};
    o.start(t);o.stop(t+duration+.025);
  }
  cue(name){
    if(!this.enabled||!this.ctx)return;
    if(this.ctx.state==="suspended"){
      this.ctx.resume().then(()=>{if(this.enabled&&this.ctx.state==="running")this.cue(name);}).catch(()=>{});
      return;
    }
    const now=performance.now(); if(now-(this.lastCue[name]??-10000)<120)return;this.lastCue[name]=now;
    const tunes={finalSignal:[392,392,587,784],start:[392,523,659,784],select:[440,620],navigation:[330,440,660],near:[660,880],land:[320,220,160],touch:[440,587,698],fact:[523,659,784],correct:[587,784,988],wrong:[440,330],complete:[523,659,784,1047],all:[392,523,659,784,1047],return:[440,587,784],switch:[350,500],collision:[220,165],click:[520]};
    const notes=tunes[name]||tunes.click;
    notes.forEach((n,i)=>this.tone(n,name==="all"?.30:.16,name==="collision"?"triangle":"sine",.09,i*.105));
  }
  thrust(level){
    if(!this.engine||!this.ctx)return;
    const t=this.ctx.currentTime, v=this.enabled?Math.max(0,Math.min(1,level)):0;
    this.engine.gain.gain.setTargetAtTime(v*.20,t,.07);
    this.engine.filter.frequency.setTargetAtTime(100+v*340,t,.08);
  }
  // 環境聲是遊戲模擬，不是行星上的實際錄音；水星真空不播放風聲。
  ambience(id){
    if(!this.wind||!this.ctx)return;
    const profiles={venus:[150,.045],earth:[420,.018],mars:[270,.034],jupiter:[120,.04],saturn:[200,.027],uranus:[310,.026],neptune:[170,.044]};
    const [freq,volume]=profiles[id]||[180,0];const t=this.ctx.currentTime;
    this.wind.filter.frequency.setTargetAtTime(freq,t,.22);
    this.wind.gain.gain.setTargetAtTime(this.enabled?volume:0,t,.24);
  }
  step(){
    if(!this.enabled||!this.ctx||performance.now()-this.lastStep<290)return;
    this.lastStep=performance.now();
    const c=this.ctx,t=c.currentTime,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    s.buffer=this.noise;f.type="lowpass";f.frequency.value=420;
    g.gain.setValueAtTime(.04,t);g.gain.exponentialRampToValueAtTime(.0001,t+.095);
    s.connect(f).connect(g).connect(this.master);this.sources.add(s);
    s.onended=()=>{this.sources.delete(s);s.disconnect();f.disconnect();g.disconnect();};
    s.start(t,Math.random());s.stop(t+.1);
  }
}
