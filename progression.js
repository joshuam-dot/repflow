'use strict';
const unit=()=>prefs.pounds?'lb':'kg';
const poundsPerKg=2.20462262;
const loadInUnit=(kg,u)=>kg===''?'':round(kg*(u==='lb'?poundsPerKg:1));
const loadInKg=(v,u)=>round(v/(u==='lb'?poundsPerKg:1));
const displayLoad=kg=>loadInUnit(kg,unit());
const inputLoad=v=>loadInKg(v,unit());
const ruleNames={regular:'Handbook',gradual:'Gradual · increase one set at a time',individual:'Progress each set separately',assisted:'Assisted · reduce assistance',body:'Added weight · adjust for body mass',percent:'Percentage of training max',bank:'Total reps · rep bank',steady:'Fixed load · progress reps'};
let weighIns=[];
async function refreshMass(){
  try{const manual=(await journalStore('measurements','getAll')).filter(x=>x.values[0]>0);
    weighIns=manual.concat(Object.entries(prefs.healthDays||{}).filter(([d,x])=>x.kg>0&&!manual.some(m=>m.date===d)).map(([date,x])=>({date,values:[x.kg]}))).sort((a,b)=>a.date.localeCompare(b.date));if(page==='workout'&&!dialog.open&&Object.values(prefs.training||{}).some(x=>x.mode==='body'))render();}catch{}
}
const massOn=date=>weighIns.filter(x=>x.date<=date).at(-1)?.values[0];
function loadRule(e,w){
  const rule=prefs.training?.[e.id];
  if(!rule||!Object.hasOwn(ruleNames,rule.mode))return {mode:'regular'};
  if(rule.weeks&&(w<rule.start||w>=rule.start+rule.weeks))return rule.previous||{mode:'regular'};
  return rule;
}
function targetText(e,t){
  if(!t)return 'Choose first load';
  const load=p=>{
    const label=prefs.pounds&&validLoadLabel(p.lb,p.kg)?p.lb:equipmentLabel(e,p.kg);
    const assisted=p.assisted||t.assisted,perHand=[1,2].includes(prefs.pairEntry?.[e.id]);
    return label==null?loggedLoad({loadMode:assisted?'assisted':'',perHand},p.kg):label+' lb'+(assisted?' assistance':perHand?' per hand':'');
  };
  if(t.parts)return t.parts.map(p=>p.side?methodLabel(p.side,e):load(p)+' × '+p.reps).join(' / ');
  return load(t)+' · '+e.sets+' × '+t.reps+' reps';
}
// Reconstruct the stage from the last completed working sets. No separate counter
// can drift when a workout is corrected, missed, linked or restored.
function gradualTarget(e,r,base){
  const low=Math.min(...r.weights),top=Math.max(...r.weights);
  if(e.sets<2||base.manual)return base;
  if(!low&&base.kg>0)return {kg:0,reps:e.high,why:'Gradual · choose a first added weight manually',manual:true};
  if(!low)return base;
  const repeat=why=>({kg:low,reps:e.low,why});
  if(r.weights.length!==e.sets||r.methods?.some(m=>m?.kind==='sides'))
    return repeat('Gradual · establish a full set of working loads first');
  if(r.reps.some(n=>n<e.low))return low===top?base:repeat('Missed minimum · rebuild at the lighter load');
  const config=prefs.fine?.[e.id],gear=gearFor(e);
  const cap=Math.min(2000,config?.max??2000,gear?.max??2000);
  const choices=config?.loads?.filter(x=>Number.isFinite(x)&&x<=cap&&x>=(gear?.min??0));
  const available=kg=>kg<=cap&&(choices?.length?choices.includes(kg):gearWeight(gear,kg)===kg);
  if(!available(low)||!available(top))return {...repeat('Equipment changed · review working loads'),manual:true};
  const count=low===top?0:r.weights.indexOf(low);
  if(r.weights.some((kg,i)=>kg!==(i<count?top:low))||top>low*1.1+.00001)
    return repeat('Mixed loads · rebuild from the lightest weight');
  const held=r.hold||prefs.adaptive&&r.rating==='Difficult';
  if(!count&&(held||r.reps.some(n=>n<e.high)))return base;
  const next=count?top:choices?.length?Math.min(...choices.filter(x=>x>low)):base.kg;
  if(!Number.isFinite(next)||next<=low||next>low*1.1+.00001||!available(next))
    return {kg:low,reps:e.high,why:'Gradual · no higher available weight within 10% and your limits'};
  const ready=!held&&r.reps.slice(count).every(n=>n>=e.high);
  const total=count+Number(ready);
  const parts=r.weights.map((kg,i)=>({
    kg:i<total?next:low,
    reps:i===count&&ready?e.low:Math.min(e.high,r.reps[i]+Number(!held))
  }));
  const why=held?'Repeat the same sets':ready?'Increase one set':'Build lighter sets to '+e.high+' reps';
  return {...parts[0],parts,why:why+' · '+total+' of '+e.sets+' at '+weightText(next)};
}
function standardTarget(e,previous,w=week()){
  previous=profileResult(e,previous,w);
  const rule=loadRule(e,w),gear=gearFor(e),step=gear?.step||e.step,seed=state.seeds?.[e.id];
  const r=workingResult(previous);
  const base=basicTarget(e,previous,w);
  const custom=(kg,reps,why,assisted=false)=>{
    const load=round(Math.max(0,Math.min(2000,kg)));
    const actual=gearWeight(gear,load);
    const manual=load!==actual&&(!actual||actual>load||assisted)||kg>2000;
    return {kg:manual?load:actual,reps,assisted,manual,why:why+(manual?' · check equipment':actual!==load?' · rounded to equipment':'')};
  };
  if(previous&&!r)return base;
  if(r?.loadMode&&rule.mode!=='assisted')return {kg:0,reps:e.low,manual:true,why:'Previous weight was assistance · choose a new load or enable assistance'};
  const review=prefs.rules?.[detailId(e,w)],lighter=review==='light'||returnWorkout(e,w);
  if(rule.mode==='assisted'){
    if(!r)return base?{...base,assisted:true,why:'Initial assistance'}:null;
    const kg=Math.max(...r.weights),n=Math.min(...r.reps);
    if(lighter||n<e.low)return custom(kg+(equipmentStep(gear,kg)||step),e.low,'Increase assistance by one step',true);
    if(!r.hold&&!review&&n>=e.high&&r.weights.length>=e.sets&&r.weights.every(x=>x===kg)&&kg>0)return custom(kg-(equipmentStep(gear,kg,-1)||step),e.low,'All sets at ceiling · less assistance',true);
    return custom(kg,Math.min(e.high,n+Number(!r.hold&&!review)),'Keep assistance · build reps',true);
  }
  const plan=prefs.returnPlan?.[split()],planned=plan?.loads?.[e.id]?.[w-plan.w];
  if(planned&&r&&plan.gym===prefs.gym&&rule.mode==='regular'&&!draftSets(state,e,w).length){
    const t=custom(Math.min(planned,base.kg),e.low,'Approved return · step '+(w-plan.w+1)+' / 2');
    if(base.manual)t.manual=true;
    return t;
  }
  if(!r&&seed&&seed.w<=w&&!prefs.gymSpecific?.[e.id])return custom(seed.kg,seed.n,'Copied starting target');
  if(r&&rule.mode==='gradual'&&!lighter&&!review&&!(prefs.adaptive&&r.rating==='Failed'))
    return gradualTarget(e,r,base);
  if(r&&(lighter||review||r.hold||prefs.adaptive&&['Difficult','Failed'].includes(r.rating)))return base;
  if(r&&rule.mode==='bank')return bankTarget(e,r,equipmentStep(gear,r.weights[0])||step,custom,base,rule);
  if(r&&rule.mode==='regular'&&rule.protect&&oneOffMiss(e,r))return {...base,kg:Math.min(...r.weights),reps:e.low,manual:true,why:'Single dip after two successes · review the last weight before repeating'};
  if(rule.mode==='percent'&&rule.max>0&&rule.percent>0){
    const exact=rule.max*rule.percent/100;
    const t=custom(gear?exact:Math.floor((exact+.000001)/step)*step,e.low,Number(rule.percent)+'% of '+weightText(rule.max)+' · rounded down');
    if(!t.kg||r&&Math.min(...r.weights)>0&&t.kg>Math.min(...r.weights)*1.1+.001){t.manual=true;t.why+=' · verify change manually';}
    return t;
  }
  if(!r)return base;
  if(rule.mode==='individual'&&r.weights.length===e.sets){
    const parts=r.weights.map((kg,i)=>basicTarget({...e,sets:1},{...r,methods:null,weights:[kg],reps:[r.reps[i]]},w));
    return {...parts[0],parts,manual:parts.some(x=>x.manual),why:'Per set · '+parts.map((x,i)=>(i+1)+' '+x.why).join(' / ')};
  }
  const kg=Math.min(...r.weights),reps=Math.min(...r.reps);
  if(rule.mode==='steady')return custom(kg,Math.max(e.low,Math.min(e.high,reps+1)),'Fixed load · add reps to ceiling');
  if(rule.mode==='body'){
    const before=massOn(dayOf(r)),now=massOn(dateKey());
    if(!before||!now)return {...base,manual:true,why:'Log body mass for both dates or choose added load manually'};
    const adjusted=base.kg+before-now;
    const t=custom(gear?adjusted:Math.floor((adjusted+.00001)/step)*step,base.reps,'Added load adjusted for body mass change of '+round(now-before)+' kg');
    if(adjusted<0||t.kg>kg+step+.001||base.manual){t.manual=true;t.why+=' · review added load';}
    return t;
  }
  return base;
}
function liftActions(e,i){
  return '<div class="feature-grid">'+btn('strategy:'+i,'Progression','toolbtn')+btn('revise:'+i,'Sets & pauses','toolbtn')+btn('star-lift:'+i,prefs.stars?.includes(e.id)?'★ Favourite':'☆ Favourite','toolbtn')+(e.from?btn('distribute:'+i,'Copy / move','toolbtn'):'')+btn('restore-lift:'+i,'Older versions','toolbtn')+btn('simulate:'+i,'Simulate targets','toolbtn')+btn('station:'+i,'Setup photo','toolbtn')+extraSetButton(records(state,e.id,week()).current,i)+'</div>';
}
function progressionPanel(e){
  const saved=prefs.training?.[e.id]||{mode:'regular'},w=week()+Number(!!records(state,e.id,week()).current);
  const planned=session(+e.id[2],w).find(x=>x.id===e.id);
  e=planned||e;
  const view=planned?forecastLift(e,w):null;
  const previous=view?.last??profileResult(e,records(state,e.id,w).previous,w);
  const headline=view?[view.current||view.draft.length?view.status:'',view.label].filter(Boolean).join(' · '):'Off schedule';
  const reason=!view?'This lift is not scheduled for this week.':view.current?'Already logged':view.target?.why||'Log a starting load to establish a baseline.';
  const trial=saved.weeks,history=state.history.filter(r=>r.id===e.id).sort((a,b)=>a.week-b.week);
  const before=history.filter(r=>r.week<saved.start).at(-1),during=history.filter(r=>r.week>=saved.start&&r.week<saved.start+trial).at(-1);
  modal('Progression',`<h3>${esc(e.name)}</h3><p>W${w} · ${esc(headline)}</p>
    <p class="tip">${previous?'W'+previous.week+' · '+summary(previous)+'<br>':''}${esc(reason)}<br>Range ${range(e)} · step ${weightText(gearFor(e)?.step||e.step)}. The handbook uses the lowest completed working set. Drop, extra and skipped sets are excluded.</p>
    ${trial?'<p>Trial W'+saved.start+'–'+(saved.start+trial-1)+' · '+(w>=saved.start+trial?'finished':'in progress')+'<br>Before · '+(before?summary(before):'No baseline')+'<br>Trial · '+(during?summary(during):'Awaiting results')+'</p>':''}
    <label>Method on this device<select name="mode">${Object.entries(ruleNames).map(([key,title])=>'<option value="'+key+'" '+(saved.mode===key?'selected':'')+'>'+title+'</option>').join('')}</select></label>
    <p class="tip" id="gradual-help">Reach ${e.high} reps on every set. Next time, only the first set goes up. Keep at least ${e.low} reps on heavier sets and ${e.high} on lighter ones to move one more set up. Increases stay within 10% and your equipment limits. Use two or more weighted sets.</p>
    <div id="max-fields" class="fields"><label>Training max (kg)${number('max',Number(saved.max)||100,.01,2000,.01)}</label><label>Percent${number('percent',Number(saved.percent)||75,1,100,.5)}</label></div>
    ${smartFields(e,saved)}<label>Trial weeks · 0 for ongoing${number('weeks',0,0,52)}</label>
    <p class="hint">A trial returns to your prior method automatically. For assistance, enter the machine counterweight. Body mass uses weigh-ins saved at the time of the lift and today. Always review a new method before accepting.</p>${submit('Save progression')}`,data=>{
      const mode=data.get('mode'),weeks=+data.get('weeks');
      if(weeks&&mode==='assisted')return $('#error').textContent='Use ongoing for assistance to keep counterweights separate.';
      const prior=loadRule(e,w);
      const choice={mode,start:w,weeks,bank:+data.get('bank'),protect:data.has('protect'),max:+data.get('max'),percent:+data.get('percent'),previous:{mode:prior.mode,max:prior.max,percent:prior.percent,bank:prior.bank,protect:prior.protect}};
      (prefs.gymSpecific??={})[e.id]=data.has('isolate');(prefs.learnLift??={})[e.id]=data.has('learnLift');
      (prefs.training??={})[e.id]=choice;
      if(state.links?.[e.id])for(const [id,group] of Object.entries(state.links))if(group===state.links[e.id]){prefs.training[id]=choice;prefs.gymSpecific[id]=data.has('isolate');prefs.learnLift[id]=data.has('learnLift');}
      storePrefs();dialog.close();render();
    });
  const select=$('#dialog [name=mode]');select.onchange=()=>{
    $('#max-fields').hidden=select.value!=='percent';
    $('#bank-field').hidden=select.value!=='bank';
    $('#gradual-help').hidden=select.value!=='gradual';
  };select.onchange();
}
function trainingPreferences(){
  modal('Gym controls',`${[...quickSettings,['focusMode','Focus mode'],['swipe','Swipe between pending exercises'],['smartRest','Extra 30 seconds after missed reps'],['fatigue','Suggest a change when reps fall'],['voice','Speak the last 3 seconds of rest'],['pounds','Log workouts in pounds']].map(([k,n])=>'<label class="checkbox"><input type="checkbox" name="'+k+'" '+(prefs[k]?'checked':'')+'>'+n+'</label>').join('')}
    <p class="hint">Spoken countdown needs a local English voice and an active screen. ${localVoice()?'Voice available.':'No local voice detected.'} Loads are stored in kg. Equipment setup, body measurements and reports stay in kg.</p>${submit('Save gym controls')}`,data=>{
    for(const k of [...quickSettings.map(x=>x[0]),'focusMode','swipe','smartRest','fatigue','voice','pounds'])prefs[k]=data.has(k);
    storePrefs();dialog.close();render();
  });
}
function localVoice(){return window.speechSynthesis?.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));}
let lastSpoken='';
function speakRest(){
  if(!prefs.voice||remaining>3||!remaining||lastSpoken===deadline+'-'+remaining||document.hidden)return;
  lastSpoken=deadline+'-'+remaining;
  const voice=localVoice();if(!voice||speechSynthesis.speaking)return;
  try{const speech=new SpeechSynthesisUtterance(String(remaining));speech.voice=voice;speechSynthesis.speak(speech);}catch{}
}
function quickList(){
  const items=session(),stars=items.filter(e=>prefs.stars?.includes(e.id));
  return `<details class="checklist"><summary>Checklist · ${completed(day())}/${items.length} · ${finishForecast()}</summary>${items.map((e,i)=>{
    const r=records(state,e.id,week()).current;
    return btn((r?'log:':'train:')+i,(r?'✓ ':'○ ')+esc(e.name)+' · '+(r?e.sets:draftSets(state,e,week()).length)+'/'+e.sets,'textbutton wide');
  }).join('')}${btn('training-prefs','Gym controls','toolbtn')}</details>
    ${stars.length?'<div class="analysis-links">'+stars.map(e=>btn((records(state,e.id,week()).current?'log:':'train:')+items.indexOf(e),'★ '+esc(e.name),'toolbtn')).join('')+'</div>':''}`;
}
function favouriteLift(e){
  const stars=new Set(prefs.stars||[]);if(stars.has(e.id))stars.delete(e.id);else stars.add(e.id);
  prefs.stars=[...stars];storePrefs();dialog.close();render();
}
function liveProgress(e,i,saved,target){
  const list=session(),total=list.reduce((n,x)=>n+x.sets,0);
  const done=list.reduce((n,x)=>n+(records(state,x.id,week()).current?x.sets:draftSets(state,x,week()).length),0);
  const last=saved.at(-1),fall=prefs.fatigue&&last&&!['skip','drop'].includes(state.pendingMethods?.[detailId(e)]?.at(-1)?.kind)&&last[1]<(saved.at(-2)?.[1]??target?.reps??e.low);
  const canSwitch=list.some((x,j)=>i!==j&&!records(state,x.id,week()).current);
  return `<div class="set-status"><span>${done}/${total} sets · ${finishForecast()}</span>${canSwitch?btn('switch-lift','Switch lift','toolbtn'):''}${btn('minimal',prefs.focusMode?'Full view':'Focus','textbutton')}</div>
    ${fall?'<div class="plan-item"><b>Reps dropped</b><div class="analysis-links">'+btn('keep-load','Keep','toolbtn')+btn('longer','+30 s','toolbtn')+btn('ease','Ease one step','toolbtn')+'</div></div>':''}
    ${last?btn('correct-set',saved.length===1?'Edit set 1':'Edit saved sets','textbutton'):''}`;
}
function bindLive(e,i,saved){
  const find=a=>$('#dialog [data-action="'+a+'"]');
  const focus=()=>dialog.classList.toggle('focused',!!prefs.focusMode&&!$('#dialog [name=method]')?.value);
  focus();find('minimal').textContent=dialog.classList.contains('focused')?'Full view':'Focus';find('minimal').onclick=()=>{if($('#dialog [name=method]')?.value)return $('#error').textContent='Use Standard set type to enter Focus.';
    prefs.focusMode=!dialog.classList.contains('focused');storePrefs();focus();find('minimal').textContent=prefs.focusMode?'Full view':'Focus';};
  const last=saved.at(-1);
  for(const key of ['keep-load','longer','ease'])if(find(key))find(key).onclick=()=>{
    if(key==='longer'){deadline=Math.max(Date.now(),deadline)+30000;timerUsed=true;rememberTimer();tick();}
    else {
      const step=gearFor(e)?.step||e.step,assisted=loadRule(e,week()).mode==='assisted';
      const listed=listedLoads(e);
      const easier=listed?(assisted?listed.find(n=>n>last[0]):listed.findLast(n=>n<last[0])):last[0]+(assisted?step:-step);
      const kg=key==='ease'?easier:last[0];
      if(kg==null){find(key).textContent='No easier weight in list';find(key).disabled=true;return;}
      const el=$('#live-kg');el.value=entryLoad(e,Math.max(0,Math.min(2000,kg)));el.dispatchEvent(new Event('input',{bubbles:true}));
    }
    find(key).closest('.plan-item').remove();
  };
  if(last)find('correct-set').onclick=()=>correctWorkingSet(e,i,saved,saved.length-1);
  saved.forEach((_,n)=>find('edit-saved:'+n).onclick=()=>correctWorkingSet(e,i,saved,n));
}
function loadTool(){
  modal('Adjustable weights',`<label>Implement<select name="type"><option>Barbell</option><option>Dumbbell pair</option></select></label>
    <label>Target per implement (${unit()})${number('total',displayLoad(40),.01,displayLoad(2000),.01)}</label>
    <label>Empty bar or handle (${unit()})${number('bar',displayLoad(20),0,displayLoad(2000),.01)}</label>
    <label>Available plate sizes (${unit()}, comma separated)<input name="sizes" value="${prefs.pounds?'45,25,10,5,2.5':'20,15,10,5,2.5,1.25'}" required></label>
    ${submit('Calculate plates')}<div id="load-result" class="tip"></div>`,data=>{
      const total=+data.get('total'),bar=+data.get('bar'),sizes=data.get('sizes').split(',').map(Number);
      const plates=plateLoad(total,bar,sizes)?.find(x=>x.kg===total)?.plates;
      $('#load-result').textContent=plates?'Per end · '+(plates.join(' + ')||'empty')+' '+unit()+' · '+plates.length*(data.get('type')==='Barbell'?2:4)+' plates needed assuming enough matching plates':'No exact combination. Check sizes (0.25–50) or adjust the target.';
    });
}
