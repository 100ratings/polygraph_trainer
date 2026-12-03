// Regressions for the focus-mode state transitions, render output and persistence.
// Uses a deterministic clock and a minimal DOM adapter, no external dependencies.
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const P=require('../engine.js');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const order=['role','together','first','second'];
function fixture(initial=null){
 let store=initial?JSON.stringify(initial):null,seq=0;const timers=new Map();const screen={innerHTML:''};const classes=new Set();
 const nil={textContent:'',classList:{add(){},remove(){}},setAttribute(){},focus(){}};
 const body={classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);}}};
 const document={body,documentElement:{dataset:{}},querySelector(s){return s==='#screen'?screen:s==='#toast'?nil:null;},querySelectorAll(){return [];},addEventListener(){},activeElement:null};
 const ctx={document,localStorage:{getItem(){return store;},setItem(_,v){store=v;}},navigator:{},matchMedia:()=>({matches:false}),Polygraph:P,Date,URL,location:{href:'https://example.test/polygraph/',protocol:'https:',replace(){}},fetch:async()=>({ok:true,json:async()=>({version:'1.0.5'})}),scrollTo(){},setTimeout(fn){timers.set(++seq,fn);return seq;},clearTimeout(n){timers.delete(n);},console};
 ctx.window=ctx;const sandbox=vm.createContext(ctx);vm.runInContext(source,sandbox);
 const run=code=>vm.runInContext(code,sandbox);
 const flush=()=>{const jobs=[...timers.values()];timers.clear();for(const fn of jobs)fn();};
 const set=(mode,level,id,opts={})=>run(`state.mode=${JSON.stringify(mode)};state.settings.level=${JSON.stringify(level)};state.settings.memory=${!!opts.memory};state.runs[mode()]=makeRun(${JSON.stringify(id)});state.open=true;focusDialog=null;notice=null;saveRender();`);
 return {run,flush,set,html:()=>screen.innerHTML,data:()=>JSON.parse(store),classes};
}
let count=0;
for(const mode of P.MODES)for(const c of P.cases[mode]){
 const d=P.decode(c.raw,c.speakers),expected=P.compareAnswer(c,{}).expected;
 for(const level of P.HINTS){
   const t=fixture();t.set(mode,level,c.id);const r=()=>t.data().runs[mode];
   assert(t.classes.has('training-focus'));assert(t.html().includes('focus-controls'));
   if(level==='guided'){
     for(let i=0;i<3;i++){
       assert(t.html().includes('Pergunta '+(i+1)+' de 3'));
       if(i===0){t.run(`checkpoint('normalize',${Number(!d.normalized[i])})`);assert.equal(r().checkpointErrors,1);assert.match(t.html(),/Ainda não/);t.flush();assert.equal(r().q,0);}
       t.run(`checkpoint('normalize',${Number(d.normalized[i])})`);assert.equal(r().normal[i],d.normalized[i]);t.flush();
     }
     assert.equal(r().stage,'count');
     if(mode==='duo'){
       const html=t.html(),names=r().names;
       assert.match(html,/Quantos SIM na base de A/);
       for(let i=0;i<3;i++){
         const source=c.speakers[i],who=names[source],letter=source?'B':'A',raw=c.raw[i]?'SIM':'NÃO',base=d.normalized[i]?'SIM':'NÃO';
         assert(html.includes(`Pergunta ${i+1}, ${who} (${letter}) respondeu ${raw}, ${source?'invertida':'mantida'}, base ${base}`));
       }
     }
     t.run(`checkpoint('count',${d.count})`);t.flush();assert.equal(r().stage,'role');
     t.run(`checkpoint('role',${Number(d.truthA)})`);t.flush();assert.equal(r().stage,'visual');
     t.run(`handleAction('visual-choice',${Number(!d.truthA)})`);assert.equal(r().checkpointErrors,2);
     t.run(`handleAction('visual-choice',${Number(d.truthA)})`);if(!d.truthA)assert.match(t.html(),/visual-swap/);
     t.flush();assert.equal(r().stage,'deduce');
   }else{
     if(level==='assisted'){t.run("openFocusDialog('method')");assert.match(t.html(),/Dica do método/);assert.equal(r().usedHint,true);t.run('closeFocusDialog()');}
     else{assert(!t.html().includes('data-action="focus-method"'));t.run("openFocusDialog('method')");assert(!t.html().includes('focus-sheet'));}
     for(let i=0;i<3;i++){assert(!t.html().includes('class="visual-token '));t.run("handleAction('next-question')");}
     assert.equal(r().stage,'deduce');
   }
   for(let i=0;i<4;i++){
     const k=order[i];assert(t.html().includes('Revelação '+(i+1)+' de 4'));
     assert(t.html().includes('data-answer="'+k+'"'));
     for(const other of order.filter(x=>x!==k))assert(!t.html().includes('data-answer="'+other+'"'));
     if(level==='guided'&&i===0){t.run(`chooseDeduction('${k}',${1-expected[k]})`);assert.equal(r().checkpointErrors,3);assert.match(t.html(),/Tente novamente/);}
     if(level!=='guided')assert(!t.html().includes('class="visual-token '));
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
const t=fixture();t.set('solo','guided','solo:000:0');const d=P.decode(P.getCase('solo','solo:000:0').raw);
t.run(`checkpoint('normalize',${Number(d.normalized[0])})`);t.run("handleAction('pause')");t.flush();assert.equal(t.data().runs.solo.q,0);
const resumed=fixture(t.data());resumed.run("handleAction('resume')");assert(resumed.html().includes('data-action="next-question"'));resumed.run("handleAction('next-question')");assert.equal(resumed.data().runs.solo.q,1);
const m=fixture();m.set('duo','hidden','duo:011:7',{memory:true});assert(!m.html().includes('data-action="focus-history"'));m.run("openFocusDialog('options')");m.run("setLevel('guided')");m.run("closeFocusDialog()");assert.match(m.html(),/data-action="normalize"/);
// Support paused exercises from v1.0.3, including a partially answered deduction form.
const old=fixture();old.set('solo','assisted','solo:001:0');old.run("run().stage='deduce';run().answers={role:1,first:1};saveRender()");const upgrade=fixture(old.data());assert(upgrade.html().includes('data-answer="together"'));upgrade.run("chooseDeduction('together',1)");upgrade.run("chooseDeduction('first',0)");upgrade.run("handleAction('deduction-back')");assert(upgrade.html().includes('data-answer="first"'));upgrade.run("chooseDeduction('first',1)");upgrade.run("chooseDeduction('second',0)");assert.equal(upgrade.data().runs.solo.stage,'result');
console.log('OK: '+count+' fluxos de interface (72 cenários × 3 níveis), erros, avanço automático, revelações, pausar/retomar, dicas, memória e atualização de sessões antigas');
