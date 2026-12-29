'use strict';

// Only accumulated time is backed up. The running clock belongs to this device.
const clockKey='repflow.running.v1';
function readClock(){
  try {
    const cached=JSON.parse(localStorage.getItem(clockKey));
    if(cached && typeof cached.id==='string' && Number.isSafeInteger(cached.start) && cached.start>0) return cached;
  } catch {}
  return null;
}
let clockRun=readClock();
// A reset in Chrome must also stop the installed app's copy of the clock.
window.addEventListener('storage',event=>{
  if(event.key!==clockKey||event.storageArea!==localStorage)return;
  clockRun=readClock();
  $('#helper [data-action="toggle-clock"]')?.closest('dialog').close();
  updateClocks();wakeScreen();
});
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
  const id=clockId();
  let previous=null;
  const sheet=helper('Workout duration',`
    <p>Week ${week()} · ${nameOfDay(day())}</p>
    <div class="clock-face"><span data-elapsed data-compact="large">${clockFormat(elapsedMs())}</span></div>
    <div id="clock-controls"></div>
    <div role="status" id="clock-status"></div>
    <p class="hint">Includes rest and time with your screen locked. The timer stops when you finish your last lift or switch workouts.</p>
    <label class="tool-label">Correct total minutes<input id="time-edit" type="number" min="0" max="1440" step="1" inputmode="numeric" placeholder="Minutes" required></label>
    ${btn('fix-clock','Save time and stop','secondary wide')}`);
  const controls=sheet.querySelector('#clock-controls'),status=sheet.querySelector('#clock-status'),input=sheet.querySelector('#time-edit');
  function draw(){
    const running=isRunning(),elapsed=elapsedMs();
    controls.innerHTML=btn('toggle-clock',icon(running?'pause':'play')+(running?'Pause':elapsed?'Resume':'Start timer'),'primary wide')+
      (previous?btn('undo-clock',icon('rotate-ccw')+'Undo reset · '+clockFormat(previous.ms),'secondary wide'):
        running||elapsed?btn('reset-clock',icon('rotate-ccw')+'Reset workout time','secondary wide'):'');
    updateClocks();
  }
  draw();
  sheet.addEventListener('click',event=>{
    const action=event.target.closest('button')?.dataset.action;
    if(!['toggle-clock','reset-clock','undo-clock','fix-clock'].includes(action))return;
    if(!storageOK||id!==clockId()||$('#rf-conflict')||!currentStorage([key])||
       JSON.stringify(clockRun)!==JSON.stringify(readClock())||(clockRun&&!isRunning())){
      status.textContent='Workout changed or storage unavailable. Reopen the workout before changing its time.';
      return;
    }
    if(action==='toggle-clock'){
      if(isRunning())stopClock();else startClock();
    }else if(action==='undo-clock'){
      state.times[id]=previous.ms;
      if(previous.running)startClock();
      previous=null;
    }else{
      const reset=action==='reset-clock';
      if(!reset&&!input.reportValidity())return;
      if(reset)previous={ms:elapsedMs(),running:isRunning()};
      stopClock();
      // An explicit zero keeps afterLift from automatically restarting the clock.
      (state.times??={})[id]=reset?0:Number(input.value)*60000;
      input.value='';
    }
    persistTraining();draw();
    if(!storageOK){status.textContent='Could not save the timer change. Check device storage.';return;}
    if(action==='toggle-clock'||action==='fix-clock'){sheet.close();return;}
    status.textContent=previous?'Timer stopped and reset. Your sets are unchanged.':'Workout time restored.';
    controls.querySelector('button').focus({preventScroll:true});
  });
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
function swapUndo(){
  const memory=structuredClone(prefs.swapMemory),later=structuredClone(prefs.later);
  return ()=>{
    if(memory===undefined)delete prefs.swapMemory;else prefs.swapMemory=memory;
    if(later===undefined)delete prefs.later;else prefs.later=later;
    storePrefs();
  };
}
function showSwap(e) {
  if(!e.choices || draftSets(state,e,week()).length || records(state,e.id,week()).current) return;
  const live=!!$('#live-kg'),where=clockId(),paused=e.choices.some((_,j)=>variationPaused(e,j));
  const sheet=helper('Swap exercise',`
    <p>${esc(e.name)} · Week ${week()}</p>
    ${swapOptions(e)}
    <label class="checkbox"><input type="checkbox" id="permanent"> Keep this change in future weeks</label>
    <p class="hint">Each exercise has its own targets. Set your starting weight the first time you use it. Unlogged input for this lift will be cleared.</p>
    ${paused?(live?'<p>Manage pauses in More → Paused exercises.</p>':btn('review-swaps','Review paused exercises','secondary wide')):''}
    <p role="alert"></p>`);
  if(paused&&!live)sheet.querySelector('[data-action=review-swaps]').onclick=()=>{sheet.close();managePauses()};
  e.choices.forEach((name,j)=>{
    sheet.querySelector('[data-action="pick-swap:'+j+'"]').onclick=event=>{
      event.stopPropagation();
      if(!sheet.open||$('#privacy-screen'))return;
      const error=sheet.querySelector('[role=alert]');
      if(where!==clockId()||!session().some(x=>x.id===e.id)||records(state,e.id,week()).current||draftSets(state,e,week()).length||
        $('#rf-conflict')||!currentStorage([key,coachKey]))return error.textContent='Workout changed. Close this tool and check your lifts.';
      if(variationPaused(e,j))return error.textContent='This variation is paused.';
      const before=structuredClone(state),restore=swapUndo(),slotKey=e.slot+'@'+week();
      if(sheet.querySelector('#permanent').checked){
        state.choices[slotKey]=j;
        if(state.swaps)delete state.swaps[slotKey];
      } else if(j===e.usual){
        if(state.swaps)delete state.swaps[slotKey];
      } else (state.swaps??={})[slotKey]=j;
      if(state.swaps&&!Object.keys(state.swaps).length)delete state.swaps;
      const target=session().findIndex(x=>x.id===e.slot+'-'+j);
      if(target<0){state=before;return error.textContent='This variation is unavailable for this workout.';}
      if(prefs.rememberSwaps){(prefs.swapMemory??={})[(prefs.gym||'default')+'-'+e.slot]=j;storePrefs();}
      sheet.close();
      if(live){persistTraining();render();train(target);}
      else save('Switched to '+name,before,restore);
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
// Work with one bar or handle in kg. The workout field can instead be a pair in lb.
function loadToolContext(e){
  if(!e)return {intro:'',read:()=>'',field:()=>null};
  const {current,previous}=records(state,e.id,week()),assisted=assistanceEntry(e);
  const pair=!assisted&&(!!current?.perHand||[1,2].includes(prefs.pairEntry?.[e.id]));
  const combined=pair&&pairFactor(e)===2;
  const active=dialog.open&&dialog.querySelector('#live-kg,#same input');
  const varying=active&&$('#vary')?.checked;
  const special=i=>['sides','skip'].includes(dialog.querySelector('[name="method'+i+'"]')?.value);
  const sets=Array.from({length:e.sets},(_,i)=>i).filter(i=>!special(i));
  const choose=varying&&!assisted&&sets.length>0;
  const blocked=assisted||active&&!choose&&(active.disabled||sets.length!==e.sets);
  const saved=draftSets(state,e,week()),target=targetFor(e,previous);
  function field(){
    if(!active||blocked)return null;
    const input=choose?dialog.querySelector('[name="kg'+$('#load-source')?.value+'"]'):active;
    return input?.isConnected&&!input.disabled&&!input.closest('[hidden]')?input:null;
  }
  function read(){
    if(blocked)return '';
    const input=field();
    if(input?.value)return input.validity.valid?readLoad(e,input.value):'';
    const i=choose?+$('#load-source').value:active?.id==='live-kg'?saved.length:0;
    const goal=target?.parts?.[i]??target;
    return current?.weights[i]??(goal?.manual||goal?.side?'':goal?.kg??'');
  }
  const intro=(choose?'<label class="tool-label">Working set<select id="load-source">'+sets.map(i=>'<option value="'+i+'">Set '+(i+1)+'</option>').join('')+'</select></label>':'')+
    (blocked?'<p class="hint">'+(assisted?'This lift records assistance.':'This entry includes skipped or separate-side sets.')+' Use the calculator separately. No weight will be applied.</p>':'')+
    (pair&&!blocked?'<p class="hint">Enter one dumbbell per hand. '+(combined?'Your workout uses the combined pair in '+unit()+'.':'Your workout uses '+unit()+' per hand.')+'</p>':'');
  return {intro,read,field,pair,combined,blocked};
}
const poundPlateSizes=[55,45,35,25,10,5,2.5,1.25,.5,.25];
function showPlates(e) {
  const context=loadToolContext(e),{pair,combined}=context;
  const where=clockId(),gym=prefs.gym,workoutUnit=unit();
  const saved=e&&!context.blocked?draftSets(state,e,week()):[];
  const previous=saved.findLast((x,i)=>!['skip','sides'].includes(state.pendingMethods?.[detailId(e)]?.[i]?.kind));
  const sheet=helper('Plate calculator',`
    ${context.intro}
    <label class="tool-label">Plate set<select id="plate-unit" name="plateUnit"><option value="kg">Kilograms (kg)</option><option value="lb">Pounds (lb)</option></select></label>
    <div class="plate-inputs">
      <label>${pair?'Per hand':'Total weight'} (<span data-plate-unit></span>)${number('total','',0,2000,.01,'placeholder="Target"')}</label>
      <label>${pair?'Handle':'Bar'} (<span data-plate-unit></span>)${number('bar','',0,200,.01,'placeholder="Empty"')}</label>
    </div>
    ${pair?'<label class="checkbox"><input type="checkbox" id="both-handles" checked '+(combined?'disabled':'')+'> Load two matching handles</label>':''}
    <label class="tool-label">Currently loaded${pair?' per hand':''} (<span data-plate-unit></span>)<input id="from-load" type="number" min="0" max="2000" step=".01" inputmode="decimal" placeholder="Optional"></label>
    <p id="plate-notice" class="hint" role="alert" hidden></p>
    <div id="plate-output" aria-live="polite"></div>
    <h3>Available plates (<span data-plate-unit></span>)</h3>
    <div class="plate-options"></div>
    <div id="plate-stock"></div><p class="hint">${pair?'Include the empty handle. Two handles share your available plate pairs.':'Total includes the bar.'} Each plate set keeps its own bar, handle and inventory. Switching sets converts the target and current load.</p>`);
  const total=sheet.querySelector('[name=total]'),barInput=sheet.querySelector('[name=bar]'),from=sheet.querySelector('#from-load');
  const picker=sheet.querySelector('#load-source'),units=sheet.querySelector('#plate-unit');
  const output=sheet.querySelector('#plate-output'),notice=sheet.querySelector('#plate-notice');
  const options=sheet.querySelector('.plate-options'),inventory=sheet.querySelector('#plate-stock');
  let u=prefs.plateUnit==='lb'?'lb':'kg',gearKey,countsKey,gear,observedGear;
  function warn(text){
    notice.hidden=!text;notice.textContent=text;
  }
  // Recover a quarter-pound label only if it maps back to exactly the saved
  // kg value. Preserve a typed pound value through repeated unit switches.
  function fromKg(kg,raw){
    if(kg==='')return {kg:'',lb:''};
    const lb=loadInUnit(kg,'lb'),quarter=round(Math.round(lb*4)/4);
    const exact=validLoadLabel(raw,kg)?raw:e&&equipmentLabel(e,kg,'lb');
    return {kg,lb:exact??(validLoadLabel(quarter,kg)?quarter:lb)};
  }
  function target(){
    const raw=context.field()?.value;
    return fromKg(context.read(),prefs.pounds&&raw?+raw/(combined?2:1):null);
  }
  function entered(field){
    if(!field.value)return {kg:'',lb:''};
    const v=+field.value;
    return u==='lb'?{lb:v,kg:loadInKg(v,u)}:fromKg(v);
  }
  let working=target(),current=fromKg(previous?.[0]??'');
  function selectSet(){
    const lb=u==='lb',catalog=lb?poundPlateSizes:plateSizes;
    gearKey=lb?plateKey+'.lb':plateKey;countsKey=lb?'plateCountsLb':'plateCounts';
    const stored=localList(gearKey,{});
    observedGear=rawValue(gearKey);
    gear={bar:Number.isFinite(stored.bar)?stored.bar:lb?45:20,handle:Number.isFinite(stored.handle)?stored.handle:'',
      sizes:Array.isArray(stored.sizes)?stored.sizes:lb?[45,35,25,10,5,2.5]:[20,15,10,5,2.5,1.25]};
    units.value=u;sheet.querySelectorAll('[data-plate-unit]').forEach(s=>s.textContent=u);
    total.max=from.max=loadInUnit(2000,u);barInput.max=loadInUnit(200,u);
    total.value=working[u];from.value=current[u];barInput.value=pair?gear.handle:gear.bar;
    options.innerHTML=catalog.map(n=>`<label><input type="checkbox" value="${n}" ${gear.sizes.includes(n)?'checked':''}><span>${n}</span></label>`).join('');
    inventory.innerHTML=inventoryInputs(catalog,u,prefs[countsKey]);
    draw();
  }
  function saveSetting(k,value){
    const before=prefs[k];prefs[k]=value;
    if(storePrefs())return true;
    if(before===undefined)delete prefs[k];else prefs[k]=before;
    warn('Settings could not be saved. Check storage or reload the latest changes.');
    return false;
  }
  const valid=el=>!el.validity.badInput&&(!el.value||el.validity.valid&&!(u==='lb'&&+el.value>0&&+el.value<.02));
  const workoutValue=amount=>u==='lb'&&prefs.pounds?round(amount*(combined?2:1)):entryLoad(e,loadInKg(amount,u));
  function draw(changed){
    output.replaceChildren();
    const sizes=[...options.querySelectorAll('input:checked')].map(el=>+el.value);
    const both=sheet.querySelector('#both-handles')?.checked;
    const counts=plateCountsFrom(sheet);
    if(!counts){output.textContent='Enter 0–99 pairs.';return;}
    if(changed&&inventory.contains(changed)){
      if(!saveSetting(countsKey,counts))return;
      warn('');
    }
    const hasBar=valid(barInput)&&barInput.value!=='';
    if((changed===barInput&&hasBar)||(changed&&options.contains(changed))){
      if(observedGear!==rawValue(gearKey)){
        warn('Equipment changed in another window. Reopen the calculator.');return;
      }
      const updated={...gear,sizes};
      if(hasBar)updated[pair?'handle':'bar']=+barInput.value;
      try{
        const data=JSON.stringify(updated);
        localStorage.setItem(gearKey,data);observedGear=data;gear=updated;warn('');
      }catch{warn('Equipment could not be saved. These changes are for this preview only.');}
    }
    if(!hasBar){output.textContent=pair?'Enter the empty weight of one handle.':'Enter the bar weight.';return;}
    if(!sizes.length){output.textContent='Select at least one plate size.';return;}
    if(!valid(total)||!total.value){output.textContent='Enter the total to see plates per side.';return;}
    if(!valid(from)){output.textContent='Check the currently loaded weight.';return;}
    const stock=both?Object.fromEntries(Object.entries(counts).map(([n,v])=>[n,Math.floor(v/2)])):counts;
    const loads=boundedPlates(+total.value,+barInput.value,sizes,stock,u)?.filter(x=>x.kg<=+total.max);
    if(!loads?.length){output.textContent=pair?'Target is lighter than the empty handle.':'Target is lighter than the bar. Check your bar weight.';return;}
    const input=context.field();
    output.innerHTML=(!loads.some(l=>l.kg===+total.value)?'<p>Exact load unavailable. Nearest totals</p>':'')+loads.map(({kg:amount,plates})=>{
      const groups=[...new Set(plates)].map(n=>[n,plates.filter(x=>x===n).length]);
      const entry=input?workoutValue(amount):null;
      return `<div class="plate-load">
        <div class="row"><strong>${amount} ${u} ${pair?'per hand':'total'}</strong>${input?btn('apply-'+u+':'+amount,'Use weight','textbutton'):''}</div>
        ${both?'<p class="hint">'+(input&&combined&&unit()===u?'Enters ':'')+round(amount*2)+' '+u+' combined · '+plates.length*4+' plates for both handles</p>':''}
        ${input&&unit()!==u?'<p class="hint">Enters '+entry+' '+unit()+(combined?' combined':pair?' per hand':'')+'</p>':''}
        <div>${plates.length?(pair?'Each end per handle':'Each side')+' · '+groups.map(([n,count])=>count+' × '+n+' '+u).join(' + '):pair?'Handle only':'Bar only'}</div>
        ${plateChange(from.value,+barInput.value,sizes,plates,stock,u)}
        ${plates.length?`<div class="sleeve" aria-hidden="true">${plates.slice(0,12).map(n=>loadInKg(n,u)).map(n=>`<i style="height:${20+Math.min(n,20)*1.7}px;background:${n>=24.9?'#e35d54':n>=20?'#5f89df':n>=15?'#fbbb36':n>=10?'#439e7a':'#ddd'}"></i>`).join('')}</div>`:''}
      </div>`;
    }).join('');
    output.querySelectorAll('button').forEach(b=>b.onclick=()=>{
      if(!b.isConnected||!input||input!==context.field())return;
      if(where!==clockId()||gym!==prefs.gym||workoutUnit!==unit()||observedGear!==rawValue(gearKey)||
        $('#rf-conflict')||!currentStorage([key,coachKey]))return warn('Workout or equipment changed. Reopen the calculator.');
      const value=+b.dataset.action.split(':')[1];
      input.value=workoutValue(value);
      input.dispatchEvent(new Event('input',{bubbles:true}));sheet.close();
    });
  }
  units.onchange=()=>{
    if(!valid(total)||!valid(from)||!valid(barInput)||!plateCountsFrom(sheet)){
      units.value=u;warn('Check your entries before switching plate sets.');return;
    }
    u=units.value;warn('');saveSetting('plateUnit',u);selectSet();
  };
  sheet.oninput=event=>{
    const el=event.target;
    if(el===units)return;
    if(el===picker){working=target();total.value=working[u];}
    if(el===total&&valid(total))working=entered(total);
    if(el===from&&valid(from))current=entered(from);
    draw(el);
  };
  selectSet();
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
