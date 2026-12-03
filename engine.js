/* Polygraph Trainer: lógica determinística, sem dependências externas */
(function(root,factory){ const api=factory(); if(typeof module==='object'&&module.exports) module.exports=api; else root.Polygraph=api; })(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MODES=['duo','solo'];
  const HINTS=['guided','assisted','hidden'];
  const BOOL=[false,true];
  const DAY=86400000;
  const keys=['role','first','second','together'];
  const cases=Object.fromEntries(MODES.map(mode=>[mode,BOOL.flatMap(first=>BOOL.flatMap(second=>BOOL.flatMap(truthA=>Array.from({length:mode==='duo'?8:1},(_,pattern)=>{
    const speakers=[0,1,2].map(i=>mode==='duo'&&Boolean(pattern&(1<<i))?1:0);
    const actual=[first,second,first===second];
    const raw=actual.map((answer,i)=>speakers[i]===0?answer===truthA:answer!==truthA);
    const id=`${mode}:${+first}${+second}${+truthA}:${pattern}`;
    return Object.freeze({id,mode,first,second,truthA,pattern,speakers:Object.freeze(speakers),actual:Object.freeze(actual),raw:Object.freeze(raw)});
  }))))]));
  function decode(raw,speakers=[0,0,0]){
    if(raw.length!==3||speakers.length!==3) throw new Error('São necessárias três respostas');
    const normalized=raw.map((answer,i)=>Boolean(answer)!==Boolean(speakers[i]));
    const count=normalized.filter(Boolean).length;
    const truthA=count%2===1;
    const actual=normalized.map(answer=>answer===truthA);
    return {normalized,count,truthA,actual,first:actual[0],second:actual[1],together:actual[2]};
  }
  function getCase(mode,id){return cases[mode]?.find(c=>c.id===id)||null;}
  function fresh(){return {n:0,correct:0,clean:0,errors:0,streak:0,level:0,dueRound:0,dueAt:0,lastRound:0,lastAt:0,avgMs:0,lastFailed:false};}
  function emptyMode(){return {round:0,streak:0,best:0,records:{},families:{},history:[]};}
  function emptyProgress(){return {duo:emptyMode(),solo:emptyMode()};}
  function familyIds(c){return [`dist:${+c.first}${+c.second}`,`role:${+c.truthA}`,...(c.mode==='duo'?[`speaker:${c.pattern}`]:[])];}
  function statsFor(modeData,id){return {...fresh(),...(modeData.records[id]||{})};}
  function compareAnswer(c,answer){const expected={role:c.truthA?1:0,first:c.first?0:1,second:c.second?0:1,together:c.first===c.second?1:0};const checks=Object.fromEntries(keys.map(k=>[k,answer[k]===expected[k]]));return {expected,checks,correct:keys.every(k=>checks[k]),score:keys.filter(k=>checks[k]).length};}
  function recordAttempt(modeData,c,result,now=Date.now()){
    const round=modeData.round+1;
    const old=statsFor(modeData,c.id);
    const clean=result.correct&&!result.checkpointErrors&&!result.usedHint;
    const failed=!result.correct||result.checkpointErrors>0;
    const item={...old,n:old.n+1,correct:old.correct+Number(result.correct),clean:old.clean+Number(clean),errors:old.errors+Number(failed),streak:clean?old.streak+1:0,lastRound:round,lastAt:now,lastFailed:failed,avgMs:Math.round((old.avgMs*old.n+Math.max(0,result.ms||0))/(old.n+1))};
    // Erros voltam em 2 exercícios, acertos assistidos em 3 a 5; domínio aumenta o intervalo.
    const speed=(result.ms||0)<25000;
    item.level=failed?Math.max(0,old.level-2):clean?Math.min(6,old.level+(speed?2:1)):Math.max(0,old.level-1);
    const rounds=[2,4,7,14,28,48,80];
    const delays=[0,0,0,3*60*60*1000,DAY,3*DAY,7*DAY];
    item.dueRound=round+(failed?2:clean?rounds[item.level]:4);
    item.dueAt=now+(failed?0:clean?delays[item.level]:0);
    modeData.records[c.id]=item;
    for(const family of familyIds(c)){
      const f=modeData.families[family]||{n:0,errors:0,pressure:0};
      f.n++; f.errors+=Number(failed); f.pressure=Math.min(5,Math.max(0,f.pressure*.85+(failed?1.75:clean?-.5:.1))); modeData.families[family]=f;
    }
    modeData.round=round;
    modeData.streak=clean?modeData.streak+1:0;modeData.best=Math.max(modeData.best,modeData.streak);
    modeData.history.unshift({id:c.id,at:now,ms:Math.round(result.ms||0),correct:result.correct,clean,checkpointErrors:result.checkpointErrors||0,usedHint:!!result.usedHint,checks:result.checks});
    // Preserve totals via records even when compacting recent history.
    if(modeData.history.length>500)modeData.history.length=500;
    return item;
  }
  function priority(modeData,c,now=Date.now()){
    const s=statsFor(modeData,c.id);
    const round=modeData.round;
    if(s.n&&round-s.lastRound===0)return 0;
    const family=familyIds(c).reduce((sum,k)=>sum+(modeData.families[k]?.pressure||0),0);
    if(!s.n)return 3+family*.55;
    const due=round+1>=s.dueRound||((s.dueAt> s.lastAt)&&now>=s.dueAt);
    if(!due)return .025;
    const recentError=s.lastFailed;
    const overdue=Math.max(0,round+1-s.dueRound);
    return (recentError?14:2.5)+Math.min(6,overdue*.35)+Math.min(4,s.errors*.5)+family*.55;
  }
  function choose(mode,modeData,rng=Math.random,now=Date.now(),avoidId=null){
    const list=cases[mode].filter(c=>c.id!==avoidId);
    // Quando um erro vence o intervalo mínimo, há prioridade explícita de revisão.
    const failedDue=list.filter(c=>{const s=statsFor(modeData,c.id);return s.n&&s.lastFailed&&s.lastRound<modeData.round&&s.dueRound<=modeData.round+1&&s.dueRound>s.lastRound;});
    const candidates=failedDue.length&&rng()<.76?failedDue:list;
    const w=candidates.map(c=>priority(modeData,c,now));const total=w.reduce((a,b)=>a+b,0);
    if(!total)return list[Math.floor(rng()*list.length)];
    let ticket=rng()*total;for(let i=0;i<candidates.length;i++){ticket-=w[i];if(ticket<0)return candidates[i];}return candidates.at(-1);
  }
  function summarize(modeData){const vals=Object.values(modeData.records);const n=vals.reduce((a,b)=>a+b.n,0);const correct=vals.reduce((a,b)=>a+b.correct,0);const clean=vals.reduce((a,b)=>a+b.clean,0);const errors=vals.reduce((a,b)=>a+b.errors,0);const time=vals.reduce((a,b)=>a+b.n*b.avgMs,0);return {n,correct,clean,errors,seen:vals.length,mastered:vals.filter(s=>s.level>=4&&s.streak>=2).length,avgMs:n?Math.round(time/n):0,accuracy:n?Math.round(correct*100/n):0,streak:modeData.streak,best:modeData.best};}
  function visualCoordinates(positions){
    const places=positions.map(v=>v==null?null:(v?25:75));
    if(places.length===2&&places[0]!==null&&places[0]===places[1])return [places[0]-9,places[1]+9];
    return places;
  }
  function compareVersions(a,b){const valid=v=>typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v);if(!valid(a)||!valid(b))return null;const A=a.split('.').map(Number),B=b.split('.').map(Number);for(let i=0;i<3;i++){if(A[i]!==B[i])return A[i]>B[i]?1:-1;}return 0;}
  return {MODES,HINTS,keys,cases,getCase,decode,fresh,emptyMode,emptyProgress,statsFor,compareAnswer,recordAttempt,choose,priority,summarize,visualCoordinates,compareVersions};
});
