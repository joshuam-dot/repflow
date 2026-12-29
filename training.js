'use strict';

// The clock is local to this device, even when training logs are backed up.
const restKey='repflow.rest.v1';
const restOptions=[60,90,120,180];
let automaticRest=true;
function rememberTimer() {
  try { localStorage.setItem(restKey,JSON.stringify({duration,deadline,remaining,timerUsed,automaticRest})); }
  catch { /* Clock still works until this page closes. */ }
}
function restoreTimer() {
  try {
    const saved=JSON.parse(localStorage.getItem(restKey));
    if(!saved || !restOptions.includes(saved.duration)) return;
    duration=saved.duration;
    automaticRest=saved.automaticRest!==false;
    deadline=Number.isFinite(saved.deadline)&&saved.deadline>Date.now()?saved.deadline:0;
    timerUsed=!!deadline || (!saved.deadline && saved.timerUsed && saved.remaining>0);
    remaining=timerUsed?saved.remaining:duration;
  } catch { /* Keep the default timer. */ }
}
function skipRest() {
  deadline=0; remaining=duration; timerUsed=false;
  rememberTimer(); tick();
}
function startRest() {
  if(!automaticRest) return;
  remaining=duration; timerUsed=true; deadline=Date.now()+duration*1000;
  rememberTimer(); tick();
}
function addRest() {
  remaining+=15;
  if(deadline) deadline+=15000;
  rememberTimer(); tick();
}
function restStrip() {
  return `<div id="rest-strip" hidden>
    <div>${icon('timer',18)}<strong id="rest-time"></strong></div>
    ${btn('extend-rest','+15s','','Add 15 seconds')}${btn('skip-rest','Skip')}
  </div>`;
}
function updateRest(time) {
  document.querySelector('header').classList.toggle('resting',timerUsed&&remaining>0);
  const strip=$('#rest-strip');
  if(!strip) return;
  strip.hidden=!timerUsed;
  $('#rest-time').textContent=remaining?(deadline?'Rest ':'Paused ')+time:'Rest complete';
  strip.querySelector('[data-action="extend-rest"]').hidden=!remaining;
  strip.querySelector('[data-action="skip-rest"]').textContent=remaining?'Skip':'Done';
}
function nextExercise() {
  const list=session();
  const open=pendingOrder();
  const first=open[0];
  if(first==null) return -1;
  const c=circuitNext(first);if(c>=0)return c;
  const j=partnerIndex(list[first]);
  if(open.includes(j) && !prefs.later?.[clockId()]?.includes(list[j].id) && draftSets(state,list[first],week()).length>draftSets(state,list[j],week()).length) return j;
  return first;
}
function stepInput(name,title,value,max,step) {
  return `<div><label for="live-${name}">${title}</label><div class="stepper">
    ${btn('decrease-'+name,icon('minus',17),'','Decrease '+title)}
    ${number(name,value,0,max,name==='reps'?1:.01,'id="live-'+name+'" placeholder="–" '+(step==null?'disabled':'data-delta="'+step+'"'))}
    ${btn('increase-'+name,icon('plus',17),'','Increase '+title)}
    </div></div>`;
}
function liveTop(e,index) {
  return `<div class="live-top">${thumb(e.muscle)}<div>
    <div class="kicker">${nameOfDay(day())} · ${queueIndices().indexOf(index)+1} of ${session().length}</div>
    <p>${countText(e)}</p></div></div>
    ${!storageOK?'<p class="warning">Temporary log only. Export your lifts before closing.</p>':''}${restStrip()}`;
}
function liveSetText(e,kg,reps,assisted=false,method=null) {
  const label=methodLabel(method,e);
  if(method?.kind==='skip')return label;
  if(method?.kind==='sides')return (assisted?'Assistance · ':'')+label;
  const exact=equipmentLabel(e,kg);
  const load=assisted?(exact??displayLoad(kg))+' '+unit()+' assistance':
    pairFactor(e)===2?entryLoad(e,kg)+' '+unit()+' combined':
    (exact==null?weightText(kg):exact+' lb')+(prefs.pairEntry?.[e.id]===1?' per hand':'');
  return (label?label+' · ':'')+load+' × '+reps+' reps';
}
function previousSetLine(e,previous,n) {
  if(!previous || n>=previous.weights.length || n>=previous.reps.length)return '';
  const m=previous.methods?.[n],kg=previous.weights[n],reps=previous.reps[n];
  if(m?.kind==='extra')return '';
  const result=liveSetText(e,kg,reps,previous.loadMode==='assisted',m);
  return '<p class="previous-set">Last time · W'+esc(String(previous.week))+' · Set '+(n+1)+'<strong>'+esc(result)+'</strong></p>';
}
// Stop at the Start tap. The time between saves includes lifting.
let restSample=null;
function straightRest(e){
  return prefs.measureRest&&!prefs.twoPeople&&!state.pairs?.[e.id]&&!prefs.circuits?.[clockId()]?.includes(e.id);
}
function bindMeasuredRest(e,saved){
  const slot=$('#measured-rest'),sample=restSample;
  // Looking at another lift does not end rest. Saving a set replaces the sample.
  if(sample&&sample.saved!==saved)return;
  if(!sample||!straightRest(e)||!saved.at(-1)?.[1]||state.pendingMethods?.[detailId(e)]?.[saved.length-1]){
    restSample=null;return;
  }
  slot.hidden=false;
  if(sample.seconds){
    slot.innerHTML='<div class="row"><strong>Rest · '+clockFormat(sample.seconds*1000)+'</strong>'+btn('undo-start','Undo start','textbutton')+'</div>';
    slot.querySelector('button').onclick=()=>{delete sample.seconds;bindMeasuredRest(e,saved);};
    return;
  }
  slot.innerHTML=btn('begin-measured','Start set '+(saved.length+1)+' · end rest','secondary wide');
  slot.querySelector('button').onclick=()=>{
    const seconds=Math.floor((Date.now()-sample.at)/1000);
    if(seconds<1||seconds>1800||sample!==restSample){
      restSample=null;slot.textContent='Rest outside 1s–30 min. Log your set as usual.';return;
    }
    sample.seconds=seconds;skipRest();bindMeasuredRest(e,saved);
  };
}
function measuredRestLines(r){
  return (r.restBefore||[]).map((s,i)=>s&&r.reps[i]&&r.reps[i-1]&&!r.methods?.[i]&&!r.methods?.[i-1]?
    '<p>Set '+(i+1)+' · '+clockFormat(s*1000)+' rest · '+r.reps[i]+' reps</p>':'').join('');
}
function measuredHistory(){
  const rows=state.history.filter(r=>r.split===split()&&measuredRestLines(r)).sort((a,b)=>b.time-a.time).slice(0,20);
  modal('Measured rest','<p>Last 20 lifts with recorded rests in this program. Each rest ends when you tap Start set.</p>'+
    (rows.length?rows.map(r=>'<h3 class="spaced">'+esc(r.name)+' · W'+r.week+'</h3>'+measuredRestLines(r)).join(''):'<p>No measured rests yet.</p>')+
    btn('gym-desk','Back to gym controls','secondary wide'));
}
const liveEntryKey=(e,n)=>'set-'+(pairFactor(e)===2?'pair-':'')+(prefs.pounds?'lb-':'')+detailId(e)+'-'+n;
function bindLiftSwitch(e,index,entryStored){
  const active=clockId(),form=dialog.querySelector('form');
  const jump=(id,sheet)=>{
    if($('#privacy-screen')||!form.isConnected||!dialog.open)return;
    if(id===e.id){sheet?.close();return;}
    const error=message=>{
      if(sheet)sheet.querySelector('.switch-warning').textContent=message;
      else $('#error').textContent=message;
    };
    const list=session(),j=list.findIndex(x=>x.id===id);
    if(active!==clockId()||j<0||records(state,id,week()).current||$('#rf-conflict')||!currentStorage([key,coachKey]))
      return error('Workout changed. Reopen the latest workout to switch lifts.');
    if(!entryStored())return error('Could not keep your entry on this device. Finish or clear it before switching.');
    if([...form.elements].some(x=>x.validity?.badInput))return error('Finish entering the current number before switching.');
    sheet?.close();
    train(j);
  };
  setFloor(index,jump);
  const control=form.querySelector('[data-action=switch-lift]');
  // In immersive views two separate sticky rows used to cover the title and Close.
  if(dialog.matches('.one-hand,.immersive')){
    const head=dialog.querySelector('.modalhead');
    head.classList.add('live-head');
    head.append(form.querySelector('.set-status'));
  }
  if(!control)return;
  control.onclick=()=>{
    const list=session(),planned=priorityPlan(),later=prefs.later?.[active]||[],drafts=localList(entryKey,{});
    const order=queueIndices(list).filter(j=>!records(state,list[j].id,week()).current);
    const choices=order.map(j=>{
      const x=list[j],saved=draftSets(state,x,week()).length;
      const current=x.id===e.id,pending=restorableEntry(drafts,liveEntryKey(x,saved));
      const tags=[current?'Here':'',saved+'/'+x.sets+' saved',pending?'Draft':'',later.includes(x.id)?'Later':'',
        state.pairs?.[x.id]?'Superset':prefs.circuits?.[active]?.includes(x.id)?'Circuit':'',!planned.includes(j)?'Outside time plan':''];
      const info=pending?'Resume unsubmitted set '+(saved+1):nextSetPreview(x);
      return btn('jump-lift:'+j,'<b>'+esc(x.name)+'</b><small>'+tags.filter(Boolean).join(' · ')+'</small><span>'+esc(info)+'</span>','switch-row'+(current?' current':''));
    });
    const sheet=helper('Switch lift',`<p class="hint">${nameOfDay(day())} · Week ${week()} · ${order.length} remaining. Switching keeps your draft and workout order.</p>
      <div class="switch-warning" role="alert"></div><div class="lift-switcher">${choices.join('')}</div>`);
    order.forEach(j=>{
      const button=sheet.querySelector('[data-action="jump-lift:'+j+'"]');
      if(list[j].id===e.id)button.setAttribute('aria-current','true');
      button.onclick=()=>jump(list[j].id,sheet);
    });
  };
}
function train(index) {
  const e=session()[index];
  if(!e || records(state,e.id,week()).current) return recap();
  const previous=profileResult(e,records(state,e.id,week()).previous,week());
  const prescription=targetFor(e,previous);
  const saved=draftSets(state,e,week());
  const n=saved.length;
  const adjusted=prefs.liveAdjust&&n>0&&prefs.strongSets?.[detailId(e)]?.[n];
  const target=adjusted||prescription?.parts?.[n]||prescription;
  const final=n+1===e.sets;
  const listed=listedLoads(e);
  const kg=(adjusted||prescription?.parts||state.pendingMethods?.[detailId(e)]?.at(-1)?.kind==='skip'?null:saved.at(-1)?.[0]) ?? (target?.manual?null:target?.kg) ?? '';
  const reps=prefs.returnMode?.[clockId()]&&saved.length?(saved.at(-1)[1]||e.low):target?.reps ?? (saved.at(-1)?.[1] || e.low);
  modal(e.name,`${liveTop(e,index)}${liveProgress(e,index,saved,target)}${restPreview(e,index,n,saved,target)}
    ${exerciseTools(e,true)}${exerciseHint(e)}
    ${milestoneLabel(e)}
    <div class="setheading"><h3>Set ${n+1} of ${e.sets}</h3><div class="set-dots" aria-hidden="true">${Array.from({length:e.sets},(_,j)=>'<i class="'+(j<n?'finished':j===n?'active':'')+'"></i>').join('')}</div></div>
    <div id="measured-rest" hidden></div>
    ${previousSetLine(e,previous,n)}
    ${target?`<p class="live-target">Target · ${esc(liveSetText(e,target.kg,target.reps,target.assisted,target.side))}${target.manual?" · check equipment":""}</p>`:''}
    <div class="live-inputs">${stepInput('kg',(loadRule(e,week()).mode==='assisted'?'Assistance':eachLabel(e))+' ('+unit()+')',entryLoad(e,kg),entryLoad(e,2000),prefs.pounds&&poundStack(gearFor(e))?round(gearFor(e).lb.step*pairFactor(e)):entryLoad(e,gearFor(e)?.step||e.step))}${stepInput('reps',e.name==='Dumbbell Lunges'?'Reps per leg':'Reps',reps,999,1)}</div>
    <div id="copy-sets"></div>${setControls(e,listed)}${quickReps('live')}
    <p class="hint">Use 0 reps for a missed set. ${assistanceEntry(e)?'Enter the machine assistance directly.':pairFactor(e)===2?'Enter both dumbbells combined.':'Enter added weight for bodyweight lifts, or weight per hand for dumbbells.'}</p>
    ${final?rirControl():''}${missChoice()}
    ${final?'<label class="checkbox"><input type="checkbox" name="hold"> Repeat instead of increasing next week</label>':''}
    <div class="live-save">${submit(icon('check',19)+(final?'Save final set':'Save set '+(n+1)))}
      ${pendingOrder().some(j=>j!==index)?btn('postpone:'+index,icon('skip-forward',16)+'Do later','secondary wide','Move to the end of this workout'):''}</div>
    ${restSelect(e)}
    ${pendingOrder().some(j=>j!==index)?'<p class="hint later-hint">Do later moves this lift to the end of today’s queue.</p>':''}
    ${n?`<div class="saved-sets"><div class="row"><h3>Saved sets</h3>${btn('undo-set','Undo last','textbutton')}</div>
    ${saved.map(([w,r],j)=>`<div class="row"><span>Set ${j+1}</span><strong>${esc(liveSetText(e,w,r,loadRule(e,week()).mode==='assisted',state.pendingMethods?.[detailId(e)]?.[j]))}</strong>${btn('edit-saved:'+j,'Edit','textbutton','Edit set '+(j+1))}</div>`).join('')}
    </div>`:''}
    ${previous?`<p class="hint">Last time · ${summary(previous)}</p>`:''}
  `,data=>{
    const effort=data.get('method')==='sides'?Math.min(+data.get('lr'),+data.get('rr')):+data.get('reps');
    if(!checkReps(e,[+data.get('reps'),+data.get('lr'),+data.get('rr')]))return;
    const finished=storeLiveSet(e,data);if(finished==null)return;
    // A quick look at a deferred lift must not pull it out of the queue.
    if(prefs.later?.[clockId()]?.includes(e.id)){prefs.later[clockId()]=prefs.later[clockId()].filter(id=>id!==e.id);storePrefs();}
    rememberMiss(e,data);
    forgetForm();
    if(finished) {if(prefs.strongSets)delete prefs.strongSets[detailId(e)];recordRir(e,data);afterLift(e,false);}
    persistTraining();render();
    const circuit=circuitNext(index);
    const j=circuit>=0?circuit:partnerIndex(e);
    const partnerOpen=j>=0 && !prefs.later?.[clockId()]?.includes(session()[j].id) && !records(state,session()[j].id,week()).current;
    if(partnerOpen && draftSets(state,session()[j],week()).length<n+1) skipRest();
    else if(!finished || nextExercise()>=0) trackRest(e,prefs.smartRest&&data.get('method')!=='skip'&&(effort<(target?.reps??e.low)||data.get('method')==='fail')?30:0); else skipRest();
    if(finished)celebrateSet(e);
    const proceed=()=>{
      if(partnerOpen) return train(j);
      if(finished&&prefs.instantNext&&nextExercise()>=0)return train(nextExercise());
      if(finished) liftComplete(index);
      else train(index);
    };
    if(prefs.twoPeople&&data.get("method")!=="skip")partnerTurn(e,proceed);else proceed();
  });
  rememberScreen('train',e);bindMethods(e);
  const entryStored=rememberForm(liveEntryKey(e,n));
  liveShortcuts(e,n,saved,target,previous);bindLive(e,index,saved);watchLive(e,index);
  dialog.classList.toggle('one-hand',!!prefs.oneHand);
  dialog.classList.toggle('immersive',!!prefs.full);
  bindLiftSwitch(e,index,entryStored);
  bindMeasuredRest(e,saved);
  $('#auto-rest').onchange=event=>setLiftRest(e,event.target.value);
  if(listed){
    bindListedLoads(e,$('#live-kg'),listed,pairFactor(e),$('.kg-keys'));
    for(const side of ['left','right'])bindListedLoads(e,$('#live-'+side),listed,1);
  }
  for(const button of dialog.querySelectorAll('.live-inputs .stepper button')) {
    if(listed&&button.parentElement.querySelector('#live-kg'))continue;
    button.onclick=()=>{
      const input=button.parentElement.querySelector('input');
      if(input.disabled)return;
      const sign=button.dataset.action.startsWith('increase')?1:-1;
      input.value=round(Math.max(0,Math.min(+input.max,+input.value+sign*Number(input.dataset.delta))));input.dispatchEvent(new Event("input",{bubbles:true}));
    };
  }
  for(const input of dialog.querySelectorAll('.stepper input')) input.onfocus=()=>input.select();
  if(n) $('dialog [data-action="undo-set"]').onclick=()=>{
    saved.pop();state.pendingMethods?.[detailId(e)]?.pop();
    restSample=null;
    state.draftRest?.[detailId(e)]?.splice(saved.length);
    if(!saved.length) clearDraft(state,e,week());
    skipRest();persistTraining();render();train(index);
  };
  tick();
  if(prefs.oneHand) dialog.scrollTop=dialog.scrollHeight;
}
function liftComplete(index) {
  const exercises=session();
  const e=exercises[index];
  const result=records(state,e.id,week()).current;
  const next=nextExercise();
  const plan=followingWeek(e);
  modal('Lift saved',`${liveTop(e,index)}
    ${milestoneLabel(e,true)}
    <h3 class="spaced">${esc(e.name)}</h3><p>${summary(result)}</p>
    ${measuredRestLines(result)}
    <h3>How did it feel?</h3>${ratingRow(e,index,true)}
    ${btn('saved-preview:'+index,'<span>'+esc(plan.text.length>130?plan.short:plan.text)+'</span><small>Preview week '+icon('chevron-right',15)+'</small>','tip follow-week wide')}
    ${next<0?btn('recap','Workout summary','primary wide'):btn('train:'+next,'Next · '+esc(exercises[next].name),'primary wide')}
    ${btn('compare-saved:'+index,'Compare sets at the same weight','secondary wide')}
    ${extraSetButton(result,index,true)}${btn('log:'+index,'Edit saved lift','secondary wide')}`);
  tick();
}
function recap() {
  const list=session();
  const rows=list.map(e=>records(state,e.id,week()).current).filter(Boolean);
  const {sets,reps}=trainingStats(rows);
  modal('Workout summary',`<p>Week ${week()} · ${nameOfDay(day())}</p>
    ${splitReport()}${btn('date-session','Workout date','textbutton wide')}${clockButton()}${rows.length?btn("share-card",icon("arrow-up-right",16)+"Workout card","secondary wide"):""}
    ${list.filter(e=>liftMilestones(state.history.filter(r=>sameMachine(e,r)),e.id,week()).record).map(e=>'<div class="award">'+icon('trophy')+'Personal best · '+esc(e.name)+'</div>').join('')}
    <div class="recap">${[[rows.length,'Lifts'],[sets,'Sets'],[reps,'Reps']].map(([n,label])=>`<div><strong>${n}</strong>${label}</div>`).join('')}</div>
    ${rows.map(r=>`<div class="target summary-line"><span>${esc(r.name)}</span><strong>${summary(r)}</strong></div>`).join('')}
    ${nextExercise()<0 && rows.length<list.length && !state.short?.[clockId()]?btn('short-finish','Finish short workout','primary wide'):rows.length===list.length || state.short?.[clockId()]?btn('advance','Next workout','primary wide'):btn('train','Resume','primary wide')}
    ${btn('close','Back to workout','secondary wide')}`);
}
function progressChart(stats,exerciseId) {
  const {points,best}=stats;
  if(!best) return '';
  const key=exerciseId?(best.kg>0?'kg':'reps'):'sets';
  const title={kg:'Heaviest successful set',sets:'Completed sets',reps:'Best reps in a set'}[key];
  const recent=points.slice(-8);
  const peak=Math.max(1,...recent.map(p=>p[key]));
  const unit=key==='kg'?'kg':key;
  return `<section class="trend">
    <div class="row"><h3>${title}</h3><span>${unit}</span></div>
    <div class="bars">${recent.map((p,i)=>`<button type="button" class="bar-week ${i===recent.length-1?'chosen':''}" data-week="${p.week}" aria-pressed="${i===recent.length-1}" aria-label="Week ${p.week}, ${p[key]} ${unit}">
      <strong>${p[key]}</strong><i style="height:${Math.max(2,p[key]/peak*86)}px"></i><span>W${p.week}</span>
    </button>`).join('')}</div>
    <p id="point-detail" aria-live="polite">${pointDetail(recent.at(-1),exerciseId)}</p>
    ${exerciseId?`<p class="best">${icon('trophy',16)}Best · ${weightText(best.kg)} × ${best.reps} reps · W${best.week}</p>`:'<p class="hint">Choose an exercise above to see your personal best.</p>'}
  </section>`;
}
function pointDetail(point,exerciseId) {
  const result=exerciseId && state.history.find(r=>r.id===exerciseId&&r.week===point.week);
  return 'Week '+point.week+' · '+(result?summary(result):point.sets+' completed sets');
}
document.addEventListener('click',event=>{
  const bar=event.target.closest('.bar-week');
  if(!bar) return;
  document.querySelectorAll('.bar-week').forEach(el=>{
    el.classList.toggle('chosen',el===bar);
    el.setAttribute('aria-pressed',String(el===bar));
  });
  const rows=state.history.filter(r=>r.split===split()&&r.week===Number(bar.dataset.week)&&(!filter||r.id===filter));
  $('#point-detail').textContent=pointDetail(trainingStats(rows).points[0],filter);
});
