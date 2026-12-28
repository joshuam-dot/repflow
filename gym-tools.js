'use strict';

// Only accumulated time is backed up. The running clock belongs to this device.
const clockKey='repflow.running.v1';
let clockRun=null;
try {
  const cached=JSON.parse(localStorage.getItem(clockKey));
  if(cached && typeof cached.id==='string' && Number.isSafeInteger(cached.start) && cached.start>0) clockRun=cached;
} catch {}
const clockId=()=>split()+'-'+day()+'@'+week();
const isRunning=()=>clockRun?.id===clockId();
function writeClock() {
  try {
    if(clockRun) localStorage.setItem(clockKey,JSON.stringify(clockRun));
    else localStorage.removeItem(clockKey);
  } catch {}
}
function elapsedMs() {
  return (state.times?.[clockId()]||0)+(isRunning()?Math.max(0,Date.now()-clockRun.start):0);
}
function clockFormat(ms) {
  const sec=Math.floor(ms/1000);
  const pad=n=>String(n).padStart(2,'0');
  return (sec>=3600?Math.floor(sec/3600)+':':'')+pad(Math.floor(sec/60)%60)+':'+pad(sec%60);
}
function startClock() {
  if(isRunning()) return;
  clockRun={id:clockId(),start:Date.now()};
  writeClock();updateClocks();wakeScreen();
}
function checkpointClock() {
  if(!isRunning()) return;
  state.times??={};
  state.times[clockId()]=elapsedMs();
  clockRun.start=Date.now();
  writeClock();
}
function stopClock() {
  checkpointClock();
  clockRun=null;writeClock();updateClocks();wakeScreen();
}
function clockButton(compact=false) {
  return btn('session-clock',icon('clock-3',16)+'<span data-elapsed data-compact="'+compact+'">'+clockText(compact)+'</span>','toolbtn session-time','Workout duration');
}
function clockText(compact) {
  const elapsed=elapsedMs();
  if(!isRunning()&&!elapsed) return compact?'Time':'Track time';
  return (compact?'':isRunning()?'Workout · ':'Time · ')+clockFormat(elapsed);
}
function updateClocks() {
  document.querySelectorAll('[data-elapsed]').forEach(el=>{
    const text=el.dataset.compact==='large'?clockFormat(elapsedMs()):clockText(el.dataset.compact==='true');
    if(el.textContent!==text) el.textContent=text;
    el.parentElement.classList.toggle('counting',isRunning());
  });
}
function afterLift(e,editing) {
  if(editing) return;
  if(nextExercise()===-1) stopClock();
  else if(!isRunning() && state.times?.[clockId()]==null) startClock();
}
function helper(title,body) {
  const sheet=document.createElement('dialog');
  sheet.id='helper';
  sheet.setAttribute('aria-labelledby','helperTitle');
  document.body.append(sheet);
  sheet.innerHTML=`<div class="row modalhead"><h2 id="helperTitle">${esc(title)}</h2>${btn('helper-close',icon('x',21),'icon','Close tool')}</div>${body}`;
  if(!sheet.open) sheet.showModal();
  sheet.scrollTop=0;
  sheet.onclose=()=>sheet.remove();
  return sheet;
}
function showSessionClock() {
  const running=isRunning();
  const sheet=helper('Workout duration',`
    <p>Week ${week()} · ${nameOfDay(day())}</p>
    <div class="clock-face"><span data-elapsed data-compact="large">${clockFormat(elapsedMs())}</span></div>
    ${btn('toggle-clock',icon(running?'pause':'play')+(running?'Pause':elapsedMs()?'Resume':'Start timer'),'primary wide')}
    <p class="hint">Includes rest and time with your screen locked. The timer stops when you finish your last lift or switch workouts.</p>
    <label class="tool-label">Correct total minutes<input id="time-edit" type="number" min="0" max="1440" step="1" inputmode="numeric" placeholder="Minutes" required></label>
    ${btn('fix-clock','Save time and stop','secondary wide')}`);
  sheet.querySelector('[data-action="toggle-clock"]').onclick=()=>{
    if(running) stopClock(); else startClock();
    persistTraining();updateClocks();sheet.close();
  };
  sheet.querySelector('[data-action="fix-clock"]').onclick=()=>{
    const input=$('#time-edit');
    if(!input.reportValidity()) return;
    stopClock();state.times??={};state.times[clockId()]=Number(input.value)*60000;
    persistTraining();updateClocks();sheet.close();
  };
}
function exerciseTools(e,live=false) {
  const index=session().findIndex(x=>x.id===e.id);
  const free=e.choices?.length>1 && !records(state,e.id,week()).current && !draftSets(state,e,week()).length;
  return `<div class="exercise-tools">
    ${live?clockButton(true):''}
    ${btn('warmup:'+index,'Warm-up','toolbtn','Calculate warm-up')}
    ${btn('demo:'+index,icon('play',15)+'Demo','toolbtn','Exercise demonstration')}
    ${btn('plates:'+index,icon('weight',15)+'Plates','toolbtn','Plate calculator')}
    ${free?btn('swap:'+index,icon('repeat-2',15)+'Swap','toolbtn','Swap exercise'):''}
  </div>`;
}
function showSwap(e,index) {
  if(!e.choices || draftSets(state,e,week()).length || records(state,e.id,week()).current) return;
  const live=!!$('#live-kg');
  const sheet=helper('Swap exercise',`
    <p>${esc(e.name)} · Week ${week()}</p>
    ${swapOptions(e)}
    <label class="checkbox"><input type="checkbox" id="permanent"> Keep this change in future weeks</label>
    <p class="hint">Each exercise has its own targets. Set your starting weight the first time you use it. Unlogged input for this lift will be cleared.</p>`);
  e.choices.forEach((name,j)=>{
    sheet.querySelector('[data-action="pick-swap:'+j+'"]').onclick=()=>{
      if(prefs.rememberSwaps){(prefs.swapMemory??={})[(prefs.gym||'default')+'-'+e.slot]=j;storePrefs();}
      const key=e.slot+'@'+week();
      state.swaps??={};
      if($('#permanent').checked){
        state.choices[key]=j;delete state.swaps[key];
      } else if(j===e.usual) delete state.swaps[key];
      else state.swaps[key]=j;
      if(!Object.keys(state.swaps).length) delete state.swaps;
      sheet.close();
      if(live){persistTraining();render();train(index);}
      else save('Switched to '+name);
    };
  });
}
function showDemo(e) {
  const slug=demoSlug(e.name);
  const directory='https://www.strengthlog.com/';
  const guide=directory+(slug||'exercise-directory')+'/';
  const video=slug && tutorials[slug];
  const sheet=helper(e.name,`
    <p class="tip"><b>Offline guide</b><br>${esc(offlineCue(e))}</p><div id="motion" class="motion">${video?'Loading demonstration…':slug?'Use the exercise guide below for a demonstration.':'No matching demo for this custom lift.'}</div>
    ${video?`<a class="watch primary wide" href="https://www.youtube.com/watch?v=${video}" target="_blank" rel="noopener noreferrer">${icon('play',17)} Watch video on YouTube</a>`:''}
    ${musclePanel(e.muscle)}<a class="watch secondary wide" href="${guide}" target="_blank" rel="noopener noreferrer">${icon('book-open',16)} StrengthLog ${slug?'exercise guide':'exercise directory'}</a>
    <p class="hint">Demos need internet. If the player is unavailable, use the direct link. Your workout stays open while you watch.</p>`);
  if(!video) return;
  const box=sheet.querySelector('#motion');
  if(!navigator.onLine) {box.textContent='Reconnect to view the demonstration.';return;}
  if(location.protocol==='file:'){box.textContent='Open the video below to watch this demo.';return;}
  const media=document.createElement('iframe');
  media.title=e.name+' demonstration';
  media.referrerPolicy='strict-origin-when-cross-origin';
  media.allow='fullscreen; picture-in-picture; encrypted-media';
  media.allowFullscreen=true;
  media.src='https://www.youtube-nocookie.com/embed/'+video+'?playsinline=1';
  box.replaceChildren(media);
  sheet.addEventListener('close',()=>media.remove(),{once:true});
}

