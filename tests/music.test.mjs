import assert from "node:assert/strict";
import { SpaceMusic } from "../src/music.js";

class Player {
  constructor(){ this.paused=true;this.volume=1;this.playCount=0;this.events={}; }
  addEventListener(name, fn){ this.events[name]=fn; }
  play(){ this.playCount++;this.paused=false;return Promise.resolve(); }
  pause(){ this.paused=true; }
}
const values=new Map();
const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
const player=new Player(), music=new SpaceMusic("track.ogg",()=>{},player,storage);
assert.equal(player.loop,true);
assert.equal(player.volume,.36);
await music.sync(); assert(player.paused);
await music.start();assert(!player.paused);assert.equal(player.playCount,1);
await music.sync();assert.equal(player.playCount,1);
music.setVolume(.23);assert.equal(player.volume,.23);
await music.setVisible(false);assert(player.paused);
await music.setVisible(true);assert(!player.paused);
await music.setEnabled(false);assert(player.paused);
await music.setVisible(false);await music.setVisible(true);assert(player.paused);
const restored=new SpaceMusic("track.ogg",()=>{},new Player(),storage);
assert.equal(restored.enabled,false);assert.equal(restored.volume,.23);
await restored.start();assert(restored.player.paused);
await restored.setEnabled(true);assert(!restored.player.paused);
const blocked=new Player();blocked.play=()=>Promise.reject({name:"NotAllowedError"});
const retry=new SpaceMusic("track.ogg",()=>{},blocked,storage);
await retry.start();assert(retry.blocked);
blocked.play=Player.prototype.play;
await retry.sync();assert(!retry.blocked);assert(!blocked.paused);
console.log("PASS: user-gesture start, loop, no duplicate playback, independent volume, mute, tab resume, preferences, autoplay retry");

await music.setEnabled(true);await music.setVisible(true);
const oldCount=player.playCount;
await music.setTrack("surface.ogg");
assert.equal(player.src,"surface.ogg");assert(!player.paused);assert.equal(player.playCount,oldCount+1);
await music.setVisible(false);assert(player.paused);
await music.setTrack("final.ogg");assert.equal(player.src,"final.ogg");assert(player.paused);
await music.setVisible(true);assert(!player.paused);
await music.stop();assert(player.paused);assert.equal(player.volume,.23);
console.log("PASS scene track switching, pause, stop, independent volume");
