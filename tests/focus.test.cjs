// Regressions for the focus-mode state transitions, render output and persistence.
// Uses a deterministic clock and a minimal DOM adapter, no external dependencies.
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const P=require('../engine.js');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const order=['role','together','first','second'];
function fixture(initial=null,withSpeech=false,withRecorded=false){
 let store=initial?JSON.stringify(initial):null,seq=0;const spoken=[],played=[];let media=null,cancellations=0;const timers=new Map();const screen={innerHTML:'',dataset:{}};const classes=new Set();
 const nil={textContent:'',classList:{add(){},remove(){}},setAttribute(){},focus(){}};
 const body={classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);}}};
 const document={body,documentElement:{dataset:{}},querySelector(s){return s==='#screen'?screen:s==='#toast'?nil:null;},querySelectorAll(){return [];},addEventListener(){},activeElement:null};
 const ctx={document,localStorage:{getItem(){return store;},setItem(_,v){store=v;}},navigator:{},matchMedia:()=>({matches:false}),Polygraph:P,Date,URL,location:{href:'https://example.test/polygraph/',protocol:'https:',replace(){}},fetch:async()=>({ok:true,json:async()=>({version:'1.0.8'})}),scrollTo(){},setTimeout(fn){timers.set(++seq,fn);return seq;},clearTimeout(n){timers.delete(n);},console};
 if(withSpeech){ctx.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};ctx.speechSynthesis={getVoices:()=>[{lang:"en-US"},{lang:"pt-BR",localService:true}],speak(u){spoken.push(u);},cancel(){cancellations++;}};}
 if(withRecorded){
  ctx.Audio=class {constructor(){media=this;}play(){played.push(this.src);return Promise.resolve();}pause(){cancellations++;}};
  ctx.PolygraphAudio={};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../audio.js'),'utf8'),{window:ctx});
 }
 ctx.window=ctx;const sandbox=vm.createContext(ctx);vm.runInContext(source,sandbox);
 const run=code=>vm.runInContext(code,sandbox);
 const flush=()=>{const jobs=[...timers.values()];timers.clear();for(const fn of jobs)fn();};
 const set=(mode,level,id,opts={})=>run(`state.mode=${JSON.stringify(mode)};state.settings.level=${JSON.stringify(level)};state.settings.memory=${!!opts.memory};state.settings.soloCount=${!!opts.soloCount};state.settings.showMental=${opts.showMental!==false};state.runs[mode()]=makeRun(${JSON.stringify(id)});state.open=true;focusDialog=null;notice=null;saveRender();`);
 return {run,flush,set,html:()=>screen.innerHTML,data:()=>JSON.parse(store),classes,spoken,cancellations:()=>cancellations,played,finishClip:()=>media?.onended?.(),clips:ctx.PolygraphAudio};
}
let count=0;
for(const mode of P.MODES)for(const c of P.cases[mode]){
 const d=P.decode(c.raw,c.speakers),expected=P.compareAnswer(c,{}).expected;
 for(const level of P.HINTS){
   const t=fixture();t.set(mode,level,c.id);const r=()=>t.data().runs[mode];let nErrors=0;
   assert(t.classes.has('training-focus'));assert(t.html().includes('focus-controls'));
   function picture(i){assert.equal((t.html().match(/class="visual-token /g)||[]).length,Math.min(i+1,2));assert.equal(JSON.stringify(t.run('mentalPositions()')),JSON.stringify(d.normalized.slice(0,2).map((v,j)=>j<=i?v:null)));}
   if(level==='guided'){
     for(let i=0;i<3;i++){
       assert(t.html().includes('Pergunta '+(i+1)+' de 3'));picture(i);
       if(mode==='duo'){
         assert.match(t.html(),/data-action="normalize"/);
         if(i===0){t.run(`checkpoint('normalize',${Number(!d.normalized[i])})`);nErrors++;assert.equal(r().checkpointErrors,nErrors);assert.match(t.html(),/Ainda não/);t.flush();assert.equal(r().q,0);}
         t.run(`checkpoint('normalize',${Number(d.normalized[i])})`);assert.equal(r().normal[i],d.normalized[i]);t.flush();
       }else{
         assert(!t.html().includes('data-action="normalize"'));assert(t.html().includes('data-action="next-question"'));
         t.run("handleAction('next-question')");assert.equal(r().normal[i],d.normalized[i]);
       }
     }
     if(mode==='duo'){
       assert.equal(r().stage,'count');
       const html=t.html(),names=r().names;
       assert.match(html,/Quantos SIM na base de A/);
       for(let i=0;i<3;i++){
         const source=c.speakers[i],who=names[source],letter=source?'B':'A',raw=c.raw[i]?'SIM':'NÃO',base=d.normalized[i]?'SIM':'NÃO';
         assert(html.includes(`Pergunta ${i+1}, ${who} (${letter}) respondeu ${raw}, ${source?'invertida':'mantida'}, base ${base}`));
       }
       t.run(`checkpoint('count',${d.count})`);t.flush();
     }else{assert.equal(r().count,null);assert(!t.html().includes('class="focus-count"'));assert(t.html().includes('4/9'));}
     assert.equal(r().stage,'role');
     t.run(`checkpoint('role',${Number(d.truthA)})`);t.flush();assert.equal(r().stage,'visual');
     t.run(`handleAction('visual-choice',${Number(!d.truthA)})`);nErrors++;assert.equal(r().checkpointErrors,nErrors);
     t.run(`handleAction('visual-choice',${Number(d.truthA)})`);if(!d.truthA)assert.match(t.html(),/visual-swap/);
     t.flush();assert.equal(r().stage,'deduce');
   }else{
     if(level==='assisted'){t.run("openFocusDialog('method')");assert.match(t.html(),/Dica do método/);assert.equal(r().usedHint,true);t.run('closeFocusDialog()');}
     else{assert(!t.html().includes('data-action="focus-method"'));t.run("openFocusDialog('method')");assert(!t.html().includes('focus-sheet'));}
     for(let i=0;i<3;i++){picture(i);t.run("handleAction('next-question')");}
     assert.equal(r().stage,'deduce');
   }
   for(let i=0;i<4;i++){
     const k=order[i];assert(t.html().includes('Revelação '+(i+1)+' de 4'));
     assert(t.html().includes('data-answer="'+k+'"'));
     for(const other of order.filter(x=>x!==k))assert(!t.html().includes('data-answer="'+other+'"'));
     if(level==='guided'&&i===0){t.run(`chooseDeduction('${k}',${1-expected[k]})`);nErrors++;assert.equal(r().checkpointErrors,nErrors);assert.match(t.html(),/Tente novamente/);}
     if(level!=='guided'){assert.equal((t.html().match(/class="visual-token /g)||[]).length,2);assert(!t.html().includes('Posição real'));assert(t.html().includes('Imagem mental'));}
     t.run(`chooseDeduction('${k}',${level==='hidden'&&i===0?1-expected[k]:expected[k]})`);
     t.flush();
   }
   assert.equal(r().stage,'result');assert.equal(r().result.score,level==='hidden'?3:4);
   assert.equal(t.data().progress[mode].round,1);
   assert(t.html().includes('class="visual-token '));t.run("handleAction('compare-visual')");assert(t.html().includes('Imagem mental'));
   t.run("handleAction('focus-review')");assert(t.html().includes('Como chegar às respostas'));t.run("closeFocusDialog()");
   t.run("handleAction('pause')");assert(!t.classes.has('training-focus'));count++;
 }
}
const t=fixture();t.set('duo','guided','duo:000:0');const d=P.decode(P.getCase('duo','duo:000:0').raw);
t.run(`checkpoint('normalize',${Number(d.normalized[0])})`);t.run("handleAction('pause')");t.flush();assert.equal(t.data().runs.duo.q,0);
const resumed=fixture(t.data());resumed.run("handleAction('resume')");assert(resumed.html().includes('data-action="next-question"'));resumed.run("handleAction('next-question')");assert.equal(resumed.data().runs.duo.q,1);
const m=fixture();m.set('duo','hidden','duo:011:7',{memory:true});assert(!m.html().includes('data-action="focus-history"'));m.run("openFocusDialog('options')");m.run("setLevel('guided')");m.run("closeFocusDialog()");assert.match(m.html(),/data-action="normalize"/);
// Support paused exercises from v1.0.3, including a partially answered deduction form.
const old=fixture();old.set('solo','assisted','solo:001:0');old.run("run().stage='deduce';run().answers={role:1,first:1};saveRender()");const upgrade=fixture(old.data());assert(upgrade.html().includes('data-answer="together"'));upgrade.run("chooseDeduction('together',1)");upgrade.run("chooseDeduction('first',0)");upgrade.run("handleAction('deduction-back')");assert(upgrade.html().includes('data-answer="first"'));upgrade.run("chooseDeduction('first',1)");upgrade.run("chooseDeduction('second',0)");assert.equal(upgrade.data().runs.solo.stage,'result');
console.log('OK: '+count+' fluxos de interface (72 cenários × 3 níveis), erros, avanço automático, revelações, pausar/retomar, dicas, memória e atualização de sessões antigas');

for(const c of P.cases.solo){
 const x=fixture(),d=P.decode(c.raw);x.set('solo','guided',c.id,{soloCount:true});
 for(let i=0;i<3;i++)x.run("handleAction('next-question')");
 assert.equal(x.data().runs.solo.stage,'count');assert(x.html().includes('4/10'));
 x.run(`checkpoint('count',${d.count})`);x.flush();assert.equal(x.data().runs.solo.stage,'role');
 assert.match(x.html(),/class="focus-count"/);
}
for(const mode of P.MODES)for(const level of P.HINTS){
 const y=fixture();const c=P.cases[mode][0];y.set(mode,level,c.id,{showMental:false});
 assert(!y.html().includes('class="visual-token '));assert.equal(y.data().settings.showMental,false);
 y.run("openFocusDialog('options')");assert.match(y.html(),/Mostrar imagem mental/);y.run("toggleSetting('showMental')");y.run("closeFocusDialog()");
 assert(y.html().includes('class="visual-token '));
 y.run("toggleSetting('showMental')");assert(!y.html().includes('class="visual-token '));
 const restored=fixture(y.data());assert(!restored.html().includes('class="visual-token '));
}
const legacy=fixture();legacy.set('solo','guided','solo:001:0',{soloCount:true});
for(let i=0;i<3;i++)legacy.run("handleAction('next-question')");
assert.equal(legacy.data().runs.solo.stage,'count');
const data=legacy.data();delete data.settings.soloCount;delete data.settings.showMental;
const migrated=fixture(data);assert.match(migrated.html(),/Perfil psicológico/);assert(!migrated.html().includes('class="focus-count"'));assert(migrated.html().includes('class="visual-token '));
legacy.run("openFocusDialog('options')");legacy.run("toggleSetting('soloCount')");legacy.run("closeFocusDialog()");assert.equal(legacy.data().runs.solo.stage,'role');
console.log('OK: contagem individual opcional nos 8 cenários, imagem mental configurável nos 6 modos e migração de exercícios antigos');

// Speech must use only the original replies. Never speak on rerender, normalization or deductions.
const audio=fixture(null,true);
audio.set('solo','guided','solo:001:0');
assert.equal(audio.spoken.length,0); // reloaded mid-question: manual playback, not unsolicited speech
audio.run("handleAction('replay-audio')");
assert.equal(audio.spoken[0].text,P.getCase('solo','solo:001:0').raw[0]?'Sim':'Não');
assert.equal(audio.spoken[0].lang,'pt-BR');
assert.equal(audio.spoken[0].voice.lang,'pt-BR');
audio.run("render();handleAction('next-question')");
assert.equal(audio.spoken.length,2);
audio.run("handleAction('focus-options')");
assert(audio.html().includes('data-audio'));
audio.run("setAudio('full');closeFocusDialog();handleAction('replay-audio')");
assert.match(audio.spoken.at(-1).text,/\? (Sim|Não)$/);
audio.run("handleAction('next-question')");
assert.match(audio.spoken.at(-1).text,/Os dois objetos estão na mesma mão\?/);
const before=audio.spoken.length;
audio.run("handleAction('next-question')");
assert.equal(audio.spoken.length,before);
assert(audio.cancellations()>0);
audio.set('duo','guided','duo:101:5');
const caseAudio=P.getCase('duo','duo:101:5'),decoded=P.decode(caseAudio.raw,caseAudio.speakers);
audio.run("setAudio('responses');handleAction('replay-audio')");
assert.equal(audio.spoken.at(-1).text,audio.data().runs.duo.names[caseAudio.speakers[0]]+' respondeu: '+(caseAudio.raw[0]?'Sim':'Não'));
const beforeNormalize=audio.spoken.length;
audio.run(`checkpoint('normalize',${Number(!decoded.normalized[0])})`);
assert.equal(audio.spoken.length,beforeNormalize);
audio.run(`checkpoint('normalize',${Number(decoded.normalized[0])})`);
audio.flush();
assert.equal(audio.spoken.length,beforeNormalize+1);
assert.equal(audio.spoken.at(-1).text,audio.data().runs.duo.names[caseAudio.speakers[1]]+' respondeu: '+(caseAudio.raw[1]?'Sim':'Não'));
audio.run("setAudio('off')");
const beforeOff=audio.spoken.length;
audio.run(`checkpoint('normalize',${Number(decoded.normalized[1])})`);audio.flush();
assert.equal(audio.spoken.length,beforeOff);
audio.run("handleAction('replay-audio')");assert.equal(audio.spoken.length,beforeOff+1);
assert.equal(fixture(audio.data(),true).data().settings.audio,'off');
audio.run("handleAction('pause');setAudio('responses');handleAction('resume')");
assert.equal(audio.spoken.length,beforeOff+2);
console.log('OK: áudio em português, respostas originais, nomes, avanço guiado, repetição manual, preferências e silêncio nas deduções');

const rec=fixture(null,false,true);
assert.equal(Object.keys(rec.clips).length,63);
for(const clip of Object.values(rec.clips))assert(Buffer.from(clip,'base64').length>1000);
rec.set('solo','guided','solo:001:0');
let soloReply=P.getCase('solo','solo:001:0').raw[0]?'sim':'nao';
rec.run("speakQuestion(true)");
assert.equal(rec.played.at(-1),'data:audio/mpeg;base64,'+rec.clips['reply:'+soloReply]);
rec.run("setAudio('full');speakQuestion(true)");
assert.equal(rec.played.at(-1),'data:audio/mpeg;base64,'+rec.clips['ask:object:moeda']);
rec.finishClip();assert.equal(rec.played.at(-1),'data:audio/mpeg;base64,'+rec.clips['ask:solo']);
rec.finishClip();assert.equal(rec.played.at(-1),'data:audio/mpeg;base64,'+rec.clips['reply:'+soloReply]);
rec.set('duo','guided','duo:101:5');
rec.run("setAudio('responses');speakQuestion(true)");
const who=rec.data().runs.duo.names[caseAudio.speakers[0]],rawReply=caseAudio.raw[0]?'sim':'nao';
assert.equal(rec.played.at(-1),'data:audio/mpeg;base64,'+rec.clips['reply:'+who+':'+rawReply]);
rec.run("setAudio('off')");let n=rec.played.length;rec.finishClip();rec.run("speakQuestion()");assert.equal(rec.played.length,n);
const failed=fixture(null,true,true);failed.set('solo','guided','solo:001:0');
failed.run("speakQuestion(true)");failed.spoken[0].onerror({error:'voice-unavailable'});
assert.equal(failed.played.at(-1),'data:audio/mpeg;base64,'+failed.clips['reply:'+soloReply]);
console.log('OK: 63 áudios locais, reprodução sem síntese nativa, perguntas em sequência, nomes e recuperação de erro de voz');
