/* Polygraph Trainer v1.0.10 */
'use strict';
const VERSION='1.0.10';
const P=window.Polygraph;
const STORAGE='polygraph-trainer-v1';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=id=>`<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const yes=b=>b?'SIM':'NÃO';
const upper=s=>s.charAt(0).toUpperCase()+s.slice(1);
const modes={duo:'Duas pessoas',solo:'Uma pessoa'};
const levelNames={guided:'Guiado',assisted:'Assistido',hidden:'Sem dicas'};
const levelDescriptions={guided:'Pratique cada passo do raciocínio com orientação e correção imediata',assisted:'Faça as deduções sozinho e solicite uma dica quando precisar',hidden:'Chegue às quatro revelações sem dicas do método'};
const objects=[{article:'a',name:'moeda'},{article:'o',name:'anel'},{article:'a',name:'chave'},{article:'o',name:'clipe'},{article:'a',name:'tampa'},{article:'o',name:'botão'},{article:'a',name:'borracha'},{article:'o',name:'palito'},{article:'o',name:'cartão'},{article:'o',name:'saquinho de açúcar'}];
const names=['Pedro','Mariana','Lucas','Camila','Beatriz','Rafael','Felipe','Sofia','Daniel','Helena','Bruno','Clara','João','Isabela','Gabriel','Laura'];
const audioModes={responses:'Só respostas',full:'Perguntas e respostas',off:'Desativado'};
const defaultSettings={audio:'responses',voice:'auto',auditoryInterval:2,auditoryMental:false,theme:'system',level:'guided',presentation:true,haptics:true,variety:false,memory:false,soloCount:false,showMental:true};
const initial=()=>({schema:1,mode:'duo',exercise:'standard',settings:{...defaultSettings},progress:P.emptyProgress(),runs:{duo:null,solo:null},auditoryRuns:{duo:null,solo:null},open:false});
let storageOK=true;
function load(){try{const obj=JSON.parse(localStorage.getItem(STORAGE)||'null');if(!obj||obj.schema!==1)return initial();const base=initial();base.mode=P.MODES.includes(obj.mode)?obj.mode:'duo';base.exercise=obj.exercise==='auditory'?'auditory':'standard';base.settings={...base.settings,...obj.settings};if(![1,2,3].includes(base.settings.auditoryInterval))base.settings.auditoryInterval=2;base.settings.auditoryMental=base.settings.auditoryMental===true;if(typeof base.settings.voice!=='string')base.settings.voice='auto';if(!Object.hasOwn(audioModes,base.settings.audio))base.settings.audio='responses';if(!P.HINTS.includes(base.settings.level))base.settings.level='guided';for(const m of P.MODES){const md=obj.progress?.[m];if(md&&typeof md.round==='number'&&md.records&&md.families&&Array.isArray(md.history))base.progress[m]=md;const r=obj.runs?.[m];if(r&&P.getCase(m,r.id)&&Array.isArray(r.names)&&Array.isArray(r.objects)&&Array.isArray(r.normal)&&['questions','count','role','visual','deduce','result'].includes(r.stage)){if(m==='solo'&&r.stage==='count'&&!base.settings.soloCount)r.stage='role';base.runs[m]=r;}const a=obj.auditoryRuns?.[m];if(a&&P.getCase(m,a.id)&&Array.isArray(a.names)&&Array.isArray(a.objects)&&Array.isArray(a.normal)&&a.answers&&['listen','audio-answer','result'].includes(a.stage)&& (a.stage!=='result'||a.result)){base.auditoryRuns[m]=a;}}base.open=Boolean(obj.open&&(base.exercise==='auditory'?base.auditoryRuns:base.runs)[base.mode]);return base;}catch(e){storageOK=false;return initial();}}
let state=load();let tab='train';let notice=null;let toastTimer;let remoteVersion=null;let versionStatus='Verificando…';let checking=false;let updateReloading=false;let learnTab='method';let renderCount=0;
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify(state));storageOK=true;}catch(e){storageOK=false;}}
function buzz(long=false){if(state.settings.haptics&&typeof navigator.vibrate==='function')try{navigator.vibrate(long?[30,30,30]:12);}catch(_){}}
function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),1900);}
function applyTheme(){const theme=state.settings.theme;document.documentElement.dataset.theme=theme==='system'?'':theme;const dark=theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches);for(const m of document.querySelectorAll('meta[name="theme-color"]'))m.setAttribute('content',dark?'#101411':'#f2f4ef');}
function mode(){return state.mode;}
function isAuditory(){return state.exercise==='auditory';}
function runMap(){return isAuditory()?state.auditoryRuns:state.runs;}
function run(){return runMap()[mode()];}
function scenario(){return P.getCase(mode(),run()?.id);}
function decode(){const c=scenario();return P.decode(c.raw,c.speakers);}
function markHint(){if(run())run().usedHint=true;}
function saveRender(scroll=false){persist();render(scroll);}
function isDuo(){return mode()==='duo';}
function articleLabel(o){return `${upper(o.article)} ${o.name}`;}
function pick(array){return array[Math.floor(Math.random()*array.length)];}
function makeRun(id=null){const m=mode(),md=state.progress[m],old=run();const c=id?P.getCase(m,id):P.choose(m,md,Math.random,Date.now(),old?.id||md.history[0]?.id);const a=pick(names),b=pick(names.filter(n=>n!==a));const first=state.settings.variety?pick(objects):objects[0];const second=state.settings.variety?pick(objects.filter(o=>o.name!==first.name)):objects[1];return {id:c.id,names:[a,b],objects:[first,second],q:0,stage:'questions',normal:[null,null,null],count:null,role:null,visualCorrected:false,answers:{},checkpointErrors:0,usedHint:state.settings.level==='guided',startedAt:Date.now(),result:null};}
function start(repeat=false){stopSpeech();cancelAdvance();focusDialog=null;resultBaseView=false;visualAnimation=false;const id=repeat?run()?.id:null;runMap()[mode()]=makeRun(id);if(isAuditory()){const r=run();r.stage='listen';r.usedHint=false;r.heard=false;}state.open=true;tab='train';notice=null;saveRender(true);if(isAuditory())playAuditorySequence();else speakQuestion();}
function question(i,r=run()){const [a,b]=r.objects;if(i===2)return isDuo()?'Os dois objetos estão com a mesma pessoa?':'Os dois objetos estão na mesma mão?';return `${articleLabel(i===0?a:b)} está ${isDuo()?`com ${r.names[0]}`:'na sua mão direita'}?`;}
function speaker(i){return run().names[scenario().speakers[i]];}

// Speak only the actual participant's reply, never the normalized or correct answer.
// The browser supplies the voice; no recording, microphone or external API is needed.
let speechSerial=0;
let activeUtterance=null;
let recordedPlayer=null;
let audioWarned=false;
function speechAvailable(){return !!window.speechSynthesis&&typeof window.SpeechSynthesisUtterance==='function';}
// Prefer Luciana (premium/enhanced, when exposed by the operating system).
// Other Brazilian Portuguese voices remain selectable, without a paid API.
function voiceId(v){return v.voiceURI||v.name||v.lang;}
function voiceRank(v){
  const label=(v.name||'')+' '+(v.voiceURI||'');
  return (/luciana/i.test(label)?100:0)+(v.localService?20:0)+(/premium|superior/i.test(label)?8:/enhanced|aprimorada|aprimorado/i.test(label)?4:0)+(v.default?1:0);
}
function brazilianVoices(){
  if(!speechAvailable())return [];
  try{return Array.from(window.speechSynthesis.getVoices()).filter(v=>String(v.lang).toLowerCase().replace('_','-')==='pt-br').sort((a,b)=>voiceRank(b)-voiceRank(a));}catch(_){return [];}
}
function selectedVoice(voices=brazilianVoices()){
  return voices.find(v=>state.settings.voice!=='auto'&&voiceId(v)===state.settings.voice)||voices[0];
}
function nativeUtterance(text,voice){
  const u=new window.SpeechSynthesisUtterance(text);
  u.lang='pt-BR';u.rate=.95;u.voice=voice;
  return u;
}
function voiceControl(){
  const voices=brazilianVoices(),picked=selectedVoice(voices);
  const chosen=voices.some(v=>voiceId(v)===state.settings.voice)?state.settings.voice:'auto';
  const info=picked?'Em uso: '+(picked.name||'Português (Brasil)'):'Nenhuma voz brasileira disponível no navegador; áudio de reserva';
  return `<div class="settings-row audio-settings"><div><label for="speech-voice"><b>Voz do treinamento</b></label><p>${esc(info)}</p></div><select id="speech-voice" data-voice aria-label="Voz do treinamento"><option value="auto" ${chosen==='auto'?'selected':''}>Automática (Luciana)</option>${voices.map(v=>`<option value="${esc(voiceId(v))}" ${chosen===voiceId(v)?'selected':''}>${esc(v.name||v.lang)}</option>`).join('')}</select></div>${pressBtn('preview-voice',icon('volume')+' Ouvir amostra','btn full small-btn',picked?'':'disabled')}`;
}
function previewVoice(){
  stopSpeech();
  const voice=selectedVoice(),serial=speechSerial;
  if(!voice){toast('Nenhuma voz em português brasileiro disponível neste navegador');return;}
  try{
    const u=nativeUtterance('Não. Sim. Não. Você acertou as quatro respostas.',voice);
    u.onend=()=>{if(serial===speechSerial)activeUtterance=null;};
    u.onerror=e=>{if(serial===speechSerial){activeUtterance=null;if(!['canceled','interrupted'].includes(e.error))toast('Não foi possível ouvir esta voz');}};
    activeUtterance=u;window.speechSynthesis.speak(u);
  }catch(_){activeUtterance=null;toast('Não foi possível ouvir esta voz');}
}
function stopSpeech(){
  speechSerial++;
  stopAuditoryPlayback();
  if(activeUtterance&&speechAvailable())try{window.speechSynthesis.cancel();}catch(_){}
  activeUtterance=null;
  if(recordedPlayer){recordedPlayer.onended=null;recordedPlayer.onerror=null;try{recordedPlayer.pause();}catch(_){}}
}
function speechUnavailable(manual){
  if(manual||!audioWarned){audioWarned=true;toast('Não foi possível reproduzir o áudio. Verifique o volume e toque em ouvir novamente');}
}
function recordedKeys(){
  const i=run().q,reply=scenario().raw[i]?'sim':'nao';
  const answer='reply:'+(isDuo()?speaker(i)+':':'')+reply;
  if(state.settings.audio!=='full')return [answer];
  const questionKeys=i===2?['ask:together:'+mode()]:['ask:object:'+run().objects[i].name,isDuo()?'ask:duo:'+run().names[0]:'ask:solo'];
  return [...questionKeys,answer];
}
function playRecorded(keys,serial,manual){
  if(serial!==speechSerial)return;
  const clips=window.PolygraphAudio;
  if(typeof window.Audio!=='function'||!clips||!keys.every(k=>clips[k])){speechUnavailable(manual);return;}
  try{
    const player=recordedPlayer||(recordedPlayer=new window.Audio());
    player.preload='auto';
    let index=0;
    const fail=()=>{if(serial===speechSerial){player.onended=null;player.onerror=null;speechUnavailable(manual);}};
    const play=()=>{
      if(serial!==speechSerial)return;
      if(index>=keys.length){player.onended=null;player.onerror=null;return;}
      player.src='data:audio/mpeg;base64,'+clips[keys[index++]];
      player.onended=play;player.onerror=fail;
      try{const promise=player.play();if(promise&&typeof promise.catch==='function')promise.catch(fail);}catch(_){fail();}
    };
    play();
  }catch(_){speechUnavailable(manual);}
}
function speakQuestion(manual=false){
  if(!isFocused()||run()?.stage!=='questions'||focusDialog||(!manual&&state.settings.audio==='off'))return;
  stopSpeech();
  const i=run().q,c=scenario(),reply=c.raw[i]?'Sim':'Não';
  const answer=isDuo()?speaker(i)+' respondeu: '+reply:reply;
  const phrase=state.settings.audio==='full'?question(i)+' '+answer:answer;
  const serial=speechSerial,keys=recordedKeys();
  const fallback=()=>playRecorded(keys,serial,manual);
  if(!speechAvailable()){fallback();return;}
  try{
    const synth=window.speechSynthesis;
    const brazilian=selectedVoice();
    if(!brazilian){fallback();return;}
    const utterance=nativeUtterance(phrase,brazilian);
    utterance.onend=()=>{if(serial===speechSerial)activeUtterance=null;};
    utterance.onerror=e=>{if(serial!==speechSerial)return;activeUtterance=null;if(!['canceled','interrupted'].includes(e.error))fallback();};
    activeUtterance=utterance;
    synth.speak(utterance);
  }catch(_){activeUtterance=null;fallback();}
}
function setAudio(value){
  if(!Object.hasOwn(audioModes,value))return;
  stopSpeech();state.settings.audio=value;saveRender();
}
function audioControl(id='audio'){
  return `<div class="settings-row audio-settings"><div><label for="${id}"><b>Áudio do exercício</b></label><p>Ouça as respostas em português, sem receber dicas extras</p></div><select id="${id}" data-audio aria-label="Áudio do exercício">${Object.entries(audioModes).map(([k,label])=>`<option value="${k}" ${state.settings.audio===k?'selected':''}>${label}</option>`).join('')}</select></div>`;
}
// Use native speech first; the local audio buffer remains the offline fallback.
let auditoryContext=null,auditorySource=null,auditoryTimers=[],auditoryPlaying=false,auditoryProgress=0;
let auditoryDecoded=new Map();
function stopAuditoryPlayback(){
  for(const id of auditoryTimers)clearTimeout(id);
  auditoryTimers=[];auditoryPlaying=false;auditoryProgress=0;
  if(auditorySource){const source=auditorySource;auditorySource=null;source.onended=null;try{source.stop();}catch(_){}}
}
function auditoryClip(key){return window.PolygraphAuditoryAudio?.[key]||window.PolygraphAudio?.[key];}
function replyKey(i){const reply=scenario().raw[i]?'sim':'nao';return 'reply:'+(isDuo()?speaker(i)+':':'')+reply;}
function auditoryEntries(){
  const r=run(),pause=state.settings.auditoryInterval,items=[];
  if(isDuo())items.push({key:'ref:A:'+r.names[0],text:'Participante A: '+r.names[0],gap:.25},{key:'ref:B:'+r.names[1],text:'Participante B: '+r.names[1],gap:.5});
  if(r.objects[0].name!=='moeda'||r.objects[1].name!=='anel')items.push({key:'object:1:'+r.objects[0].name,text:'Primeiro objeto: '+r.objects[0].name,gap:.25},{key:'object:2:'+r.objects[1].name,text:'Segundo objeto: '+r.objects[1].name,gap:.5});
  for(let i=0;i<3;i++){const reply=scenario().raw[i]?'Sim':'Não';items.push({key:replyKey(i),text:isDuo()?speaker(i)+' respondeu: '+reply:reply,gap:i<2?pause:0,step:i+1});}
  return items;
}
function auditoryProgressAt(serial,step){
  if(serial!==speechSerial||!isAuditory()||!isFocused()||run()?.stage!=='listen'||!auditoryPlaying)return;
  if(step){auditoryProgress=step;if(state.settings.auditoryMental&&step<=2){run().usedHint=true;persist();}render();}
}
function playAuditoryClips(items,onComplete,onFailure){
  const serial=speechSerial;
  let finished=false;
  const valid=()=>!finished&&serial===speechSerial;
  const finish=()=>{if(!valid())return;finished=true;stopAuditoryPlayback();onComplete();};
  const fail=()=>{if(!valid())return;finished=true;stopAuditoryPlayback();if(recordedPlayer){recordedPlayer.onended=null;recordedPlayer.onerror=null;try{recordedPlayer.pause();}catch(_){}}onFailure();};
  if(!items.every(item=>auditoryClip(item.key))){fail();return;}
  // HTMLAudio is the fallback when Web Audio cannot be initialized or decoded.
  function mediaFallback(){
    if(!valid())return;
    try{
      if(typeof window.Audio!=='function'){fail();return;}
      const player=recordedPlayer||(recordedPlayer=new window.Audio());let index=0;
      player.preload='auto';
      const next=()=>{
        if(!valid())return;
        if(index===items.length){player.onended=null;player.onerror=null;finish();return;}
        const item=items[index++];
        player.src='data:audio/mpeg;base64,'+auditoryClip(item.key);
        player.onerror=fail;
        player.onended=()=>{if(!valid())return;player.onended=null;if(item.gap)auditoryTimers.push(setTimeout(next,item.gap*1000));else next();};
        auditoryProgressAt(serial,item.step);
        try{const result=player.play();if(result?.catch)result.catch(fail);}catch(_){fail();}
      };
      next();
    }catch(_){fail();}
  }
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx){mediaFallback();return;}
  try{
    const ctx=auditoryContext||(auditoryContext=new AudioCtx());
    // Resume synchronously within the user's tap, before asynchronous decoding.
    const ready=ctx.resume();
    const decoded=items.map(item=>{
      if(!auditoryDecoded.has(item.key)){
        const data=Uint8Array.from(atob(auditoryClip(item.key)),ch=>ch.charCodeAt(0));
        const task=ctx.decodeAudioData(data.buffer);
        auditoryDecoded.set(item.key,task);
        task.catch(()=>auditoryDecoded.delete(item.key));
      }
      return auditoryDecoded.get(item.key);
    });
    Promise.all([ready,...decoded]).then(values=>{
      if(!valid())return;
      if(ctx.state!=='running'){mediaFallback();return;}
      const buffers=values.slice(1),sr=ctx.sampleRate,starts=[];
      const total=buffers.reduce((n,b,i)=>n+b.length+Math.round(items[i].gap*sr),0);
      const joined=ctx.createBuffer(1,total,sr),channel=joined.getChannelData(0);
      let offset=0;
      buffers.forEach((b,i)=>{starts.push(offset/sr);channel.set(b.getChannelData(0),offset);offset+=b.length+Math.round(items[i].gap*sr);});
      const source=ctx.createBufferSource();source.buffer=joined;source.connect(ctx.destination);
      auditorySource=source;source.onended=()=>{auditorySource=null;finish();};source.start();
      items.forEach((item,i)=>{if(item.step)auditoryTimers.push(setTimeout(()=>auditoryProgressAt(serial,item.step),starts[i]*1000));});
    }).catch(()=>{if(!valid())return;if(auditorySource){auditorySource.onended=null;try{auditorySource.stop();}catch(_){}auditorySource=null;}mediaFallback();});
  }catch(_){mediaFallback();}
}
// Wait for the real end of each utterance before counting the configured pause.
function playAuditoryVoice(items,onComplete,onFailure){
  const voice=selectedVoice();
  if(!voice){playAuditoryClips(items,onComplete,onFailure);return;}
  const serial=speechSerial;
  let index=0,ended=false,watchdog=null;
  const valid=()=>!ended&&serial===speechSerial;
  const clearWatchdog=()=>{clearTimeout(watchdog);watchdog=null;};
  const finish=()=>{if(!valid())return;ended=true;clearWatchdog();activeUtterance=null;stopAuditoryPlayback();onComplete();};
  const fail=()=>{
    if(!valid())return;
    ended=true;clearWatchdog();
    // Cancel any stuck utterance, then continue from the current reply using the local clip.
    activeUtterance=null;
    try{window.speechSynthesis.cancel();}catch(_){}
    toast('Voz do aparelho indisponível, usando áudio de reserva');
    playAuditoryClips(items.slice(index),onComplete,onFailure);
  };
  const next=()=>{
    if(!valid())return;
    if(index>=items.length){finish();return;}
    const item=items[index];
    try{
      const u=nativeUtterance(item.text,voice);
      let complete=false;
      u.onstart=()=>{if(valid()&&activeUtterance===u)auditoryProgressAt(serial,item.step);};
      u.onend=()=>{
        if(!valid()||complete||activeUtterance!==u)return;
        complete=true;clearWatchdog();activeUtterance=null;
        if(item.step&&auditoryProgress!==item.step)auditoryProgressAt(serial,item.step);
        index++;
        if(item.gap)auditoryTimers.push(setTimeout(next,item.gap*1000));else next();
      };
      u.onerror=()=>{if(!complete&&activeUtterance===u)fail();};
      activeUtterance=u;
      watchdog=setTimeout(()=>{if(activeUtterance===u)fail();},15000);
      auditoryTimers.push(watchdog);
      window.speechSynthesis.speak(u);
    }catch(_){fail();}
  };
  next();
}
function playAuditorySequence(){
  const r=run();
  if(!isAuditory()||!isFocused()||!r||!['listen','audio-answer'].includes(r.stage)||focusDialog)return;
  stopSpeech();r.stage='listen';auditoryPlaying=true;auditoryProgress=0;notice=null;saveRender(true);
  const done=()=>{if(run()!==r||!isFocused())return;r.heard=true;r.stage='audio-answer';if(state.settings.auditoryMental)r.usedHint=true;saveRender(true);};
  const fail=()=>{if(run()===r&&isFocused()){render();toast('Não foi possível reproduzir a sequência, toque para tentar novamente');}};
  playAuditoryVoice(auditoryEntries(),done,fail);
}
function auditoryResultKey(r=run()){
  const mask=REVEAL_ORDER.reduce((n,k,i)=>n+(r.result.checks[k]?0:1<<i),0);
  if(mask===0)return 'result:0';
  const varied=(r.objects[0].name!=='moeda'||r.objects[1].name!=='anel')&&(mask&12);
  return 'result:'+(varied?'varied':'fixed')+':'+mask;
}
function auditoryResultText(r=run()){
  if(r.result.correct)return 'Muito bem! Você acertou as quatro respostas.';
  const labels={role:isDuo()?'identidade do mentiroso':'perfil psicológico',together:'distribuição dos objetos',first:'posição do primeiro objeto',second:'posição do segundo objeto'};
  if(r.objects[0].name==='moeda'&&r.objects[1].name==='anel'){labels.first='posição da moeda';labels.second='posição do anel';}
  const wrong=REVEAL_ORDER.filter(k=>!r.result.checks[k]).map(k=>labels[k]);
  return 'Você acertou '+r.result.score+' de quatro respostas. Reveja: '+wrong.join(', ')+'.';
}
function playAuditoryResult(){
  const r=run();if(!isAuditory()||!isFocused()||r?.stage!=='result'||focusDialog)return;
  stopSpeech();auditoryPlaying=true;render();
  const done=()=>{if(isFocused()&&isAuditory()&&run()===r)render();};
  playAuditoryVoice([{key:auditoryResultKey(r),text:auditoryResultText(r),gap:0}],done,()=>{done();toast('Não foi possível ouvir o resultado, toque para repetir');});
}
function auditoryControl(id='auditory-interval'){
  return `<div class="settings-row auditory-setting"><div><label for="${id}"><b>Intervalo entre respostas</b></label><p>Pausa para raciocinar</p></div><select id="${id}" data-auditory-interval aria-label="Intervalo entre respostas">${[1,2,3].map(v=>`<option value="${v}" ${state.settings.auditoryInterval===v?'selected':''}>${v} s</option>`).join('')}</select></div>${toggle('auditoryMental','Mostrar imagem mental','Opcional no treino auditivo')}`;
}
function exerciseSwitch(){return `<div class="mode-switch exercise-switch" aria-label="Tipo de treinamento"><button type="button" data-exercise="standard" aria-pressed="${!isAuditory()}">${icon('training')} Treino normal</button><button type="button" data-exercise="auditory" aria-pressed="${isAuditory()}">${icon('headphones')} Treino auditivo</button></div>`;}
function labelFor(k,v,r=run()){if(v===undefined||v===null)return 'Sem resposta';if(k==='role')return isDuo()?r.names[v]:v===0?'Mente':'Diz a verdade';if(k==='together')return v===1?'Juntos':'Separados';return isDuo()?r.names[v]:v===0?'Direita':'Esquerda';}
function promptFor(k,r=run()){return k==='role'?(isDuo()?'Quem está mentindo?':'Qual foi o perfil escolhido?'):k==='first'?`Onde está ${r.objects[0].article} ${r.objects[0].name}?`:k==='second'?`Onde está ${r.objects[1].article} ${r.objects[1].name}?`:'Como os objetos foram distribuídos?';}
function parityRule(){return isDuo()?'Ímpar (1 ou 3): A diz a verdade • Par (0 ou 2): A mente':'Ímpar (1 ou 3): diz a verdade • Par (0 ou 2): mente';}
function normalizeExplanation(i){const c=scenario(),r=run();return isDuo()?c.speakers[i]===1?`${r.names[1]} é B, então inverta ${yes(c.raw[i])} para ${yes(!c.raw[i])}`:`${r.names[0]} é A, então mantenha ${yes(c.raw[i])}`:`Há apenas uma pessoa, mantenha ${yes(c.raw[i])} por enquanto`;}
function pressBtn(action,label,cls='btn primary full',extra=''){return `<button type="button" class="${cls}" data-action="${action}" ${extra}>${label}</button>`;}
function modeSwitch(){return `<div class="mode-switch" aria-label="Modo de treinamento">${P.MODES.map(m=>`<button type="button" data-mode="${m}" aria-pressed="${mode()===m}">${icon(m==='duo'?'people':'person')}${modes[m]}</button>`).join('')}</div>`;}
function levelControl(){return `<div class="level-control" aria-label="Auxílio matemático">${P.HINTS.map(l=>`<button type="button" data-level="${l}" aria-pressed="${state.settings.level===l}">${levelNames[l]}</button>`).join('')}</div><p class="fine no-margin" style="margin-top:8px">${levelDescriptions[state.settings.level]}</p>`;}
function toggle(key,title,description=''){return `<div class="toggle-row"><div><label id="lbl-${key}">${title}</label>${description?`<p>${description}</p>`:''}</div><button type="button" class="toggle" role="switch" aria-labelledby="lbl-${key}" aria-checked="${!!state.settings[key]}" data-toggle="${key}"></button></div>`;}
function lessonBox(title,text){return `<div class="method-box"><h3>${title}</h3><p>${text}</p></div>`;}
function title(title,desc){return `<div class="tab-title"><h1>${title}</h1>${desc?`<p class="lead no-margin">${desc}</p>`:''}</div>`;}
function home(){const sm=P.summarize(state.progress[mode()]);const r=run(),pending=r&&r.stage!=='result';return `<div class="home-intro"><h1>Hora de treinar</h1><p class="lead">Três perguntas, quatro revelações</p></div>${modeSwitch()}${exerciseSwitch()}<section class="card training-hero home-compact ${isAuditory()?'auditory-home':''}"><span class="badge">${isDuo()?'ANDY · DUAS PESSOAS':'BRYN · UMA PESSOA'}</span><div class="hero-heading">${isAuditory()?'Ouça, deduza, revele':isDuo()?'Dois suspeitos, um mentiroso':'Uma pessoa, duas mãos'}</div>${isAuditory()?'<p class="small auditory-home-intro">Três respostas faladas, quatro deduções juntas</p>'+auditoryControl('home-auditory-interval'):'<div class="home-level"><h3>Assistência</h3>'+levelControl()+'</div>'+toggle('presentation','Dicas de apresentação')}${pressBtn(pending?'resume':'start',pending?'Continuar exercício':isAuditory()?'Começar treino auditivo':'Começar treinamento')}${pending?pressBtn('discard','Abandonar exercício','btn full small-btn'):''}<div class="hero-metrics"><div><b>${sm.n}</b><span>Exercícios</span></div><div><b>${sm.n?sm.accuracy+'%':'—'}</b><span>Acertos</span></div><div><b>${sm.seen}/${P.cases[mode()].length}</b><span>Combinações</span></div></div></section><button type="button" class="btn full secondary" data-nav="learn">${icon('book')} Aprender o método</button>${!storageOK?'<p class="fine">O navegador não permitiu salvar seu progresso localmente</p>':''}`;}
function transcript(end=run().stage==='questions'?run().q:2,force=false){const r=run(),c=scenario(),showNormalized=force||state.settings.level==='guided';if(state.settings.memory&&!force&&!showNormalized)return '';return `<div class="section-label">Respostas ${end===2?'recebidas':'anteriores'}</div><div class="card transcript">${[0,1,2].slice(0,end+1).map(i=>`<div class="transcript-item"><span class="number">${i+1}</span><div><span class="q-small">${question(i)}</span><strong>${esc(speaker(i))}</strong>${showNormalized&&r.normal[i]!==null?`<div class="normal-response">${isDuo()?'Após normalizar':'Resposta-base'}: ${yes(r.normal[i])}</div>`:''}</div><span class="raw-response">${yes(c.raw[i])}</span></div>`).join('')}</div>`;}
function guidedChoice(action,values,labels,correctValue,done){return `<div class="choices ${values.length===4?'four':''}">${values.map((v,i)=>`<button class="choice ${done&&v===correctValue?'correct':''}" type="button" data-action="${action}" data-value="${v}" ${done?'disabled':''}>${labels[i]}</button>`).join('')}</div>`;}
const introDuo='Peça que os dois decidam quem esconde cada objeto, depois escolham quem será completamente honesto e quem mentirá sempre. Congelem esses personagens até o final, uma única resposta por pergunta, de quem quiser responder';
const introSolo='Peça que esconda cada objeto em qualquer mão e escolha um perfil psicológico: mente sempre ou fala sempre a verdade. Congele esse personagem na mente e não troque de papel durante o interrogatório';
// Visual memory: the first two answers locate the two objects. P3 is used only for parity.
let visualAnimation=false;
let resultBaseView=false;
const visualAsset=name=>`./visuals/${name}.webp?v=${VERSION}`;
const visualEmojis={'chave':'🔑','clipe':'📎','tampa':'🔴','botão':'🔘','borracha':'🧽','palito':'🪵','cartão':'💳','saquinho de açúcar':'🧂'};
function visualObject(o){return o.name==='moeda'||o.name==='anel'?`<img class="visual-object-img" src="${visualAsset(o.name==='moeda'?'coin':'ring')}" alt="${esc(o.name)}">`:`<span class="visual-emoji" aria-hidden="true">${visualEmojis[o.name]||'◈'}</span>`;}
function visualMap(positions,options={}){
  const r=run();const duo=isDuo();const actual=options.actual===true;const neutral=options.neutral===true;
  const centers=P.visualCoordinates(positions); const oldCenters=options.animate?P.visualCoordinates(decode().normalized.slice(0,2)):centers;
  const count=positions.filter(v=>v!==null&&v!==undefined).length;
  const heading=neutral?'':actual?'Posição real':'Imagem mental';
  const caption=neutral?'':actual?'Após identificar o perfil':count===2?'Com base nas respostas 1 e 2':'A imagem vai se formando a cada resposta';
  const places=positions.map((v,i)=>v==null?'':`${r.objects[i].name}: ${duo?r.names[v?0:1]:v?'mão direita':'mão esquerda'}`).filter(Boolean).join('; ');
  return `<section class="card visual-map ${duo?'visual-duo':'visual-solo'} ${neutral?'visual-neutral':''} ${options.focus?'focus-map':''}" aria-label="${esc(heading||(duo?'Participantes':'Mãos fechadas do participante'))}${places?' — '+esc(places):''}">${heading?`<div class="row visual-heading"><div><h2>${heading}</h2><p class="fine no-margin">${caption}</p></div>${actual?'<span class="badge">CONFIRMADO</span>':'<span class="badge neutral">PROVISÓRIO</span>'}</div>`:''}<div class="visual-stage"><div class="visual-token-layer ${neutral?'visual-empty':''}">${positions.map((pos,i)=>pos==null?'':`<div class="visual-token ${options.animate?'visual-swap':''}" style="--slot:${centers[i]}%;--from-slot:${oldCenters[i]}%;--arc:${i===0?-14:14}px">${visualObject(r.objects[i])}<span>${esc(upper(r.objects[i].name))}</span></div>`).join('')}</div><div class="visual-locations">${[0,1].map(i=>`<div class="visual-location">${duo?`<div class="visual-person"><div class="visual-avatar">${icon('person')}</div><span class="visual-initial">${i===0?'A':'B'}</span></div>`:`<img class="visual-fist" src="${visualAsset(i===0?'fist-right':'fist-left')}" alt="Punho fechado da mão ${i===0?'direita':'esquerda'}">`}<div class="visual-place-label">${duo?esc(r.names[i]):i===0?'MÃO DIREITA':'MÃO ESQUERDA'}</div>${duo?`<span class="fine">Participante ${i===0?'A':'B'}</span>`:''}</div>`).join('')}</div></div>${actual&&count===2?`<div class="visual-distribution">${positions[0]===positions[1]?'Objetos juntos':'Objetos separados'}</div>`:''}</section>`;
}
const REVEAL_ORDER=['role','together','first','second'];
let focusDialog=null;
let advanceTimer=null;
let lastDialogTrigger=null;
const guided=()=>state.settings.level==='guided';
const trainsCount=()=>isDuo()||state.settings.soloCount;
function countInFlow(r=run()){
  return isDuo()||r.count!=null||((r.stage==='questions'||r.stage==='count')&&state.settings.soloCount);
}
const isFocused=()=>tab==='train'&&state.open&&!!run();
function deductionIndex(r=run()){
  const idx=r.deductionIndex;
  if(Number.isInteger(idx)&&idx>=0&&idx<4)return idx;
  const missing=REVEAL_ORDER.findIndex(k=>r.answers[k]===undefined);
  return missing<0?3:missing;
}
function stepInfo(){
  const r=run();if(isAuditory())return {index:r.stage==='listen'?1:r.stage==='audio-answer'?2:3,total:3,label:r.stage==='listen'?'Escuta':r.stage==='audio-answer'?'Deduções':'Resultado'};
  const g=guided(),countStep=countInFlow(r)?1:0,total=g?9+countStep:7;
  if(r.stage==='questions')return {index:r.q+1,total,label:'Pergunta '+(r.q+1)+' de 3'};
  if(r.stage==='count')return {index:4,total,label:'Contagem'};
  if(r.stage==='role')return {index:4+countStep,total,label:'Perfil psicológico'};
  if(r.stage==='visual')return {index:5+countStep,total,label:'Imagem mental'};
  if(r.stage==='deduce')return {index:(g?6+countStep:4)+deductionIndex(),total,label:'Revelação '+(deductionIndex()+1)+' de 4'};
  return {index:total,total,label:'Exercício concluído'};
}
function focusHeader(){
  const s=stepInfo();
  return `<header class="focus-header">
    <button class="focus-icon" data-action="pause" aria-label="Pausar exercício">${icon('x')}</button>
    <div class="focus-progress"><div class="focus-progress-label"><span>${isAuditory()?'Auditivo · ':''}${modes[mode()]}</span><span>${s.index}/${s.total}</span></div><div class="focus-track" role="progressbar" aria-label="Progresso do exercício" aria-valuemin="0" aria-valuemax="${s.total}" aria-valuenow="${s.index}"><div style="width:${100*s.index/s.total}%"></div></div></div>
    <button class="focus-level" data-action="focus-options" aria-label="${isAuditory()?'Ajustes do treino auditivo':'Nível de assistência: '+levelNames[state.settings.level]}">${icon('settings')}<span>${isAuditory()?'Áudio':levelNames[state.settings.level]}</span></button>
  </header>`;
}
function focusTools(result=false){
  const r=run(),canHistory=guided()||!state.settings.memory||result;
  return `<div class="focus-tools">
    ${result?`<button data-action="focus-review">${icon('book')} Explicação</button>`:state.settings.level!=='hidden'?`<button data-action="focus-method">${icon('light')} Método</button>`:''}
    ${state.settings.presentation?`<button data-action="focus-presentation">${icon('person')} Apresentação</button>`:''}
    ${canHistory?`<button data-action="focus-history">${icon('book')} Respostas</button>`:''}
    ${!result&&r.stage==='deduce'&&deductionIndex()>0?`<button data-action="deduction-back" aria-label="Voltar à revelação anterior">${icon('chevron')} Voltar</button>`:''}
  </div>`;
}
function focusPrompt(label,questionHtml,extra=''){
  return `<div class="focus-prompt"><div class="focus-kicker">${label}</div><h1>${questionHtml}</h1>${extra}</div>`;
}
function focusMap(positions=[null,null],options={}){
  const visible=state.settings.showMental||run()?.stage==='result';
  const displayed=visible?positions:[null,null];
  return visualMap(displayed,{...options,actual:visible&&!!options.actual,animate:visible&&!!options.animate,neutral:displayed.every(v=>v==null),focus:true});
}
function mentalPositions(){
  const r=run(),d=decode();
  // A provisional picture is a memory aid, never an assertion about the real locations.
  // Reveal objects only after their corresponding question has appeared.
  return [0,1].map(i=>r.stage==='questions'&&i>r.q?null:d.normalized[i]);
}
function focusFeedback(){
  return `<div class="focus-feedback ${notice?notice.good?'good':'bad':''}" role="status" aria-live="polite">${notice?esc(notice.text):''}</div>`;
}
function focusLayout(prompt,map,controls,{result=false}={}){
  return `<div class="focus-exercise ${result?'focus-result':''}"><div class="focus-main" ${focusDialog?'inert':''}>
    ${focusHeader()}
    <div class="focus-center">${prompt}<div class="focus-visual">${map}</div></div>
    <div class="focus-controls">${focusFeedback()}${!result&&!controls.includes('focus-decision')?'<div class="focus-decision empty" aria-hidden="true"></div>':''}${controls}${focusTools(result)}</div>
  </div>${focusDialog?focusDialogMarkup():''}</div>`;
}
function nextButton(action,label){return pressBtn(action,label,'btn primary focus-next');}
function focusChoice(action,values,labels,correctValue=null,done=false){
  return guidedChoice(action,values,labels,correctValue,done);
}
function normalizedChips(){
  const r=run(),c=scenario(),d=decode();
  if(!isDuo())return `<div class="focus-chips" aria-label="Respostas-base">${d.normalized.map((b,i)=>`<span><small>P${i+1}</small> ${yes(b)}</span>`).join('')}</div>`;
  return `<div class="focus-normalization" aria-label="Resposta original e resposta-base de A">
    <p class="normalization-caption">Original → base de ${esc(r.names[0])} (A)</p>
    <div class="normalization-grid">${d.normalized.map((b,i)=>{
      const source=c.speakers[i],letter=source===0?'A':'B',name=esc(r.names[source]),raw=yes(c.raw[i]),base=yes(b);
      return `<div class="normalization-item" aria-label="Pergunta ${i+1}, ${name} (${letter}) respondeu ${raw}, ${source===1?'invertida':'mantida'}, base ${base}">
        <span class="normalization-source">P${i+1} · ${name} (${letter})</span>
        <div class="normalization-flow"><span>${raw}</span><span aria-hidden="true">→</span><strong>${base}</strong></div>
        <small>${source===1?'Invertida':'Mantida'}</small>
      </div>`;
    }).join('')}</div>
  </div>`;
}
function questionScreen(){
  const r=run(),c=scenario(),i=r.q,g=guided(),normalizing=g&&isDuo(),done=normalizing&&r.normal[i]!==null;
  const reference=normalizing?`<p class="focus-reference">A = ${esc(r.names[0])} · B = ${esc(r.names[1])}</p>`:'';
  const prompt=focusPrompt('Pergunta '+(i+1)+' de 3',question(i),`<div class="focus-spoken"><span>${esc(speaker(i))}${normalizing?' ('+(c.speakers[i]===0?'A':'B')+')':''} respondeu</span><div class="focus-reply"><strong>${yes(c.raw[i])}</strong><button class="focus-audio" data-action="replay-audio" aria-label="${state.settings.audio==='full'?'Ouvir pergunta e resposta':'Ouvir resposta'}" title="${state.settings.audio==='full'?'Ouvir pergunta e resposta':'Ouvir resposta'}">${icon('volume')}</button></div></div>${reference}`);
  const nextLabel=i<2?'Próxima pergunta':g?(trainsCount()?'Contar os SIM':'Identificar o perfil'):'Fazer as deduções';
  const controls=normalizing?`<div class="focus-decision"><b>Se ${esc(r.names[0])} (A) respondesse, seria…</b><span>${c.speakers[i]===1?'B respondeu: inverta':'A respondeu: mantenha'}</span></div>${done?nextButton('next-question',nextLabel):focusChoice('normalize',[1,0],['SIM','NÃO'],Number(decode().normalized[i]))}`:nextButton('next-question',nextLabel);
  return focusLayout(prompt,focusMap(mentalPositions()),controls);
}
function countScreen(){
  const r=run(),d=decode();
  return focusLayout(focusPrompt('Contagem',isDuo()?'Quantos SIM na base de A?':'Quantos SIM existem?',normalizedChips()),focusMap(d.normalized.slice(0,2)),`<div class="focus-decision"><span>${isDuo()?'A mantém, B inverte · Conte os SIM da base em destaque':'Conte apenas as respostas-base'}</span></div>${r.count===null?focusChoice('count',[0,1,2,3],['0','1','2','3']):nextButton('count-next','Identificar o perfil')}`);
}
function roleScreen(){
  const r=run(),d=decode();
  return focusLayout(focusPrompt('Perfil psicológico',isDuo()?`${esc(r.names[0])} (A) mente ou diz a verdade?`:'Mente ou diz a verdade?',r.count!=null?`<div class="focus-count">${d.count} SIM <span>· ${d.count%2?'Ímpar':'Par'}</span></div>`:''),focusMap(d.normalized.slice(0,2)),`<div class="focus-decision"><span>Ímpar = verdade · Par = mentira</span></div>${r.role===null?focusChoice('role',[1,0],['Diz a verdade','Mente']):nextButton('role-next','Visualizar posições')}`);
}
function visualScreen(){
  const r=run(),d=decode(),done=!!r.visualCorrected;
  return focusLayout(focusPrompt('Imagem mental',done?(d.truthA?'Posições mantidas':'Posições invertidas'):'Manter ou inverter?',`<p class="focus-reference">${isDuo()?esc(r.names[0])+' (A) ':''}${d.truthA?'Diz a verdade':'Mente'}</p>`),focusMap((done?d.actual:d.normalized).slice(0,2),{actual:done,animate:visualAnimation&&done&&!d.truthA}),`<div class="focus-decision"><span>${done?'Esta é a disposição real dos objetos':'Decida o que fazer com a imagem mental'}</span></div>${done?nextButton('visual-next','Fazer as deduções'):focusChoice('visual-choice',[1,0],['Manter','Inverter'])}`);
}
function deductionHint(k,r,d){if(k==='role')return `${d.count} SIM → ${d.count%2?'ímpar':'par'} → ${isDuo()?(d.truthA?esc(r.names[1]):esc(r.names[0]))+' mente':d.truthA?'verdade':'mentira'}`;const i=k==='first'?0:k==='second'?1:2;return `${yes(d.normalized[i])}${d.truthA?' mantido':' invertido'} → ${yes(d.actual[i])} real`;}
function deductionScreen(){
  const r=run(),d=decode(),idx=deductionIndex(r),k=REVEAL_ORDER[idx],done=guided()&&P.compareAnswer(scenario(),r.answers).checks[k];
  return focusLayout(focusPrompt('Revelação '+(idx+1)+' de 4',promptFor(k),guided()?`<p class="focus-reference">${deductionHint(k,r,d)}</p>`:''),focusMap(guided()?d.actual.slice(0,2):mentalPositions(),{actual:guided()}),done?nextButton('deduction-next',idx===3?'Conferir revelações':'Próxima revelação'):`<div class="choices">${[0,1].map(v=>`<button class="choice ${r.answers[k]===v?'selected':''}" type="button" aria-pressed="${r.answers[k]===v}" data-answer="${k}" data-value="${v}">${esc(labelFor(k,v))}</button>`).join('')}</div>`);
}
function resultRows(){
  const r=run(),ret=r.result,expected=P.compareAnswer(scenario(),r.answers).expected;
  return `<div class="focus-result-list">${REVEAL_ORDER.map((k,i)=>`<div class="focus-result-row ${ret.checks[k]?'':'bad'}" style="--reveal-delay:${i*85}ms">${icon(ret.checks[k]?'check':'x')}<span>${k==='role'?(isDuo()?'Mentiroso':'Perfil'):k==='together'?'Distribuição':upper(r.objects[k==='first'?0:1].name)}</span><b>${esc(labelFor(k,expected[k]))}</b></div>`).join('')}</div>`;
}
function resultScreen(){
  const r=run(),d=decode(),ret=r.result,ok=ret.correct,clean=ok&&!ret.checkpointErrors&&!ret.usedHint;
  const detail=clean?'Sem ajuda e sem erros':ret.checkpointErrors?`${ret.checkpointErrors} erro(s) no raciocínio · revisão prioritária`:ok?'Acerto com apoio do método':'Esta combinação voltará em breve';
  const prompt=focusPrompt('Resultado',ok?'Muito bem!':`${ret.score} de 4 corretas`,`<p class="focus-reference">${detail}</p>${resultRows()}`);
  return focusLayout(prompt,focusMap((resultBaseView?d.normalized:d.actual).slice(0,2),{actual:!resultBaseView}),`<div class="focus-result-actions"><button class="focus-text-btn" data-action="compare-visual">${icon('eye')} ${resultBaseView?'Ver posição real':'Comparar imagem mental'}</button><div class="focus-next-row">${pressBtn('repeat','Repetir','btn')}${nextButton('start','Próximo exercício')}</div></div>`,{result:true});
}
function resultReview(){
  const r=run(),d=decode(),c=scenario(),ret=r.result,expected=P.compareAnswer(c,r.answers).expected;
  return `<p><b>${ret.score} de 4 revelações corretas</b> · ${Math.round(ret.ms/1000)} s · ${ret.checkpointErrors||0} erro(s) durante o passo a passo</p><div class="result-list">${REVEAL_ORDER.map(k=>`<div class="result-row ${ret.checks[k]?'':'bad'}">${icon(ret.checks[k]?'check':'x')}<div><span>${promptFor(k)}</span><b>${esc(labelFor(k,expected[k]))}</b>${ret.checks[k]?'':`<span>Você marcou: ${esc(labelFor(k,r.answers[k]))}</span>`}</div></div>`).join('')}</div>
  <h3>Como chegar às respostas</h3><p>${isDuo()?`A = ${esc(r.names[0])}, B = ${esc(r.names[1])}. Mantenha A e inverta B`:'Mantenha as respostas antes da contagem'}</p>
  <table class="rule-table"><thead><tr><th>P</th><th>Resposta</th><th>Base</th><th>Real</th></tr></thead><tbody>${c.raw.map((b,i)=>`<tr><td>${i+1}</td><td>${esc(isDuo()?r.names[c.speakers[i]]+' · ':'')}${yes(b)}</td><td>${yes(d.normalized[i])}</td><td class="yes">${yes(d.actual[i])}</td></tr>`).join('')}</tbody></table>
  <p><b>${d.count} SIM · ${d.count%2?'ímpar':'par'}</b>, ${isDuo()?esc(r.names[0])+' (A) ':''}${d.truthA?'diz a verdade':'mente'}. ${d.truthA?'Mantenha':'Inverta'} as três respostas-base</p><p>P1 localiza ${r.objects[0].article} ${r.objects[0].name}, P2 localiza ${r.objects[1].article} ${r.objects[1].name}, P3 indica se estão juntos</p><p class="fine">${!ret.correct||ret.checkpointErrors?'O cenário receberá prioridade na revisão':ret.usedHint?'O acerto assistido será revisado em breve':'O intervalo desta combinação aumentou'}</p>`;
}
function methodHintContent(){
  const r=run(),d=decode();
  if(r.stage==='questions'){
    const i=r.q;
    return `<p>${normalizeExplanation(i)}</p><p>${i<2?'Use a resposta-base para posicionar mentalmente o objeto':'Use a terceira resposta somente na contagem'}</p>${focusMap([0,1].map(j=>j<=i?d.normalized[j]:null))}`;
  }
  if(r.stage==='count')return `<p>${isDuo()?'Mantenha as respostas de A e inverta as de B. ':''}Conte os SIM da linha de respostas-base</p>${normalizedChips()}`;
  if(r.stage==='role')return `<p>${parityRule()}</p>${normalizedChips()}`;
  if(r.stage==='visual')return `<p>${d.truthA?'Mantenha a imagem mental: a referência diz a verdade':'Inverta os dois objetos: a referência mente'}</p>${focusMap(d.normalized.slice(0,2))}`;
  if(r.stage==='deduce')return `<p>${parityRule()}</p>${normalizedChips()}<p>${deductionHint(REVEAL_ORDER[deductionIndex()],r,d)}</p>${focusMap(d.actual.slice(0,2),{actual:true})}`;
  return resultReview();
}
function presentationContent(){
  const r=run();
  if(r.stage==='questions')return r.q===0?(isDuo()?introDuo:introSolo):r.q===1?'Mantenha o ritmo de uma conversa comum, sem enfatizar as palavras SIM ou NÃO':'A terceira pergunta deve soar tão natural quanto as anteriores, sem mencionar a contagem';
  if(r.stage==='result')return 'Faça as revelações aos poucos. Identificar quem mente permite continuar com novas perguntas de SIM ou NÃO, desde que os papéis permaneçam fixos';
  return 'Na apresentação real, revele primeiro se os objetos estão juntos ou separados, depois a localização de cada um e, por fim, o perfil de quem mentiu. Evite fazer uma revelação lógica demais';
}
function focusDialogMarkup(){
  const name=focusDialog==='options'&&isAuditory()?'Ajustes do treino auditivo':{method:'Dica do método',presentation:'Dica de apresentação',history:'Respostas recebidas',options:'Assistência e áudio',review:'Como chegar à resposta'}[focusDialog];
  let content='';
  if(focusDialog==='method')content=methodHintContent();
  if(focusDialog==='presentation')content=`<p>${presentationContent()}</p>`;
  if(focusDialog==='history')content=transcript(run().stage==='questions'?run().q:2,run().stage==='result');
  if(focusDialog==='review')content=resultReview();
  if(focusDialog==='options'&&isAuditory())content=auditoryControl('focus-auditory-interval');
  else if(focusDialog==='options')content=`${levelControl()}<div class="divider"></div>${audioControl('focus-audio-mode')}${toggle('presentation','Dicas de apresentação')}${toggle('showMental','Mostrar imagem mental','Visualizar a posição dos objetos durante o treinamento')}${toggle('memory','Treino de memória','Ocultar respostas anteriores sem o guia')}${!isDuo()?toggle('soloCount','Treinar contagem de SIM','Etapa opcional no modo guiado individual'):''}`;
  return `<div class="focus-overlay"><button class="focus-backdrop" data-action="focus-close" aria-label="Fechar painel"></button><section class="focus-sheet" role="dialog" aria-modal="true" aria-label="${name}"><div class="focus-sheet-head"><h2>${name}</h2><button class="focus-icon" data-action="focus-close" aria-label="Fechar ${name}">${icon('x')}</button></div><div class="focus-sheet-content">${content}</div>${nextButton('focus-close','Fechar')}</section></div>`;
}
function openFocusDialog(name){
  if(isAuditory()&&!['options','review'].includes(name))return;
  if(isAuditory()&&name==='review'&&run()?.stage!=='result')return;
  cancelAdvance();stopSpeech();
  if(name==='method'){if(state.settings.level==='hidden')return;markHint();}
  if(name==='presentation'&&!state.settings.presentation)return;
  if(name==='history'&&state.settings.memory&&!guided()&&run().stage!=='result')return;
  lastDialogTrigger=document.activeElement?.dataset?.action||null;
  focusDialog=name;saveRender();
  document.querySelector('.focus-sheet-head button')?.focus();
}
function closeFocusDialog(){
  const trigger=lastDialogTrigger;
  focusDialog=null;lastDialogTrigger=null;render();
  if(trigger)document.querySelector(`.focus-main [data-action="${trigger}"]`)?.focus();
}
function cancelAdvance(){clearTimeout(advanceTimer);advanceTimer=null;}
function queueAdvance(action,delay=420){
  cancelAdvance();const r=run(),stage=r.stage,q=r.q,level=state.settings.level,idx=deductionIndex(r);
  advanceTimer=setTimeout(()=>{
    advanceTimer=null;
    if(!isFocused()||run()!==r||r.stage!==stage||r.q!==q||state.settings.level!==level||focusDialog||(stage==='deduce'&&deductionIndex(r)!==idx))return;
    handleAction(action);
  },delay);
}
function chooseDeduction(k,v){
  const r=run();if(!r||r.stage!=='deduce'||k!==REVEAL_ORDER[deductionIndex()]||![0,1].includes(v))return;
  if(guided()&&!P.compareAnswer(scenario(),{[k]:v}).checks[k]){
    cancelAdvance();r.checkpointErrors++;notice={good:false,text:'Tente novamente, revise a imagem e a regra'};buzz(true);saveRender();return;
  }
  cancelAdvance();r.deductionIndex=deductionIndex(r);r.answers[k]=v;buzz();
  if(guided()){
    notice={good:true,text:'Isso mesmo!'};saveRender();queueAdvance('deduction-next',360);
  }else advanceDeduction();
}
function advanceDeduction(){
  const r=run();if(!r||r.stage!=='deduce')return;
  const idx=deductionIndex(r);if(r.answers[REVEAL_ORDER[idx]]===undefined)return;
  notice=null;
  if(idx<3){r.deductionIndex=idx+1;saveRender(true);}
  else if(P.keys.every(k=>r.answers[k]!==undefined))submit();
  else{delete r.deductionIndex;saveRender(true);}
}

function auditoryMap(actual=false){
  if(!state.settings.auditoryMental)return '';
  const r=run(),d=decode(),n=r.stage==='listen'?auditoryProgress:3;
  const positions=(actual?d.actual:d.normalized).slice(0,2).map((v,i)=>i<n?v:null);
  return `<div class="auditory-visual">${visualMap(positions,{focus:true,actual,neutral:positions.every(v=>v==null)})}</div>`;
}
function auditoryLayout(center,footer,stage){
  return `<div class="focus-exercise auditory-exercise auditory-${stage}"><div class="focus-main auditory-main" ${focusDialog?'inert':''}>${focusHeader()}<div class="auditory-center">${center}</div><div class="auditory-footer">${footer}</div></div>${focusDialog?focusDialogMarkup():''}</div>`;
}
function auditoryListen(){
  const r=run(),map=auditoryMap();
  const content=`<div class="auditory-listen-content"><div class="focus-kicker">Escuta</div><h1>${auditoryPlaying?'Ouça as três respostas':'Pronto para ouvir?'}</h1><div class="auditory-headphone ${auditoryPlaying?'playing':''}">${icon('headphones')}</div><div class="auditory-dots" aria-label="${auditoryProgress} de 3 respostas">${[1,2,3].map(i=>`<span class="${i<auditoryProgress?'passed':i===auditoryProgress?'current':''}">${i}</span>`).join('')}</div><p class="auditory-reference">${isDuo()?esc('A = '+r.names[0]+'  ·  B = '+r.names[1]):'Mão direita como referência'}</p><p class="fine no-margin">${esc(upper(r.objects[0].name))} · ${esc(upper(r.objects[1].name))} · Juntos ou separados</p></div>`;
  const footer=auditoryPlaying?pressBtn('auditory-stop',icon('pause')+' Pausar áudio','btn full secondary'):pressBtn('auditory-play',icon('volume')+' Ouvir sequência','btn primary focus-next');
  return auditoryLayout(`<div class="auditory-listen-grid ${map?'with-map':''}">${content}${map}</div>`,footer+(r.heard&&!auditoryPlaying?pressBtn('auditory-return','Voltar às deduções','btn full secondary'):'')+'<p class="fine auditory-footnote">As respostas não aparecem na tela</p>','listen');
}
function auditoryAnswer(){
  const r=run(),map=auditoryMap(),answered=REVEAL_ORDER.filter(k=>[0,1].includes(r.answers[k])).length;
  const form=`<div class="auditory-form"><div class="focus-kicker">Deduções · ${answered}/4</div><h1>O que você deduziu?</h1><div class="auditory-choices">${REVEAL_ORDER.map(k=>`<div class="auditory-choice-group"><div class="auditory-choice-label">${k==='role'?(isDuo()?'Quem está mentindo?':'Perfil psicológico'):k==='together'?'Distribuição':esc(upper(r.objects[k==='first'?0:1].name))}</div><div class="auditory-choice-row">${(k==='together'?[1,0]:[0,1]).map(v=>`<button type="button" class="choice ${r.answers[k]===v?'selected':''}" data-auditory-answer="${k}" data-value="${v}" aria-pressed="${r.answers[k]===v}">${esc(labelFor(k,v))}</button>`).join('')}</div></div>`).join('')}</div></div>`;
  return auditoryLayout(`<div class="auditory-answer-grid ${map?'with-map':''}">${form}${map}</div>`,pressBtn('auditory-play',icon('repeat')+' Repetir sequência','focus-text-btn auditory-replay')+pressBtn('auditory-submit','Confirmar respostas','btn primary focus-next',answered===4?'':'disabled'),'answer');
}
function auditoryResult(){
  const r=run(),ret=r.result,map=auditoryMap(true);
  const content=`<div class="auditory-result-grid ${map?'with-map':''}"><div class="auditory-result-content"><div class="focus-kicker">Resultado</div><h1>${ret.correct?'Muito bem!':ret.score+' de 4 corretas'}</h1><p class="focus-reference">${ret.correct?'Todas as revelações corretas':'Este cenário voltará com prioridade'}</p>${resultRows()}</div>${map}</div>`;
  const footer=`<div class="auditory-result-tools">${pressBtn('auditory-result-audio',icon('volume')+' Ouvir resultado','focus-text-btn')}${pressBtn('focus-review',icon('book')+' Explicação','focus-text-btn')}</div><div class="focus-next-row">${pressBtn('repeat','Repetir','btn')}${nextButton('start','Próximo exercício')}</div>`;
  return auditoryLayout(content,footer,'result');
}
function chooseAuditory(k,v){
  const r=run();if(!isAuditory()||!isFocused()||r?.stage!=='audio-answer'||!r.heard||!REVEAL_ORDER.includes(k)||![0,1].includes(v))return;
  r.answers[k]=v;buzz();saveRender();
}
function submitAuditory(){
  const r=run();if(!isAuditory()||!isFocused()||r?.stage!=='audio-answer'||!r.heard||!REVEAL_ORDER.every(k=>[0,1].includes(r.answers[k])))return;
  stopSpeech();const c=scenario(),ret=P.compareAnswer(c,r.answers),ms=Math.min(86400000,Math.max(0,Date.now()-r.startedAt));
  r.result={...ret,ms,checkpointErrors:0,usedHint:!!r.usedHint||state.settings.auditoryMental};r.normal=decode().normalized;
  P.recordAttempt(state.progress[mode()],c,r.result);r.stage='result';notice=null;buzz(!ret.correct);saveRender(true);playAuditoryResult();
}
function train(){const r=run();if(!state.open||!r)return home();if(isAuditory()){if(r.stage==='listen')return auditoryListen();if(r.stage==='audio-answer')return auditoryAnswer();if(r.stage==='result')return auditoryResult();return home();}switch(r.stage){case'questions':return questionScreen();case'count':return countScreen();case'role':return roleScreen();case'visual':return visualScreen();case'deduce':return deductionScreen();case'result':return resultScreen();default:return home();}}
function lessonStep(i,head,body){return `<div class="learn-step"><span class="step-number">${i}</span><div><h3>${head}</h3><p>${body}</p></div></div>`;}
function methodLearn(){const duo=isDuo();return `<section class="card"><h2>O método em quatro passos</h2>${lessonStep(1,duo?'Escolha A e B mentalmente':'Defina a direita como referência',duo?'A primeira pessoa é A e a segunda é B durante toda a rotina. Uma deve dizer sempre a verdade e a outra deve mentir sempre':'A direita é a mão direita do participante, não a sua. Ele escolhe se vai mentir ou falar a verdade')}${lessonStep(2,'Faça as três perguntas',`A moeda está ${duo?'com A':'na sua mão direita'}? O anel está ${duo?'com A':'na sua mão direita'}? Os dois estão ${duo?'com a mesma pessoa':'na mesma mão'}? ${duo?'Qualquer participante pode responder, mas somente uma resposta por pergunta':'A pessoa responde SIM ou NÃO a cada pergunta'}`)}${lessonStep(3,duo?'Normalize e conte':'Conte diretamente',duo?'Mantenha as respostas de A e inverta somente as respostas de B. Conte os SIM desses três resultados':'Não inverta as respostas nesta etapa, conte os SIM das três perguntas')}${lessonStep(4,'Mantenha ou inverta tudo',duo?'Se a quantidade de SIM for ímpar, A diz a verdade e B mente, mantenha as respostas-base. Se for par, A mente e B diz a verdade, inverta todas as respostas-base':'Se a quantidade de SIM for ímpar, o participante fala a verdade, mantenha as três respostas. Se for par, ele mente, inverta as três respostas')}</section><section class="card"><h2>Memorize esta regra</h2><div class="grid2"><div class="method-box no-margin"><h3>1 ou 3 SIM</h3><p>Ímpar<br><b>${duo?'A diz a verdade':'Verdade'}</b><br>Mantenha tudo</p></div><div class="method-box no-margin"><h3>0 ou 2 SIM</h3><p>Par<br><b>${duo?'A mente':'Mentira'}</b><br>Inverta tudo</p></div></div><p class="small no-margin" style="margin-top:12px"><b>Verdade é ímpar, mentira é par</b></p></section><section class="card"><h2>Exemplo resolvido</h2><p class="small">${duo?'A = Pedro, B = Mariana. Mariana responde NÃO à P1, Pedro SIM à P2 e Mariana SIM à P3':'A pessoa responde SIM à P1, NÃO à P2 e SIM à P3'}</p><table class="rule-table"><thead><tr><th>P</th><th>Recebida</th><th>Base</th><th>Real</th></tr></thead><tbody>${duo?'<tr><td>1</td><td>Mariana · NÃO</td><td>SIM</td><td>NÃO</td></tr><tr><td>2</td><td>Pedro · SIM</td><td>SIM</td><td>NÃO</td></tr><tr><td>3</td><td>Mariana · SIM</td><td>NÃO</td><td>SIM</td></tr>':'<tr><td>1</td><td>SIM</td><td>SIM</td><td>NÃO</td></tr><tr><td>2</td><td>NÃO</td><td>NÃO</td><td>SIM</td></tr><tr><td>3</td><td>SIM</td><td>SIM</td><td>NÃO</td></tr>'}</tbody></table><p class="small" style="margin-top:12px"><b>Dois SIM na base</b>, número par. ${duo?'Pedro mente, Mariana fala a verdade. Inverta as três respostas-base. Ambos os objetos estão com Mariana':'O participante mente. Inverta as três respostas. A moeda está na esquerda, o anel está na direita e os objetos estão separados'}</p></section><section class="card"><h2>As 8 possibilidades da resposta-base</h2><p class="fine">${duo?'As 64 combinações de interlocutores sempre se reduzem a estas 8 sequências após a normalização':'As 8 sequências possíveis no interrogatório individual'}</p><table class="rule-table"><thead><tr><th>Base</th><th>${duo?'Perfil A':'Perfil'}</th><th>Moeda</th><th>Anel</th></tr></thead><tbody>${Array.from({length:8},(_,n)=>{const raw=[2,1,0].map(i=>!!(n&(1<<i))),d=P.decode(raw);return `<tr><td>${raw.map(v=>v?'S':'N').join(' · ')}</td><td>${d.truthA?'Verdade':'Mentira'}</td><td>${d.first?(duo?'A':'D'):(duo?'B':'E')}</td><td>${d.second?(duo?'A':'D'):(duo?'B':'E')}</td></tr>`;}).join('')}</tbody></table><p class="fine no-margin" style="margin-top:10px">${duo?'A e B são referências mentais fixas':'D = direita do participante, E = esquerda do participante'}</p></section><button class="btn primary full" data-action="learn-start">Praticar com o passo a passo</button>`;}
function presentationLearn(){const duo=isDuo();return `<section class="card"><span class="badge">${duo?'VARIAÇÃO DE ANDY':'VERSÃO INDIVIDUAL'}</span><h2 style="margin-top:12px">Roteiro de apresentação</h2><p>Dois objetos comuns, sem preparação, sem detector de mentiras e sem precisar justificar poderes especiais</p><div class="divider"></div><h3>1 · As escolhas secretas</h3><div class="prompt-text">${duo?'Enquanto eu estiver de costas, decidam quem vai esconder cada objeto. Vocês podem dividir os dois ou deixar tudo com uma pessoa':'Enquanto eu estiver de costas, coloque os objetos nas mãos como quiser. Pode ficar um em cada mão ou os dois juntos'}</div><div class="divider"></div><h3>2 · Congele o perfil psicológico</h3><div class="prompt-text">${duo?'Imaginem que vocês estão sendo interrogados. Um vai assumir o perfil de uma pessoa absolutamente honesta, o outro de um mentiroso compulsivo. Decidam quem será quem, imaginem esse personagem e congelem essa imagem na mente. A partir desse momento, não podem trocar de personagem, independentemente do que eu perguntar':'Imagine que você está sendo interrogado. Você precisa escolher um perfil psicológico: alguém completamente honesto ou um mentiroso compulsivo. Visualize esse personagem, congele essa imagem na mente e, a partir de agora, não mude de personagem, independentemente do que eu perguntar'}</div><div class="divider"></div><h3>3 · Combine como responder</h3><div class="prompt-text">${duo?'Vou fazer algumas perguntas. Qualquer um de vocês pode responder, como preferir, mas quero uma única resposta por pergunta, apenas SIM ou NÃO. O honesto sempre diz a verdade e o mentiroso sempre diz o contrário da verdade':'Vou fazer algumas perguntas. Responda apenas SIM ou NÃO, sempre seguindo o perfil que escolheu. Se decidiu mentir, diga o contrário da verdade em todas as respostas'}</div><div class="divider"></div><h3>4 · Pergunte naturalmente</h3><div class="prompt-text">${duo?'A moeda está com [nome A]?<br>O anel está com [nome A]?<br>Os dois objetos estão com a mesma pessoa?':'A moeda está na sua mão direita?<br>O anel está na sua mão direita?<br>Os dois objetos estão na mesma mão?'}</div><p class="fine" style="margin-top:10px">Não imponha uma ordem de respostas no modo de duas pessoas e não permita respostas simultâneas ou ambíguas</p></section><section class="card"><h2>A sequência de revelações</h2>${lessonStep(1,'Primeiro, a distribuição','Os objetos estão juntos ou separados? Faça a revelação antes de dizer onde cada um está')}${lessonStep(2,'A localização do primeiro objeto','Revele uma localização sem exigir que a pessoa mostre tudo imediatamente')}${lessonStep(3,'A localização do segundo objeto','Crie um pequeno intervalo para que a experiência respire')}${lessonStep(4,'O perfil psicológico',duo?'Identifique quem estava mentindo e quem dizia a verdade':'Identifique se a pessoa mentiu ou disse a verdade o tempo inteiro')}</section><section class="card"><h2>Depois das três perguntas</h2><p>Agora que você sabe quem mente, pode fazer outras perguntas objetivas de SIM ou NÃO e interpretar as respostas, desde que os participantes conheçam a verdade e mantenham seus personagens</p><p class="small no-margin">As perguntas adicionais não entram na contagem inicial. Se uma pessoa não souber a resposta, não há como fazer uma dedução confiável</p></section>${duo?'<section class="card"><h2>Amplie a experiência</h2><p class="no-margin">Pense em dois alvos distribuídos entre dois lugares ou pessoas, em vez de apenas duas mãos. A decisão sobre quem diz a verdade continua sendo independente de onde os objetos estão. É possível usar duas portas, dois bolsos ou até pessoas escondidas em dois lugares</p></section>':''}`;}
function learn(){return `${title('Aprenda o método','Um guia prático para dominar a rotina, do primeiro exercício à apresentação natural')}${modeSwitch()}<div class="mode-switch" aria-label="Tipo de tutorial"><button data-learn="method" aria-pressed="${learnTab==='method'}">${icon('book')} Método</button><button data-learn="presentation" aria-pressed="${learnTab==='presentation'}">${icon('light')} Apresentação</button></div>${learnTab==='method'?methodLearn():presentationLearn()}`;}
function patternLabel(c){const letters=c.speakers.map(i=>i===0?'A':'B').join(' / ');const counts=P.decode(c.raw,c.speakers);return isDuo()?`Respostas ${letters} · ${counts.count} SIM após normalizar`:`${c.raw.map(v=>v?'SIM':'NÃO').join(' · ')}`;}
function fmtDuration(ms){if(!ms)return '—';const seconds=Math.round(ms/1000);return seconds<60?seconds+' s':Math.floor(seconds/60)+' min '+seconds%60+' s';}
function stats(){const md=state.progress[mode()],s=P.summarize(md);const cap=P.cases[mode()].length;const hard=Object.entries(md.records).filter(([_,v])=>v.errors>0).sort((a,b)=>(b[1].errors/(b[1].n||1)+b[1].errors*.1)-(a[1].errors/(a[1].n||1)+a[1].errors*.1)).slice(0,5);const revision=Object.entries(md.records).filter(([_,v])=>v.dueRound<=md.round+1||v.dueAt>v.lastAt&&Date.now()>=v.dueAt).length;return `${title('Seu progresso','O treinamento se adapta ao que você precisa reforçar')}${modeSwitch()}<div class="stat-grid"><div class="stat-card"><span>Exercícios</span><strong>${s.n}</strong></div><div class="stat-card"><span>4 revelações certas</span><strong>${s.n?s.accuracy+'%':'—'}</strong></div><div class="stat-card"><span>Sem ajuda e sem erros</span><strong>${s.clean}</strong></div><div class="stat-card"><span>Tempo médio</span><strong>${fmtDuration(s.avgMs)}</strong></div><div class="stat-card"><span>Sequência atual</span><strong>${s.streak}</strong><span>sem ajuda</span></div><div class="stat-card"><span>Melhor sequência</span><strong>${s.best}</strong></div></div><section class="card"><div class="row"><h2 class="no-margin">Combinações praticadas</h2><b>${s.seen}/${cap}</b></div><div class="meter"><div style="width:${s.seen/cap*100}%"></div></div><div class="row"><span class="fine">${s.mastered} dominadas</span><span class="fine">${revision} para revisão</span></div><p class="fine no-margin" style="margin-top:10px">Considerada dominada após acertos consecutivos sem dicas nem erros, com intervalo de revisão maior</p></section><section class="card"><h2>Prioridade de revisão</h2>${hard.length?hard.map(([id,v])=>{const c=P.getCase(mode(),id);return `<div class="rank-row"><div><b>${patternLabel(c)}</b><small>${v.errors} erro(s) em ${v.n} treino(s) · ${v.level>=4?'intervalo maior':'em reforço'}</small></div><span class="badge amber">${Math.round(v.errors/v.n*100)}%</span></div>`;}).join(''):'<div class="empty">'+icon('training')+'<p>Sem erros registrados ainda</p><span class="fine">As combinações mais difíceis aparecerão aqui</span></div>'}<p class="fine no-margin" style="margin-top:12px">O algoritmo aumenta a probabilidade dos cenários em que você errou e de outros que compartilham padrões semelhantes</p></section><section class="card"><h2>Últimos exercícios</h2>${md.history.length?md.history.slice(0,8).map(h=>`<div class="history-row">${icon(h.correct?'check':'x')}<div><b class="small">${h.correct?(h.clean?'Acerto sem auxílio':'Acerto com revisão'):'Em revisão'}</b><div class="fine">${h.checkpointErrors?`${h.checkpointErrors} erro(s) durante o passo a passo`:h.usedHint?'Com dicas':'Sem dicas'}</div></div><span class="time">${fmtDuration(h.ms)}</span></div>`).join(''):'<p class="fine">Comece o primeiro exercício para acompanhar sua evolução</p>'}</section><section class="card"><h2>Como a repetição funciona</h2><p class="small">Errou? O cenário volta com prioridade depois de pelo menos um exercício intermediário. Acertou com apoio? Ele retorna em breve. Acertou sem dicas? O intervalo fica maior conforme seu desempenho, considerando tanto o número de exercícios quanto o tempo transcorrido</p><p class="fine no-margin">Os intervalos são uma estratégia adaptativa inspirada em repetição espaçada, não uma medição clínica da memória</p></section><button class="btn full secondary" data-nav="train">Continuar treinando</button>`;}
function settings(){return `${title('Ajustes','Personalize a experiência de aprendizagem')}<section class="card"><h2>Treinamento</h2><h3>Auxílio matemático</h3>${levelControl()}<div class="divider"></div>${toggle('presentation','Dicas de apresentação','Mostrar roteiro e orientações de condução')}${toggle('showMental','Mostrar imagem mental','Visualizar a posição dos objetos durante o treinamento')}${toggle('memory','Treino de memória','Ocultar respostas anteriores nos modos assistido e sem dicas')}${toggle('soloCount','Treinar contagem de SIM','Etapa opcional no modo guiado de uma pessoa')}${toggle('variety','Variar os objetos','Trocar os objetos a cada novo exercício')}${toggle('haptics','Resposta tátil','Quando o navegador e o dispositivo oferecerem suporte')}${audioControl()}${voiceControl()}<div class="divider"></div><h3>Treino auditivo</h3>${auditoryControl('settings-auditory-interval')}</section><section class="card"><h2>Aparência</h2><div class="settings-row"><div><b>Tema</b><p>Acompanhe o sistema ou escolha manualmente</p></div><select id="theme" aria-label="Tema"><option value="system" ${state.settings.theme==='system'?'selected':''}>Sistema</option><option value="light" ${state.settings.theme==='light'?'selected':''}>Claro</option><option value="dark" ${state.settings.theme==='dark'?'selected':''}>Escuro</option></select></div></section><section class="card"><h2>Atualizações</h2><div class="settings-row"><div><span class="fine">Versão instalada</span><h3 class="no-margin">v${VERSION}</h3></div><span class="badge ${remoteVersion&&P.compareVersions(remoteVersion,VERSION)>0?'amber':'neutral'}" id="version-state">${esc(versionStatus)}</span></div><div class="grid2">${pressBtn('check-update',checking?'Verificando…':'Verificar','btn',checking?'disabled':'')}${pressBtn('apply-update','Atualizar aplicativo','btn primary',remoteVersion&&P.compareVersions(remoteVersion,VERSION)>0&&!checking?'':'disabled')}</div><p class="fine no-margin" style="margin-top:10px">Verifica a versão automaticamente somente na abertura real do aplicativo. Seu histórico e suas preferências são preservados</p></section><section class="card"><h2>Dados locais</h2><p class="small">O progresso fica salvo neste navegador e dispositivo. Não depende de conta, API externa ou assinatura</p>${pressBtn('export','Exportar backup do progresso','btn full')}${pressBtn('import','Importar backup do progresso','btn full')}<input id="import-file" type="file" accept=".json,application/json" hidden>${pressBtn('reset','Zerar progresso','btn danger full')}<p class="fine no-margin" style="margin-top:10px">${storageOK?'Armazenamento local disponível':'Não foi possível acessar o armazenamento local neste navegador'}</p></section><p class="fine" style="text-align:center">Polygraph Trainer · v${VERSION}<br>Método de Bryn Reynolds, variação de Andy (Keepers 12)</p>`;}
function render(scroll=false){applyTheme();document.body.classList.toggle('training-focus',isFocused());const screen=$('#screen');let html=tab==='train'?train():tab==='learn'?learn():tab==='stats'?stats():settings();screen.dataset.tab=tab;screen.innerHTML=html;document.querySelectorAll('.bottom-nav [data-nav]').forEach(b=>{if(b.dataset.nav===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});if(scroll)window.scrollTo(0,0);renderCount++;}
function goto(t){stopSpeech();cancelAdvance();focusDialog=null;tab=t;notice=null;render(true);}
function setLevel(l){if(!P.HINTS.includes(l))return;cancelAdvance();state.settings.level=l;const r=state.runs[mode()];if(r&&r.stage!=='result'){if(l==='guided'){r.usedHint=true;if(r.stage==='questions'){for(let i=0;i<r.q;i++){const c=P.getCase(mode(),r.id);r.normal[i]=P.decode(c.raw,c.speakers).normalized[i];}}}if(l!=='guided'&&(r.stage==='count'||r.stage==='role'||r.stage==='visual'))r.stage='deduce';}notice=null;saveRender();if(focusDialog)document.querySelector('.focus-sheet-head button')?.focus();}
function checkpoint(action,v){const r=run(),d=decode();let correctValue,field;if(action==='normalize'){field='normal';correctValue=Number(d.normalized[r.q]);if(r.normal[r.q]!==null)return;}if(action==='count'){field='count';correctValue=d.count;if(r.count!==null)return;}if(action==='role'){field='role';correctValue=Number(d.truthA);if(r.role!==null)return;}if(!field)return;markHint();if(v!==correctValue){r.checkpointErrors++;notice={good:false,text:action==='normalize'?'Ainda não, reveja se esta resposta precisa ser invertida':action==='count'?'Conte novamente apenas os SIM da linha de respostas-base':'Lembre-se: verdade é ímpar, mentira é par'};buzz(true);}else{if(field==='normal')r.normal[r.q]=Boolean(v);else r[field]=v;notice={good:true,text:'Isso mesmo!'};buzz();}saveRender();if(v===correctValue)queueAdvance(action==='normalize'?'next-question':action==='count'?'count-next':'role-next');}
function submit(){cancelAdvance();focusDialog=null;const r=run(),c=scenario();if(!r||r.stage!=='deduce'||!P.keys.every(k=>r.answers[k]!==undefined))return;const result=P.compareAnswer(c,r.answers);const ms=Math.min(24*60*60*1000,Math.max(0,Date.now()-r.startedAt));r.result={...result,ms,checkpointErrors:r.checkpointErrors,usedHint:r.usedHint};P.recordAttempt(state.progress[mode()],c,r.result);r.stage='result';resultBaseView=false;notice=null;buzz(!result.correct);saveRender(true);}
function toggleSetting(k){
  if(!['presentation','memory','variety','haptics','soloCount','showMental','auditoryMental'].includes(k))return;
  state.settings[k]=!state.settings[k];
  if(k==='auditoryMental'&&state.settings.auditoryMental&&isAuditory()&&isFocused()&&run()?.stage!=='result'&&(run()?.heard||auditoryProgress>0))run().usedHint=true;
  if(k==='soloCount'&&!state.settings.soloCount){
    const r=state.runs.solo;
    if(r?.stage==='count'){
      if(!isDuo()){cancelAdvance();notice=null;}
      r.stage='role';
    }
  }
  saveRender();
}
function handleAction(a,v){const r=run();switch(a){case'preview-voice':previewVoice();break;case'auditory-play':playAuditorySequence();break;case'auditory-stop':stopSpeech();render();break;case'auditory-return':if(isAuditory()&&r?.heard&&r.stage==='listen'){stopSpeech();r.stage='audio-answer';if(state.settings.auditoryMental)r.usedHint=true;saveRender(true);}break;case'auditory-submit':submitAuditory();break;case'auditory-result-audio':playAuditoryResult();break;case'start':start();break;case'repeat':start(true);break;case'replay-audio':speakQuestion(true);break;case'resume':focusDialog=null;state.open=true;if(isAuditory()){if(r?.stage==='audio-answer'&&state.settings.auditoryMental)r.usedHint=true;saveRender(true);if(r?.stage==='listen')playAuditorySequence();break;}if(r&&!guided()&&['count','role','visual'].includes(r.stage))r.stage='deduce';if(r&&guided()&&!trainsCount()&&r.stage==='count')r.stage='role';saveRender(true);speakQuestion();break;case'discard':if(confirm('Abandonar este exercício sem registrar o resultado?')){stopSpeech();runMap()[mode()]=null;state.open=false;saveRender(true);}break;case'pause':stopSpeech();cancelAdvance();focusDialog=null;state.open=false;notice=null;saveRender(true);break;case'focus-method':openFocusDialog('method');break;case'focus-presentation':openFocusDialog('presentation');break;case'focus-history':openFocusDialog('history');break;case'focus-options':openFocusDialog('options');break;case'focus-review':openFocusDialog('review');break;case'focus-close':closeFocusDialog();break;case'deduction-next':cancelAdvance();advanceDeduction();break;case'deduction-back':if(r?.stage==='deduce'){cancelAdvance();r.deductionIndex=Math.max(0,deductionIndex(r)-1);notice=null;saveRender();}break;case'normalize':case'count':case'role':if(r)checkpoint(a,Number(v));break;case'next-question':cancelAdvance();if(!r||r.stage!=='questions')break;if(guided()&&isDuo()&&r.normal[r.q]===null)break;if(!isDuo())for(let i=0;i<=r.q;i++)r.normal[i]=decode().normalized[i];if(r.q<2){r.q++;}else{r.stage=guided()?(trainsCount()?'count':'role'):'deduce';}notice=null;saveRender(true);if(r.stage==='questions')speakQuestion();else stopSpeech();break;case'count-next':cancelAdvance();if(r?.count!==null&&r?.stage==='count'){r.stage='role';notice=null;saveRender(true);}break;case'role-next':cancelAdvance();if(r?.role!==null&&r?.stage==='role'){r.stage='visual';r.visualCorrected=false;notice=null;saveRender(true);}break;case'visual-choice':if(r?.stage==='visual'&&!r.visualCorrected){const d=decode();if(Number(v)!==Number(d.truthA)){r.checkpointErrors++;notice={good:false,text:'Ainda não, use a regra: verdade é ímpar, mentira é par'};buzz(true);saveRender();}else{r.visualCorrected=true;notice=null;visualAnimation=!d.truthA;buzz();saveRender(true);visualAnimation=false;queueAdvance('visual-next',d.truthA?620:950);}}break;case'visual-next':cancelAdvance();if(r?.stage==='visual'&&r.visualCorrected){r.stage='deduce';notice=null;saveRender(true);}break;case'compare-visual':if(r?.stage==='result'){resultBaseView=!resultBaseView;render();}break;case'submit':submit();break;case'learn-start':state.exercise='standard';state.settings.level='guided';tab='train';if(run()&&run().stage!=='result'){run().usedHint=true;state.open=true;saveRender(true);speakQuestion();}else start();break;case'check-update':checkUpdates(false);break;case'apply-update':updateApp();break;case'export':exportBackup();break;case'import':$('#import-file')?.click();break;case'reset':if(confirm('Tem certeza de que deseja zerar o histórico dos dois modos? Suas preferências serão mantidas')){state.progress=P.emptyProgress();state.runs={duo:null,solo:null};state.auditoryRuns={duo:null,solo:null};state.open=false;saveRender();toast('Progresso zerado');}break;}}
function exportBackup(){const data={...state,exportedAt:new Date().toISOString()};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='polygraph-trainer-backup.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function validBackup(data){return data&&data.schema===1&&P.MODES.every(m=>{const a=data.progress?.[m];if(!a||!Number.isInteger(a.round)||a.round<0||!Array.isArray(a.history)||!a.records||!a.families||!Number.isInteger(a.streak)||!Number.isInteger(a.best))return false;if(a.history.length>500||!a.history.every(h=>h&&!!P.getCase(m,h.id)&&Number.isFinite(h.ms)&&h.ms>=0&&Number.isInteger(h.checkpointErrors)&&h.checkpointErrors>=0&&typeof h.correct==='boolean'&&typeof h.clean==='boolean'&&typeof h.usedHint==='boolean'))return false; if(!Object.values(a.families).every(f=>f&&Number.isFinite(f.pressure)&&f.pressure>=0&&f.pressure<=5&&Number.isFinite(f.n)&&f.n>=0&&Number.isFinite(f.errors)&&f.errors>=0))return false;return Object.entries(a.records).every(([id,s])=>!!P.getCase(m,id)&&['n','correct','clean','errors','streak','level','dueRound','dueAt','lastRound','lastAt','avgMs'].every(k=>Number.isFinite(s[k])&&s[k]>=0)&&s.clean<=s.correct&&s.correct<=s.n&&s.level<=6);});}
async function importBackup(file){if(!file)return;try{if(file.size>4000000)throw Error('Arquivo muito grande');const data=JSON.parse(await file.text());if(!validBackup(data))throw Error('Backup incompatível');if(!confirm('Substituir o progresso atual pelos dados deste backup?'))return;state.progress=data.progress;state.runs={duo:null,solo:null};state.auditoryRuns={duo:null,solo:null};state.open=false;saveRender();toast('Progresso importado');}catch(e){toast('Não foi possível importar esse backup');}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.nav){goto(b.dataset.nav);return;}if(b.dataset.mode){if(P.MODES.includes(b.dataset.mode)){stopSpeech();state.mode=b.dataset.mode;state.open=false;notice=null;saveRender(true);}return;}if(b.dataset.exercise){if(['standard','auditory'].includes(b.dataset.exercise)){stopSpeech();cancelAdvance();state.exercise=b.dataset.exercise;state.open=false;notice=null;saveRender(true);}return;}if(b.dataset.auditoryAnswer){chooseAuditory(b.dataset.auditoryAnswer,Number(b.dataset.value));return;}if(b.dataset.level){setLevel(b.dataset.level);return;}if(b.dataset.toggle){toggleSetting(b.dataset.toggle);return;}if(b.dataset.learn){learnTab=b.dataset.learn;render();return;}if(b.dataset.answer){chooseDeduction(b.dataset.answer,Number(b.dataset.value));return;}if(b.dataset.action)handleAction(b.dataset.action,b.dataset.value);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&focusDialog){e.preventDefault();closeFocusDialog();}});
document.addEventListener('change',e=>{if(e.target.dataset?.voice!==undefined){const v=e.target.value;if(v==='auto'||brazilianVoices().some(voice=>voiceId(voice)===v)){stopSpeech();state.settings.voice=v;saveRender();}return;}if(e.target.dataset?.auditoryInterval!==undefined){const v=Number(e.target.value);if([1,2,3].includes(v)){state.settings.auditoryInterval=v;saveRender();}return;}if(e.target.dataset?.audio!==undefined){setAudio(e.target.value);return;}if(e.target.id==='theme'){state.settings.theme=e.target.value;saveRender();}if(e.target.id==='import-file'){const file=e.target.files?.[0];e.target.value='';importBackup(file);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){const was=isAuditory()&&auditoryPlaying;stopSpeech();if(was&&isFocused())render();}});
// Cache busting com consulta única na execução inicial, mais comando manual.
function versionUI(){if(tab==='settings')render();}
async function checkUpdates(autoApply=false){if(checking)return;checking=true;versionStatus='Verificando…';versionUI();try{const response=await fetch('./version.json?check='+Date.now(),{cache:'no-store',credentials:'same-origin'});if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(P.compareVersions(data?.version,VERSION)===null)throw Error('Versão inválida');remoteVersion=data.version;const available=P.compareVersions(remoteVersion,VERSION)>0;versionStatus=available?'Nova versão disponível':'Atualizado';if(autoApply&&available&&new URL(location.href).searchParams.get('v')!==remoteVersion)updateApp();}catch(_){remoteVersion=null;versionStatus='Não foi possível verificar';}finally{checking=false;versionUI();}}
function updateApp(){if(updateReloading||!remoteVersion||P.compareVersions(remoteVersion,VERSION)!==1)return;updateReloading=true;persist();const u=new URL('./',location.href);u.searchParams.set('v',remoteVersion);u.searchParams.set('t',String(Date.now()));location.replace(u.href);}
if(speechAvailable()){
  brazilianVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged',()=>{if(tab==='settings')render();});
}
render();checkUpdates(true);
// A PWA não faz verificação de versão ao retornar do segundo plano.
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js?v='+VERSION,{scope:'./',updateViaCache:'none'}).catch(()=>{});
