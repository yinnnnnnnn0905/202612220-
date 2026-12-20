import assert from "node:assert/strict";
import { finalQuestions, finalAwards, normalizedFinal, recordFinalAnswer, finalResult, eligibleForFinal } from "../src/finalChallenge.js";

assert.equal(finalQuestions.length, 3);
assert.equal(finalAwards.length, 4);
for(let count=0;count<8;count++) assert.equal(eligibleForFinal(count,null),false);
assert.equal(eligibleForFinal(8,null),true);
assert.equal(finalResult(null),null);
assert.deepEqual(normalizedFinal({answers:[2,5,3]}).answers,[2]);
assert.deepEqual(normalizedFinal({answers:[2,"0",3]}).answers,[2]);
assert.equal(recordFinalAnswer(null,1,2),null);
assert.equal(recordFinalAnswer(null,0,9),null);
assert.equal(recordFinalAnswer({answers:[2]},0,1),null);
assert.equal(finalResult({answers:[2,0]}),null);

// 所有 64 種作答組合均驗證正確題數與稱號；序列化後可繼續作答。
let combinations=0;
for(let a=0;a<4;a++) for(let b=0;b<4;b++) for(let c=0;c<4;c++){
  let saved=null;
  for(const [index,answer] of [a,b,c].entries()){
    saved=recordFinalAnswer(saved,index,answer);
    assert(saved);
    saved=JSON.parse(JSON.stringify(saved));
    assert.equal(saved.answers.length,index+1);
    assert.equal(eligibleForFinal(8,saved),true);
  }
  const expected=[a,b,c].filter((choice,i)=>choice===finalQuestions[i].answer).length;
  const result=finalResult(saved);
  assert.equal(result.score,expected);
  assert.equal(result.award.name,finalAwards[expected].name);
  assert.equal(recordFinalAnswer(saved,3,0),null);
  assert.equal(eligibleForFinal(8,{...saved,acknowledged:true}),false);
  assert.equal(finalResult({...saved,acknowledged:true}).score,expected);
  combinations++;
}
assert.equal(eligibleForFinal(8,{answers:[2],acknowledged:true}),true);
console.log(`PASS: ${combinations} answer combinations; all four awards; 8/8 gate, resume, acknowledgment, no duplicate answers`);
