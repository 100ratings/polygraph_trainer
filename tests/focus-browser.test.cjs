// Browser regression test. Start a local HTTP server and set APP_URL if needed.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const P=require('../engine.js');
const url=process.env.APP_URL||'http://127.0.0.1:8953/';
const order=['role','together','first','second'];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:428,height:800},isMobile:true,deviceScaleFactor:1,hasTouch:true,serviceWorkers:'block'});
 const page=await ctx.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 async function setRun(mode,level,id,options={}){
   await page.evaluate(({mode,level,id,options})=>{
     const key='polygraph-trainer-v1',P=window.Polygraph;
     const prior=JSON.parse(localStorage.getItem(key)||'null');
     const r={id,names:['Pedro','Mariana'],objects:[{article:'a',name:'moeda'},{article:'o',name:'anel'}],q:0,stage:'questions',normal:[null,null,null],count:null,role:null,visualCorrected:false,answers:{},checkpointErrors:0,usedHint:level==='guided',startedAt:Date.now(),result:null,...options.run};
     localStorage.setItem(key,JSON.stringify({schema:1,mode,settings:{theme:options.theme||'light',level,presentation:true,haptics:false,variety:false,memory:!!options.memory,soloCount:!!options.soloCount,showMental:options.showMental!==false,audio:"off"},progress:prior?.progress||P.emptyProgress(),runs:{duo:mode==='duo'?r:null,solo:mode==='solo'?r:null},open:true}));
   },{mode,level,id,options});
   await page.reload();await page.locator('.focus-main').waitFor();
 }
 const getRun=()=>page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('polygraph-trainer-v1'));return s.runs[s.mode]});
 async function click(selector){await page.locator(selector).click({timeout:3000});}
 async function waitStep(s){await page.locator('.focus-kicker').getByText(s,{exact:true}).waitFor({timeout:3000});}
 async function geometry(tag,strict=true){
  const m=await page.evaluate(()=>{
    const center=document.querySelector('.focus-center'),main=document.querySelector('.focus-main');
    const controls=document.querySelector('.focus-controls'),visual=document.querySelector('.focus-visual');
    const r=x=>x.getBoundingClientRect();
    return {w:innerWidth,h:innerHeight,scroll:Math.round(center.scrollHeight-center.clientHeight),btnBottom:Math.round(r(controls).bottom),visualBottom:Math.round(r(visual).bottom),controlsTop:Math.round(r(controls).top),mainBottom:Math.round(r(main).bottom),pageHeight:document.documentElement.scrollHeight,nav:getComputedStyle(document.querySelector('.bottom-nav')).display};
  });
  assert.equal(m.nav,'none',tag+' navigation');
  assert(m.btnBottom<=m.h+1,tag+' controls outside viewport '+JSON.stringify(m));
  assert(m.pageHeight<=m.h+1,tag+' page scroll '+JSON.stringify(m));
  if(strict)assert(m.scroll<=2,tag+' content scroll '+JSON.stringify(m));
  return m;
 }
 async function testGuide(mode,id){
   const c=P.getCase(mode,id),d=P.decode(c.raw,c.speakers),expected=P.compareAnswer(c,{}).expected;
   await setRun(mode,'guided',id);
   await geometry(mode+' Q1');
   await click('[data-action=focus-presentation]');
   assert(await page.getByRole('dialog').isVisible());
   assert.match(await page.locator('.focus-sheet-content').innerText(),/perfil|personagens/);
   await click('.focus-sheet-head button');
   // Only the two-person guide needs a normalization checkpoint.
   if(mode==='duo'){
     await click('[data-action=normalize][data-value="'+Number(!d.normalized[0])+'"]');
     assert.match(await page.locator('.focus-feedback').innerText(),/Ainda não/);
   }
   for(let i=0;i<3;i++){
     await waitStep('Pergunta '+(i+1)+' de 3');
     await geometry(mode+' Q'+(i+1));
     assert.equal(await page.locator('.focus-main .visual-token').count(),Math.min(2,i+1));
     if(mode==='duo')await click('[data-action=normalize][data-value="'+Number(d.normalized[i])+'"]');
     else{assert.equal(await page.locator('[data-action=normalize]').count(),0);await click('[data-action=next-question]');}
   }
   if(mode==='duo'){
     await waitStep('Contagem');await geometry(mode+' count');
     await click('[data-action=count][data-value="'+d.count+'"]');
   }
   await waitStep('Perfil psicológico');await geometry(mode+' role');
   await click('[data-action=role][data-value="'+Number(d.truthA)+'"]');
   await waitStep('Imagem mental');await geometry(mode+' image');
   if(mode==='solo')await page.screenshot({path:'/tmp/polygraph-focus-visual.png'});
   await click('[data-action=visual-choice][data-value="'+Number(!d.truthA)+'"]');
   assert.match(await page.locator('.focus-feedback').innerText(),/Ainda não/);
   await click('[data-action=visual-choice][data-value="'+Number(d.truthA)+'"]');
   if(!d.truthA)assert.equal(await page.locator('.visual-swap').count(),2);
   for(let i=0;i<4;i++){
     await waitStep('Revelação '+(i+1)+' de 4');await geometry(mode+' reveal '+i);
     const k=order[i];
     if(i===0){await click('[data-answer="'+k+'"][data-value="'+(1-expected[k])+'"]');assert.match(await page.locator('.focus-feedback').innerText(),/Tente novamente/);}
     await click('[data-answer="'+k+'"][data-value="'+expected[k]+'"]');
   }
   await waitStep('Resultado');await geometry(mode+' result');
   const r=await getRun();assert.equal(r.result.score,4);assert.equal(r.checkpointErrors,mode==='duo'?3:2);
   if(mode==='solo')await page.screenshot({path:'/tmp/polygraph-focus-result.png'});
   await click('[data-action=compare-visual]');assert.match(await page.locator('.focus-visual .visual-map').getAttribute('aria-label'),/Imagem mental/);
   await click('[data-action=focus-review]');assert.match(await page.locator('.focus-sheet-content').innerText(),/Como chegar às respostas/);await click('.focus-sheet-head button');
   await click('[data-action=pause]');assert.equal(await page.locator('.bottom-nav').isVisible(),true);
 }
 await testGuide('solo','solo:000:0');
 await testGuide('duo','duo:101:5');
 for(const level of ['assisted','hidden']){
  const c=P.getCase('duo','duo:011:7'),expected=P.compareAnswer(c,{}).expected;
  await setRun('duo',level,c.id);
  if(level==='assisted'){
    await click('[data-action=focus-method]');assert(await page.locator('.focus-sheet .visual-token').count()>0);await click('.focus-sheet-head button');
  }else assert.equal(await page.locator('[data-action=focus-method]').count(),0);
  for(let i=0;i<3;i++){
    await waitStep('Pergunta '+(i+1)+' de 3');assert.equal(await page.locator('.focus-main .visual-token').count(),Math.min(2,i+1));
    await click('[data-action=next-question]');
  }
  for(let i=0;i<4;i++){
    await waitStep('Revelação '+(i+1)+' de 4');await geometry(level+' revelation '+i);
    assert.equal(await page.locator('.focus-main .visual-token').count(),2);
    assert.match(await page.locator('.focus-main .visual-map').getAttribute('aria-label'),/Imagem mental/);
    const k=order[i];await click('[data-answer="'+k+'"][data-value="'+(i===0?1-expected[k]:expected[k])+'"]');
    if(i===0){await click('[data-action=deduction-back]');await waitStep('Revelação 1 de 4');await click('[data-answer="role"][data-value="'+(1-expected.role)+'"]');}
  }
  await waitStep('Resultado');assert.equal((await getRun()).result.score,3);assert.equal((await getRun()).usedHint,level==='assisted');
 }
 await setRun('solo','hidden','solo:001:0',{memory:true});
 assert.equal(await page.locator('[data-action=focus-history]').count(),0);
 await click('[data-action=focus-options]');await click('[data-level=guided]');await click('.focus-sheet-head button');
 assert.equal(await page.locator('[data-action=normalize]').count(),0);
 assert.equal(await page.locator('[data-action=next-question]').count(),1);
 await click('[data-action=focus-options]');await click('[data-toggle=showMental]');await click('.focus-sheet-head button');
 assert.equal(await page.locator('.focus-main .visual-token').count(),0);
 await click('[data-action=focus-options]');await click('[data-toggle=showMental]');await click('[data-toggle=soloCount]');await click('.focus-sheet-head button');
 assert.equal(await page.locator('.focus-main .visual-token').count(),1);
 await click('[data-action=pause]');await click('[data-action=resume]');await waitStep('Pergunta 1 de 3');
 // Check small/large phone viewport geometry with long object/participant names, and dark theme.
 for(const size of [{width:320,height:568},{width:375,height:620},{width:390,height:700},{width:428,height:800},{width:430,height:932},{width:800,height:600},{width:1024,height:600},{width:1280,height:720},{width:1440,height:900}]){
   await page.setViewportSize(size);
   for(const mode of ['duo','solo']){
     const id=mode==='duo'?'duo:101:5':'solo:101:0',d=P.decode(P.getCase(mode,id).raw,P.getCase(mode,id).speakers);
     const opts={theme:'dark',run:{names:['Christopher','Fernandinha'],objects:[{article:'o',name:'saquinho de açúcar'},{article:'a',name:'borracha'}]}};
     await setRun(mode,'guided',id,opts);
     await geometry(mode+' long question '+size.width);
     const c=P.getCase(mode,id),answers=P.compareAnswer(c,{}).expected,ret={...P.compareAnswer(c,answers),ms:6000,checkpointErrors:0,usedHint:true};
     await setRun(mode,'guided',id,{...opts,run:{...opts.run,stage:'result',q:2,normal:d.normalized,answers,result:ret}});
     await geometry(mode+' long result '+size.width);
   }
 }
 assert.deepEqual(errors,[]);
 await browser.close();
 console.log('OK: fluxo guiado automático, erros e correção, modos assistido/sem dicas, histórico, retomada e nove tamanhos de tela');
})().catch(e=>{console.error(e);process.exit(1)});