const plateSizes=[25,20,15,10,5,2.5,1.25,1,0.5,0.25];
const plateKey='repflow.plates.v1';
function showPlates(e) {
  let bar=20,available=[20,15,10,5,2.5,1.25];
  try {
    const gear=JSON.parse(localStorage.getItem(plateKey));
    if(gear && Number.isFinite(gear.bar) && Array.isArray(gear.sizes)){
      bar=gear.bar; available=gear.sizes;
    }
  } catch {}
  const lifts=e && records(state,e.id,week());
  const input=dialog.open && ($('#live-kg')||$('#same:not([hidden]) input'));
  const weight=input?.value?inputLoad(+input.value): lifts?.current?.weights[0] || (e && targetFor(e,lifts.previous)?.kg) || '';
  const sheet=helper('Plate calculator',`
    <div class="plate-inputs">
      <label>Total weight (kg)${number('total',weight,0,2000,.01,'placeholder="Target"')}</label>
      <label>Bar (kg)${number('bar',bar,0,200,.01)}</label>
    </div>
    <label>Currently loaded (kg)<input id="from-load" type="number" min="0" max="2000" step=".01" inputmode="decimal" value="${e?draftSets(state,e,week()).at(-1)?.[0]??'':''}" placeholder="Optional"></label>
    <div id="plate-output" aria-live="polite"></div>
    <h3>Available plates (kg)</h3>
    <div class="plate-options">${plateSizes.map(kg=>`<label><input type="checkbox" value="${kg}" ${available.includes(kg)?'checked':''}><span>${kg}</span></label>`).join('')}</div>
    ${inventoryInputs()}<p class="hint">Total includes the bar. Bar and plates are remembered on this device.</p>`);
  const total=sheet.querySelector('[name=total]'),barInput=sheet.querySelector('[name=bar]');
  const output=$('#plate-output');
  function draw(){
    const sizes=[...sheet.querySelectorAll('input:checked')].map(el=>+el.value);
    if(!barInput.checkValidity()){output.textContent='Enter the bar weight.';return;}
    if(!sizes.length){output.textContent='Select at least one plate size.';return;}
    try { localStorage.setItem(plateKey,JSON.stringify({bar:+barInput.value,sizes})); } catch {}
    if(!total.checkValidity()){output.textContent='Enter the total to see plates per side.';return;}
    if(!savePlateCounts(sheet)){output.textContent='Enter 0–99 pairs.';return;}
    const loads=boundedPlates(+total.value,+barInput.value,sizes,prefs.plateCounts);
    if(!loads) {output.textContent='Target is lighter than the bar. Check your bar weight.';return;}
    output.innerHTML=(!loads.some(l=>l.kg===+total.value)?'<p>Exact load unavailable. Nearest totals</p>':'')+loads.map(({kg,plates})=>{
      const counts=[...new Set(plates)].map(n=>[n,plates.filter(x=>x===n).length]);
      return `<div class="plate-load">
        <div class="row"><strong>${kg} kg total</strong>${input?btn('apply-kg:'+kg,'Use weight','textbutton'):''}</div>
        <div>${plates.length?'Each side · '+counts.map(([n,count])=>count+' × '+n+' kg').join(' + '):'Bar only'}</div>
        ${plateChange($("#from-load").value,+barInput.value,sizes,plates)}
        ${plates.length?`<div class="sleeve" aria-hidden="true">${plates.slice(0,12).map(n=>`<i style="height:${20+Math.min(n,20)*1.7}px;background:${n>=25?'#e35d54':n>=20?'#5f89df':n>=15?'#fbbb36':n>=10?'#439e7a':'#ddd'}"></i>`).join('')}</div>`:''}
      </div>`;
    }).join('');
    output.querySelectorAll('button').forEach(b=>b.onclick=()=>{
      input.value=displayLoad(+b.dataset.action.split(':')[1]);
      input.dispatchEvent(new Event('input',{bubbles:true}));sheet.close();
    });
  }
  sheet.oninput=draw;
  sheet.addEventListener('close',()=>{sheet.oninput=null;},{once:true});
  draw();
}
function recordMessage(e,editing) {
  if(editing||records(state,e.id,week()).current?.loadMode) return '';
  const result=liftMilestones(state.history.filter(r=>sameMachine(e,r)),e.id,week());
  if(!result.record) return '';
  return 'New personal best · '+weightText(result.best.kg)+' × '+result.best.reps+' reps';
}
function milestoneLabel(e,detail=false) {
  const result=liftMilestones(state.history.filter(r=>sameMachine(e,r)),e.id,week());
  if(result.record&&!records(state,e.id,week()).current?.loadMode) return `<div class="award">${icon('trophy',16)}${detail?recordMessage(e):'Personal best'}</div>`;
  if(!result.plateau) return '';
  return `<div class="stalled">${icon('activity',16)}Possible plateau · 3 weeks</div>`+
    (detail?`<p class="hint">Your load, total reps and rep range have stayed the same for three consecutive workouts. Review your weight step and past sets. Your targets haven’t been changed by this flag.</p>`:'');
}
