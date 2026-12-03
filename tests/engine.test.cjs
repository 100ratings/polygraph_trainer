'use strict';
const assert=require('node:assert/strict');
const P=require('../engine.js');
assert.equal(P.cases.duo.length,64);assert.equal(P.cases.solo.length,8);
let checked=0;
for(const [mode,cases]of Object.entries(P.cases)){
  assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
  for(const c of cases){
    const independentRaw=[c.first,c.second,c.first===c.second].map((actual,i)=>{const speakerIsHonest=c.speakers[i]===0?c.truthA:!c.truthA;return speakerIsHonest?actual:!actual;});
    assert.deepEqual(c.raw,independentRaw);
    const d=P.decode(c.raw,c.speakers);assert.equal(d.truthA,c.truthA);assert.equal(d.first,c.first);assert.equal(d.second,c.second);assert.equal(d.together,c.first===c.second);
    const answer={role:c.truthA?1:0,first:c.first?0:1,second:c.second?0:1,together:c.first===c.second?1:0};
    assert.equal(P.compareAnswer(c,answer).score,4);for(const k of P.keys){const wrong={...answer,[k]:1-answer[k]};const result=P.compareAnswer(c,wrong);assert.equal(result.score,3);assert.equal(result.correct,false);assert.equal(result.checks[k],false);}
    checked++;
  }
}
assert.deepEqual(P.decode([false,true,true],[1,0,1]).actual,[false,false,true]); // exemplo do Andy
assert.equal(P.decode([false,false,false]).truthA,false);assert.equal(P.decode([true,true,true]).truthA,true);
let p=P.emptyMode(),a=P.cases.duo[0],b=P.cases.duo[7];const now=100000;
const failed={correct:false,checkpointErrors:0,usedHint:false,ms:12000,checks:{}};const clean={...failed,correct:true};const guided={...clean,usedHint:true};
P.recordAttempt(p,a,failed,now);assert.equal(p.records[a.id].dueRound,3);assert.equal(p.records[a.id].errors,1);assert.notEqual(P.choose('duo',p,()=>0,now,a.id).id,a.id);
P.recordAttempt(p,b,clean,now);assert.equal(P.choose('duo',p,()=>0,now,b.id).id,a.id);
P.recordAttempt(p,a,clean,now);assert.equal(p.records[a.id].streak,1);assert.ok(p.records[a.id].dueRound>p.round+2);assert.ok(p.records[a.id].level>0);
P.recordAttempt(p,a,clean,now);assert.ok(p.records[a.id].level>=4);assert.ok(p.records[a.id].dueAt>now);assert.equal(P.summarize(p).mastered,1);
P.recordAttempt(p,a,{...guided,checkpointErrors:1},now);assert.equal(p.records[a.id].errors,2);assert.equal(p.records[a.id].dueRound,p.round+2);assert.equal(p.records[a.id].streak,0);
P.recordAttempt(p,b,guided,now);assert.equal(p.records[b.id].clean,1);assert.equal(p.records[b.id].streak,0);assert.equal(p.records[b.id].dueRound,p.round+4);
assert.deepEqual(JSON.parse(JSON.stringify(p)),p);assert.equal(P.summarize(p).n,6);assert.equal(P.summarize(p).correct,5);
assert.equal(P.compareVersions('1.2.10','1.2.9'),1);assert.equal(P.compareVersions('1.0.0','1.0.0'),0);assert.equal(P.compareVersions('1.0.0','2.0.0'),-1);assert.equal(P.compareVersions('2.x','1.0.0'),null);
// Simulate a long session: no immediate repetitions, all scenarios eventually visited.
for(const mode of P.MODES){let seed=124;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};let data=P.emptyMode(),last=null;for(let i=0;i<3000;i++){const c=P.choose(mode,data,rng,now+i*1000,last);assert.notEqual(c.id,last);P.recordAttempt(data,c,i%7===0?failed:clean,now+i*1000);last=c.id;}assert.equal(P.summarize(data).seen,P.cases[mode].length);}
console.log(`OK: ${checked} cenários, 288 verificações individuais de resposta incorreta, repetição adaptativa, histórico, versões e sessões longas`);
