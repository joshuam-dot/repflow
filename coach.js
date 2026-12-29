'use strict';

// Device preferences never enter the workout backup.
const coachKey='repflow.coach.v1';
const prefs={awake:false,sound:false,buzz:true,adaptive:false,profiles:[],gym:'',notes:{},dates:{},limits:{}};
try { Object.assign(prefs,JSON.parse(localStorage.getItem(coachKey))); } catch {}
function storePrefs() {
  try { return writeProfile(coachKey,prefs); }
  catch { toast('Device settings could not be saved');return false; }
}
const ratings=['Easy','Perfect','Difficult','Failed'];
function ratingRow(e,index,live=false) {
  const r=records(state,e.id,week()).current;
  if(!r) return '';
  return `<div class="rating ${live?'live-rate':''}" role="group" aria-label="Rate ${esc(e.name)}">${ratings.map((v,j)=>
    btn('rate:'+index+':'+j, v, r.rating===v?'chosen':'', v+' · '+e.name)).join('')}</div>`;
}
function rateLift(e,i,j) {
  const r=records(state,e.id,week()).current;
  if(!r || !ratings[j]) return;
  if(r.rating===ratings[j]) delete r.rating;
  else r.rating=ratings[j];
  persistTraining();render();
  if(dialog.open) liftComplete(i);
  else {
    const next=followingWeek(e);
    toast(next.short+(next.why&&next.short.length+next.why.length<92?' · '+next.why:''));
  }
}
function gymProfile() { return prefs.profiles.find(g=>g.key===prefs.gym); }
function gearFor(e) { return gymProfile()?.gear[e.id]; }
// Store the labels of a pound stack as well as kg limits. Rounding one
// increment to kg and then multiplying it can skip a pin near the top.
function poundStack(gear){
  const lb=gear?.lb;
  if(!lb||!['min','step','max'].every(k=>Number.isFinite(lb[k])&&lb[k]>=0&&lb[k]<=loadInUnit(2000,'lb')&&
    round(lb[k])===lb[k]&&loadInKg(lb[k],'lb')===gear[k]))return null;
  return lb.step>=.02&&lb.max>=.02&&lb.min<=lb.max?lb:null;
}
const stackEnd=lb=>Math.floor((lb.max-lb.min+.000001)/lb.step);
const stackLoad=(lb,n)=>loadInKg(round(lb.min+n*lb.step),'lb');
function stackPosition(lb,kg){
  // A logged kg value is rounded to hundredths. Find the highest label
  // whose rounded kg value fits, including at a half-cent boundary.
  const limit=(kg+.005)*poundsPerKg;
  let n=Math.max(0,Math.min(stackEnd(lb),Math.floor((limit-lb.min)/lb.step)));
  if(n>0&&stackLoad(lb,n)>kg+.000001)n--;
  return n;
}
function equipmentStep(gear,kg,direction=1){
  const lb=poundStack(gear);
  if(!lb||!Number.isFinite(kg))return gear?.step;
  const n=stackPosition(lb,kg);
  if(stackLoad(lb,n)!==kg||n+direction<0||n+direction>stackEnd(lb))return gear.step;
  return round(Math.abs(stackLoad(lb,n+direction)-kg))||gear.step;
}
function equipmentLabel(e,kg){
  if(!prefs.pounds||!(kg>0))return null;
  const config=prefs.fine?.[e.id],label=config?.loadLabels?.[kg];
  if(config?.loads?.includes(kg)&&validLoadLabel(label,kg))return label;
  const override=prefs.overrides?.[detailId(e)];
  if(override?.kg===kg&&validLoadLabel(override.lb,kg))return override.lb;
  const lb=poundStack(gearFor(e));
  if(!lb)return null;
  const n=stackPosition(lb,kg);
  return stackLoad(lb,n)===kg?round(lb.min+n*lb.step):null;
}
function gearWeight(gear,kg) {
  if(!gear || kg===0) return kg;
  const lb=poundStack(gear);
  if(lb)return stackLoad(lb,stackPosition(lb,kg));
  const {min,max,step}=gear;
  return round(min+Math.max(0,Math.floor((Math.min(kg,max)-min+.000001)/step))*step);
}
// A forecast can be for a different training day than the open workout.
function returnWorkout(e,w){
  const [s,d]=String(e.id).split('-');
  return !!prefs.returnMode?.[s+'-'+d+'@'+w];
}
function basicTarget(ex,r,w=week()) {
  const original=r;
  if(r?.methods)r=workingResult(r)||workingResult(records(state,ex.id,r.week).previous);
  if(!r&&ex.from&&ex.startKg!=null){
    const kg=gearWeight(gearFor(ex),ex.startKg);
    const manual=kg>ex.startKg||kg===0&&ex.startKg>0;
    return {kg:manual?ex.startKg:kg,reps:ex.low,manual,why:manual?'Check available equipment':'Starting load • build reps'};
  }
  if(!r&&original)return {kg:0,reps:ex.low,manual:true,why:'No working load • choose a start weight'};
  if(!r)return null;
  const gear=gearFor(ex);
  const kg=Math.min(...r.weights),reps=Math.min(...r.reps);
  const down=reps<ex.low||prefs.adaptive&&r.rating==='Failed';
  const e={...ex,step:equipmentStep(gear,kg,down?-1:1)??ex.step};
  const learned=learnedStep(e,w);
  if(learned && !gear && (!state.steps[e.id]||prefs.learnLift?.[e.id]))e.step=learned;
  const t=recommendation(e,r);
  if(!t) return null;
  const valid=r.weights.every(w=>w===kg)&&reps>=e.low;
  if(prefs.adaptive && valid && !r.hold) {
    if(r.rating==='Difficult') Object.assign(t,{kg,reps:Math.min(e.high,reps),why:'Difficult • repeat this effort'});
    if(r.rating==='Failed') Object.assign(t,{kg:round(Math.max(0,kg-e.step)),reps:e.low,why:'Failed • ease back one step'});
    if(r.rating==='Easy' && reps<e.high) Object.assign(t,{reps:Math.min(e.high,reps+2),why:'Easy • build up to two reps'});
  }
  if(r.reps.length<e.sets && valid && (t.kg>kg||t.reps>reps))Object.assign(t,{kg,reps:Math.min(reps,e.high),why:'Incomplete working sets • repeat load'});
  if(t.kg>kg && learned && !gear && (!state.steps[e.id]||prefs.learnLift?.[e.id]))t.why='Learned step • +'+learned+' kg';
  if(returnWorkout(ex,w) && kg>0 && !draftSets(state,ex,w).length) {
    const load=round(Math.floor((kg*.9+.000001)/e.step)*e.step);
    if(load>0) Object.assign(t,{kg:Math.min(load,t.kg),reps:e.low,why:'Return mode • lighter starting load'});
    else Object.assign(t,{manual:true,why:'Return mode • check available load'});
  }
  applyCoaching(t,e,r,w,kg);
  if(t.kg>2000) Object.assign(t,{kg,reps:Math.min(reps,e.high),why:'Log limit • repeat this effort'});
  if(gear && (t.kg>0 || (kg>0 && gear.min>0))) {
    const load=t.kg===0?gear.min:gearWeight(gear,t.kg);
    if(load>t.kg+.001 || (load===0 && kg>0)) {
      // A minimum above the safe recommendation needs a manual decision.
      t.manual=true;
      t.why='No suitable equipment step • log actual load';
    } else if(load!==t.kg) {
      t.kg=load;
      if(load===kg && valid) t.reps=Math.min(reps,e.high);
      t.why='Adjusted to available equipment';
    }
  }
  return t;
}
function partnerIndex(e) {
  return session().findIndex(other=>other.id===state.pairs?.[e.id]);
}
function pairExercises(e,id) {
  const pairs=state.pairs??={};
  for(const key of [e.id,id]) { delete pairs[pairs[key]];delete pairs[key]; }
  if(id) {pairs[e.id]=id;pairs[id]=e.id;}
  if(!Object.keys(pairs).length) delete state.pairs;
}
// Goals use kilograms in workout backups. Each editor has its own entry
// unit, independent of both the workout display and the progression step.
function goalPerHand(id){
  const entry=prefs.pairEntry?.[id];
  if(entry!=null)return entry===1||entry===2;
  const today=dateKey();
  const latest=state.history.filter(r=>r.id===id&&!r.loadMode&&Number.isFinite(new Date(r.time).getTime())&&dayOf(r)<=today).sort((a,b)=>b.time-a.time)[0];
  return !!latest?.perHand;
}
function goalFields(name,optional=false){
  return `<div class="fields goal-fields"><label>Goal unit<select name="goalUnit"><option value="kg">kg</option><option value="lb">lb</option></select></label>
    <label>${optional?'Strength goal':'Target'} (<span id="goal-unit"></span>)<input data-goal-weight type="number" inputmode="decimal" name="${name}" step="0.01" ${optional?'placeholder="Optional"':'required'}></label></div>
    <p class="hint" id="goal-basis"></p><p class="hint" id="goal-conversion" role="status" hidden></p>`;
}
function goalFieldKg(id,value,u){
  if(value==='')return '';
  const original=state.goals?.[id];
  if(original!=null&&+value===loadInUnit(original,u))return original;
  return loadInKg(value,u);
}
function bindGoalFields(key){
  const input=$('[data-goal-weight]'),picker=$('#dialog [name=goalUnit]'),lift=$('#dialog [name=lift]');
  const note=$('#goal-conversion'),drafts=new Map();
  let id=key||lift?.value,u=unit(),values;
  function show(){
    picker.value=u;$('#goal-unit').textContent=u;
    input.min=loadInUnit(.01,u);input.max=loadInUnit(2000,u);
    const stored=state.goals?.[id];
    if(!drafts.has(id))drafts.set(id,stored==null?{}:{kg:loadInUnit(stored,'kg'),lb:loadInUnit(stored,'lb')});
    values=drafts.get(id);
    input.value=values[u]??'';
    const perHand=goalPerHand(id);
    $('#goal-basis').textContent=(perHand?'Enter the weight of one dumbbell, even with combined pair entry. ':'')+
      'Heaviest successful load across setups. Assistance is excluded.'+(stored!=null?' Saved goal · '+displayLoad(stored)+' '+unit()+(perHand?' per hand':'')+'.':'');
    update();
  }
  function update(){
    note.hidden=!input.value||!input.validity.valid;
    if(note.hidden){note.textContent='';return;}
    const kg=goalFieldKg(id,input.value,u);
    note.textContent='Equivalent · '+(u==='lb'?kg+' kg':loadInUnit(kg,'lb')+' lb')+(goalPerHand(id)?' per hand':'');
  }
  input.oninput=()=>{
    values[u]=input.value;
    const other=u==='kg'?'lb':'kg';
    values[other]=input.value&&input.validity.valid?loadInUnit(goalFieldKg(id,input.value,u),other):'';
    update();
  };
  picker.onchange=()=>{
    if((input.value||input.validity.badInput)&&!input.validity.valid){picker.value=u;input.reportValidity();return;}
    u=picker.value;show();
  };
  if(lift)lift.onchange=()=>{id=lift.value;show();};
  show();
}
const gearKeys=['min','step','max'];
function gearFields(e){
  const type=assistanceEntry(e)?'Enter the assistance shown on the stack.':
    [1,2].includes(prefs.pairEntry?.[e.id])?'Use one dumbbell for all three values, even with combined pair entry.':'Enter the total load for this exercise.';
  return `<div id="equipment-fields">
    <label>Equipment unit<select name="gearUnit"><option value="kg">kg</option><option value="lb">lb</option></select></label>
    <div class="fields equipment-range">${['Min','Step','Max'].map((title,i)=>'<label>'+title+' <span data-gear-unit></span>'+
      number('g'+gearKeys[i],'',0,2000,.01)+'</label>').join('')}</div>
    <p class="hint">${type} The step is the gap between available weights.</p>
    <p id="equipment-preview" class="tip" role="status"></p></div>`;
}
function bindGearFields(e){
  const gym=gymProfile();
  if(!gym)return ()=>null;
  const form=$('#dialog form'),fields=form.elements,picker=fields.gearUnit;
  const inputs=gearKeys.map(k=>fields['g'+k]),enabled=fields.gear;
  const original=gearFor(e)||{min:0,step:e.step,max:200};
  let u=poundStack(original)?'lb':unit(),gear=original;
  const values=(g,unit)=>gearKeys.map(k=>unit==='lb'&&poundStack(g)?g.lb[k]:loadInUnit(g[k],unit));
  const error=()=>!gear?'Check the range. Use a positive step and maximum, with minimum no higher than maximum.':'';
  function preview(){
    const note=$('#equipment-preview');
    if(!gear){note.textContent=error();return;}
    const lb=poundStack(gear),source=lb||gear;
    const end=stackEnd(source),n=Math.min(3,end+1);
    const labels=Array.from({length:n},(_,i)=>round(source.min+i*source.step));
    const top=round(source.min+end*source.step);
    if(end>=n)labels.push('…',top);
    const alt=u==='lb'?'kg':'lb';
    const [min,step,max]=values(gear,alt);
    note.textContent='Available · '+labels.join(' · ')+' '+(lb?'lb':'kg')+
      '. Min '+min+' · step '+step+' · max '+max+' '+alt+'.'+(lb?' Each label is converted separately to kg.':'');
  }
  function refresh(){
    $('#equipment-fields').hidden=!enabled.checked;
    picker.disabled=!enabled.checked;picker.value=u;
    form.querySelectorAll('[data-gear-unit]').forEach(el=>el.textContent=u);
    const raw=gear&&values(gear,u);
    inputs.forEach((input,i)=>{
      input.disabled=!enabled.checked;
      input.min=i?loadInUnit(.01,u):0;input.max=loadInUnit(2000,u);
      if(raw)input.value=raw[i];
    });
    preview();
  }
  function read(){
    const raw=inputs.map(input=>+input.value);
    if(inputs.some(input=>!input.value||!input.validity.valid)||raw[0]>raw[2]||u==='lb'&&raw[0]>0&&raw[0]<.02)gear=null;
    else if(values(original,u).every((v,i)=>v===raw[i]))gear=original;
    else{
      const [min,step,max]=raw.map(v=>loadInKg(v,u));
      gear={min,step,max};
      if(u==='lb')gear.lb={min:raw[0],step:raw[1],max:raw[2]};
    }
    preview();
  }
  for(const input of inputs)input.oninput=read;
  enabled.onchange=refresh;
  picker.onchange=()=>{
    if(!gear){picker.value=u;inputs.find(x=>!x.validity.valid)?.reportValidity();return;}
    u=picker.value;refresh();
  };
  refresh();
  return ()=>enabled.checked?gear:null;
}
function coachFields(e) {
  const g=gymProfile(),gear=gearFor(e);
  return `<label>Exercise note · this device<input maxlength="240" name="note" value="${esc(prefs.notes[e.id]||'')}" placeholder="Seat 4, medium grip…"></label>
    <label>Superset with<select name="pair"><option value="">No superset</option>${session().filter(x=>x.id!==e.id).map(x=>`<option value="${x.id}" ${state.pairs?.[e.id]===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
    <p class="hint">Start workout to alternate sets. Choosing a new partner replaces previous pairings for both lifts.</p>
    ${goalFields('goal',true)}
    ${g?`<label>Machine and seat · ${esc(g.name)}<input name="seat" maxlength="120" value="${esc(g.seats?.[e.id]||"")}"></label><label>Equipment type<select name="kit-type">${equipment.map(t=>`<option ${(g.types?.[e.name]||equipmentType(e.name))===t?"selected":""}>${t}</option>`).join("")}</select></label><label class="checkbox"><input type="checkbox" name="gear" ${gear?'checked':''}> Match equipment at ${esc(g.name)}</label>
      ${gearFields(e)}`:'<p class="hint">Add a gym under Settings → Coaching to limit targets to its available weights.</p>'}`;
}
function setGoal(id,value) {
  if(value) (state.goals??={})[id]=+value;
  else if(state.goals) delete state.goals[id];
}
function saveCoachFields(e,data,readGear) {
  const g=gymProfile();
  const gear=readGear();
  if(g&&data.has('gear')&&!gear){$('#error').textContent='Check minimum, step and maximum. Enter at least 0.02 lb for nonzero pound loads.';return false;}
  const before=structuredClone({gym:g,notes:prefs.notes});
  if(g && data.has('gear')) {
    g.gear[e.id]=gear;
  } else if(g) delete g.gear[e.id];
  if(g){(g.seats??={})[e.id]=data.get('seat');(g.types??={})[e.name]=data.get('kit-type');}
  prefs.notes[e.id]=data.get('note').trim();
  if(!storePrefs()){
    if(g)prefs.profiles[prefs.profiles.indexOf(g)]=before.gym;
    prefs.notes=before.notes;
    $('#error').textContent='Settings could not be saved. Check device storage.';
    return false;
  }
  setGoal(e.id,goalFieldKg(e.id,data.get('goal'),data.get('goalUnit')));
  if(data.get('pair') || partnerIndex(e)>=0) pairExercises(e,data.get('pair'));
  return true;
}
function exerciseHint(e) {
  const other=session()[partnerIndex(e)];
  const seat=gymProfile()?.seats?.[e.id];
  return moveInfo(e)+(seat?'<div class="lift-note">'+esc(seat)+'</div>':'')+(other?`<div class="superset">Superset · ${esc(other.name)}</div>`:'')+
    (prefs.notes[e.id]?`<div class="lift-note">${esc(prefs.notes[e.id])}</div>`:'');
}
function warmup(e) {
  if(assistanceEntry(e))return helper('Warm-up','<p>Percentage warm-ups are disabled for assistance. A smaller counterweight increases the effort.</p>');
  const context=loadToolContext(e);
  const sheet=helper('Warm-up · '+e.name,`
    ${context.intro}
    <label class="tool-label">Working weight${context.pair?' per hand':''} (kg)${number('working','',0,2000,.01,'id="working"')}</label>
    <div id="ramp" aria-live="polite"></div>
    <p class="hint">Optional examples at 40%, 60% and 80%, rounded down to available steps. Adjust for your bar and equipment. Warm-ups stay out of your working sets.</p>
    ${btn('helper-close','Back to exercise','primary wide')}`);
  const input=sheet.querySelector('#working'),picker=sheet.querySelector('#load-source');
  input.value=context.read();
  if(picker)picker.oninput=()=>{input.value=context.read();update();};
  function update() {
    const gear=gearFor(e),step=gear?.step||e.step;
    const used=new Set();
    const rows=[.4,.6,.8].map((ratio,i)=>{
      const kg=gearWeight(gear||{min:0,max:2000,step},+input.value*ratio);
      if(!kg || kg>=+input.value || used.has(kg)) return '';
      used.add(kg);
      const entry=context.combined||prefs.pounds?'<small>'+entryLoad(e,kg)+' '+unit()+(context.combined?' combined':context.pair?' per hand':'')+'</small>':'';
      return `<div class="target">${warmCheck(e,kg,used.size)}<strong>${kg} kg${context.pair?' per hand':''} × ${[8,5,3][i]} reps${entry}</strong></div>`;
    }).join('');
    $('#ramp').innerHTML=input.value && input.checkValidity()?rows||'<p>No lighter load available. Use an easy unloaded variation if appropriate.</p>':'<p>Enter a working weight to see the ramp.</p>';
  }
  input.oninput=update;update();
}

let audioCtx,screenLock,requestingLock=false;
async function wakeScreen() {
  const active=()=>prefs.awake && isRunning() && document.visibilityState==='visible';
  if(!active()) { const old=screenLock;screenLock=null;await old?.release().catch(()=>{});return; }
  if(!navigator.wakeLock || screenLock || requestingLock) return;
  requestingLock=true;
  try {
    const lock=await navigator.wakeLock.request('screen');
    screenLock=lock;
    lock.addEventListener('release',()=>{if(screenLock===lock) screenLock=null;});
    if(!active()) await wakeScreen();
  } catch { toast('Screen wake unavailable. Check power saving.'); }
  finally { requestingLock=false; }
}
document.addEventListener('visibilitychange',wakeScreen);
function enableSound() {
  if(!window.AudioContext) return;
  try {audioCtx??=new AudioContext();if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});}catch{}
}
document.addEventListener('click',()=>{if(prefs.sound) enableSound();},true);
function alertRest(sound=prefs.sound,buzz=prefs.buzz) {
  if(buzz) navigator.vibrate?.([170,100,170]);
  if(sound && audioCtx) {
    for(const [t,f] of [[0,740],[.22,988]]) {
      const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();
      const start=audioCtx.currentTime+t;
      osc.frequency.value=f;gain.gain.setValueAtTime(.15,start);gain.gain.exponentialRampToValueAtTime(.001,start+.21);
      osc.connect(gain).connect(audioCtx.destination);osc.start(start);osc.stop(start+.22);
    }
  }
}
function coaching() {
  const check=(key,title,available=true)=>`<label class="checkbox"><input type="checkbox" name="${key}" ${prefs[key]?'checked':''} ${available?'':'disabled'}> ${title}${available?'':' · unavailable here'}</label>`;
  modal('Coaching & equipment',`
    ${check('adaptive','Adapt targets to difficulty')}
    <p class="hint">Easy adds up to two reps within the range. Perfect follows the guide. Difficult repeats the effort. Failed steps down. Actual misses, mixed loads and manual repeats keep their usual rules. Ratings are optional.</p>
    <h3>During workouts</h3>
    ${check('learned','Learn weight steps from successful increases')}<p class="hint">Requires at least two successful increases of the same size and 70% success. Manual steps and gym settings take priority.</p>
    ${check('oneHand','One-handed workout mode')}
    ${check('autoSmart','Smart rest by default')}
    <p class="hint">Smart rest uses rep range and your last difficulty or reps in reserve. Choose a rest time while logging to override it for that exercise.</p>
    ${check('awake','Keep screen on while tracking time',!!navigator.wakeLock)}
    ${check('sound','Rest completion chime',!!window.AudioContext)}
    ${check('buzz','Vibrate at end of rest',!!navigator.vibrate)}
    ${btn('test-alert','Test rest alert','secondary wide')}
    <p class="hint">Keep Repflow visible. Phone settings can limit alerts and screen wake.</p>
    <label>Equipment profile<select name="gym"><option value="">Default weight steps</option>${prefs.profiles.map(g=>`<option value="${g.key}" ${g.key===prefs.gym?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>
    <label>Or create a gym<input name="newgym" maxlength="40" placeholder="Gym name"></label>
    <p class="hint">Select a gym, then set the minimum, step and maximum in each exercise menu. Settings stay on this device.</p>
    ${submit('Save preferences')}`,data=>{
      for(const key of ['awake','sound','buzz','adaptive','oneHand','autoSmart','learned']) prefs[key]=data.has(key);
      if(prefs.sound) enableSound();
      const name=data.get('newgym').trim();
      prefs.gym=data.get('gym');
      if(name) {
        prefs.gym=String(Date.now());
        prefs.profiles.push({name,key:prefs.gym,gear:{}});
      }
      const ok=storePrefs();wakeScreen();dialog.close();render();if(ok) toast('Preferences saved');
    });
  $('[data-action="test-alert"]').onclick=()=>{
    const sound=$('[name="sound"]').checked,buzz=$('[name="buzz"]').checked;
    if(sound) enableSound();
    alertRest(sound,buzz);
    $('[data-action="test-alert"]').textContent=sound||buzz?'Test again':'Select chime or vibration first';
  };
}
