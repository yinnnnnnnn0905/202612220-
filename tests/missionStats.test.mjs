import assert from "node:assert/strict";
import {missionStats, rememberFirst, countFirstAnswers, formatDuration} from "../src/missionStats.js";
const s=missionStats({missionStats:{seconds:120,firstAnswers:{"mars:0":false,"fake:2":true,"mars:2":"yes"},tutorialDone:true}});
assert.equal(s.seconds,120);assert.equal(s.tutorialDone,true);assert.deepEqual(s.firstAnswers,{"mars:0":false});
rememberFirst(s,"mars",0,true);assert.equal(s.firstAnswers["mars:0"],false);
rememberFirst(s,"earth",1,true);assert.deepEqual(countFirstAnswers(s),{correct:1,total:2});
assert.equal(formatDuration(120),"2 分 0 秒");assert.equal(formatDuration(3660),"1 小時 1 分");
assert.equal(missionStats({}).seconds,0);
console.log("PASS progress migration, first-attempt accuracy, duration formatting");
