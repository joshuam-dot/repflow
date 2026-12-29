'use strict';

// Program changes are dated by training week. Historical logs and drafts pin the original set count.
function planFields(data,clean,id,int,val) {
  if(data.revisions){
    clean.revisions=data.revisions.map(x=>{
      if(!id(x.id)||!int(x.w,1)||!int(x.pause,0,520)||!int(x.sets,1,10)||!int(x.low,1,999)||!int(x.high,x.low,999)||!val(x.step,.01,50))throw Error('Bad revision');
      return {id:x.id,w:x.w,pause:x.pause,sets:x.sets,low:x.low,high:x.high,step:x.step};
    });
  }
  if(data.links){
    clean.links={};
    for(const [k,v] of Object.entries(data.links)){
      if(!id(k)||!id(v)||v[0]!==k[0]||!k.includes('-a')||!v.includes('-a'))throw Error('Bad link');
      clean.links[k]=v;
    }
  }
  if(data.seeds){
    clean.seeds={};
    for(const [k,v] of Object.entries(data.seeds)){
      if(!id(k)||!val(v.kg)||!int(v.n,1,999)||!int(v.w,1))throw Error('Bad starting target');
      clean.seeds[k]={kg:v.kg,n:v.n,w:v.w};
    }
  }
  if(data.routines)clean.routines=cleanRoutines(data.routines);
  if(data.accessoryGroups)clean.accessoryGroups=cleanAccessoryGroups(data.accessoryGroups);
  if(data.timedExercises)clean.timedExercises=cleanTimedExercises(data.timedExercises);
}
const accessoryKey=name=>name.trim().replace(/\s+/g,' ').toLowerCase();
function groupOverlap(e,prefix,w){
  return state.accessories.some(a=>a.slot.startsWith(prefix)&&(!a.until||a.until>Math.max(a.from,w))&&accessoryKey(a.name)===accessoryKey(e.name));
}
function newAccessoryId(slot,pending=[]){
  const groups=new Set(Object.values(state.links||{}));
  let stamp=Date.now(),id;
  do{id=slot+'-a'+stamp++;}while(groups.has(id)||state.links?.[id]||pending.some(x=>x.id===id)||state.accessories.some(x=>x.id===id)||state.history.some(x=>x.id===id));
  return id;
}
function linkAccessory(source,id){
  // An old group can still use the source ID after that lift opted out.
  // Use a fresh key for a new group so the old members stay separate.
  state.links??={};
  state.links[source]??=id;
  state.links[id]=state.links[source];
}
const validGroupItem=e=>typeof e?.name==='string'&&e.name.trim()&&e.name.length<=60&&
  [e.muscle,e.sets,e.low,e.high].every(Number.isInteger)&&e.muscle>=0&&e.muscle<muscles.length&&
  e.sets>=1&&e.sets<=10&&e.low>=1&&e.high>=e.low&&e.high<=999&&
  Number.isFinite(e.step)&&e.step>=.01&&e.step<=50;
function cleanAccessoryGroups(groups){
  const check=x=>{if(!x)throw Error('Invalid accessory group');};
  const nameOK=s=>typeof s==='string'&&s.trim()&&s.length<=60;
  const unique=(seen,name)=>{
    check(nameOK(name)&&!seen.has(accessoryKey(name)));
    seen.add(accessoryKey(name));
  };
  const names=new Set();
  check(Array.isArray(groups));
  return groups.map(g=>{
    unique(names,g.name);
    check(Array.isArray(g.items)&&g.items.length);
    const seen=new Set();
    return {name:g.name.trim(),items:g.items.map(item=>{
      check(validGroupItem(item));
      const {name,muscle,sets,low,high,step}=item;
      unique(seen,name);
      return {name:name.trim(),muscle,sets,low,high,step};
    })};
  });
}
function accessoryGroups(){
  const groups=state.accessoryGroups||[];
  modal('Accessory groups',`<p>Reuse a selection on either plan. Each new accessory progresses independently. Your groups are included in workout backups.</p>
    ${btn('create-group','Create group','primary wide')}
    ${groups.map((g,i)=>`<div class="plan-item"><h3>${esc(g.name)}</h3><p>${g.items.map(x=>esc(x.name)).join(' · ')}</p>
      ${btn('preview-group:'+i,'Review & add','secondary wide')}
      <div class="analysis-links">${btn('edit-group:'+i,'Edit','toolbtn')}${btn('remove-group:'+i,'Delete group','toolbtn')}</div></div>`).join('')}
    ${btn('accessory-lab','Back to accessories','textbutton wide')}`);
  $('[data-action=create-group]').onclick=()=>editAccessoryGroup();
  groups.forEach((g,i)=>{
    $('[data-action="preview-group:'+i+'"]').onclick=()=>previewAccessoryGroup(g);
    $('[data-action="edit-group:'+i+'"]').onclick=()=>editAccessoryGroup(i);
    $('[data-action="remove-group:'+i+'"]').onclick=()=>modal('Delete group?',`<p>Remove ${esc(g.name)} from the group list? Scheduled lifts and history stay in place.</p>${submit('Delete group')}`,()=>{
      const before=structuredClone(state);
      groups.splice(i,1);
      if(!groups.length)delete state.accessoryGroups;
      save('Group deleted',before);
    });
  });
}
function editAccessoryGroup(index){
  const group=state.accessoryGroups?.[index],selected=group?.items||[];
  const choices=selected.map(e=>({e,origin:'Saved'}));
  for(let d=0;d<split();d++){
    // Read the prescribed set count, excluding any extra sets logged this week.
    const planned=workout({...state,history:[]},d,week());
    for(const e of planned.filter(e=>e.from))choices.push({e,origin:nameOfDay(d)});
  }
  if(Array.isArray(prefs.library))for(const x of prefs.library){
    const e={...x,step:1};
    if(validGroupItem(e))choices.push({e,origin:'Library'});
  }
  const rows=[...new Map(choices.map(x=>[JSON.stringify([accessoryKey(x.e.name),x.e.muscle,x.e.sets,x.e.low,x.e.high,x.e.step]),x])).values()];
  const checked=e=>selected.some(x=>accessoryKey(e.name)===accessoryKey(x.name)&&['muscle','sets','low','high','step'].every(k=>x[k]===e[k]));
  modal(group?'Edit group':'Create group',rows.length?`
    <label>Group name<input name="title" maxlength="60" required value="${esc(group?.name||'')}" placeholder="Arms or core"></label>
    <p>Choose from this week’s accessories and your exercise library. Only the exercise names, muscle groups, sets, rep ranges and weight steps go into the group. Edits apply to future additions.</p>
    ${rows.map(({e,origin},i)=>`<label class="checkbox"><input name="pick" value="${i}" type="checkbox" ${checked(e)?'checked':''}><span>${esc(e.name)} · ${origin}<br>${e.sets} × ${range(e)} · ${e.step} kg step</span></label>`).join('')}
    ${submit('Save group')}`:'<p>Add an accessory or create an exercise in your library to start a group.</p>'+btn('add','Add accessory','primary wide')+btn('library','Exercise library','secondary wide'),f=>{
    const title=f.get('title')?.trim(),items=f.getAll('pick').map(i=>rows[i].e);
    const error=msg=>$('#error').textContent=msg;
    if(!title||!items.length)return error('Name the group and select at least one exercise.');
    if(new Set(items.map(e=>accessoryKey(e.name))).size!==items.length)return error('Choose only one version of each exercise.');
    const groups=[...(state.accessoryGroups||[])];
    if(groups.some((g,i)=>i!==index&&accessoryKey(g.name)===accessoryKey(title)))return error('This group name is already in use.');
    groups[index??groups.length]={name:title,items};
    const before=structuredClone(state);
    state.accessoryGroups=cleanAccessoryGroups(groups);
    save('Accessory group saved',before);
  });
}
// Form units never change the workout display preference. Existing drafts are kg.
const loadUnitPicker=(label='Entry unit')=>`<label>${label}<select name="loadUnit"><option value="kg">kg</option><option value="lb">lb</option></select></label>`;
const planStep=(value,suffix='')=>`<label>Step (<span data-plan-unit>kg</span>)${number('step'+suffix,value,.01,50,.01,'data-plan-weight="step"')}</label>`;
const planStepFields=step=>`<div class="fields">${loadUnitPicker('Step unit')}${planStep(step)}</div><p class="hint" data-step-conversion hidden></p>`;
const planStart=(name,placeholder)=>`<label>Start (<span data-plan-unit>kg</span>) · optional<input type="number" name="${name}" data-plan-weight="start" min="0" max="2000" step="0.01" inputmode="decimal" placeholder="${placeholder}"></label>`;
function planWeights(data,suffix=''){
  const u=data.get('loadUnit'),step=loadInKg(data.get('step'+suffix),u);
  const value=data.get(suffix===''?'startKg':'kg'+suffix);
  return {step,...(value==null||value===''?{}:{startKg:loadInKg(value,u)})};
}
function planWeightHint({step,startKg},u,high){
  const conversion=u==='lb'?'In kg · step '+step+(startKg==null?'':' · start '+startKg)+'. ':'';
  if(!high||startKg==null||!step)return conversion;
  if(startKg>0&&step>startKg*.1+.00001){
    const limit=Math.floor(startKg*10+.00001)/100;
    return conversion+'Step exceeds 10% of the starting load after rounding. Target will hold.'+(limit?' Use a step up to '+loadInUnit(limit,u)+' '+u+' if available.':'');
  }
  const next=round(startKg+step);
  if(next>2000)return conversion+'Next increase exceeds the log limit. Target will hold.';
  return conversion+'After all sets reach '+high+' reps · '+loadInUnit(next,u)+' '+u+' if available.';
}
function bindPlanUnits(){
  const form=dialog.querySelector('form'),picker=form.elements.loadUnit;
  const inputs=[...form.querySelectorAll('[data-plan-weight]')];
  const previous=new Map(),note=form.querySelector('[data-step-conversion]');
  let current;
  function check(input){
    const tiny=input.dataset.planWeight==='start'&&current==='lb'&&+input.value>0&&+input.value<.02;
    input.setCustomValidity(tiny?'Enter at least 0.02 lb, or 0 for bodyweight.':'');
    if(note){
      note.hidden=current!=='lb'||!input.validity.valid;
      note.textContent=note.hidden?'':'Weight step rounds to '+loadInKg(input.value,current)+' kg.';
    }
  }
  function refresh(){
    current=picker.value||'kg';
    picker.value=current;
    form.querySelectorAll('[data-plan-unit]').forEach(el=>el.textContent=current);
    for(const input of inputs){
      const step=input.dataset.planWeight==='step';
      input.min=step?loadInUnit(.01,current):0;
      input.max=loadInUnit(step?50:2000,current);
      check(input);
    }
  }
  // Convert before draft capture. Keep typed decimals when toggling back.
  picker.oninput=()=>{
    if(picker.value===current)return;
    const invalid=inputs.find(x=>!x.disabled&&(x.value!==''||x.validity.badInput)&&!x.validity.valid);
    if(invalid){picker.value=current;invalid.reportValidity();return;}
    for(const input of inputs){
      const raw=input.value;
      // Never round an invalid value in a skipped row into a valid prescription.
      if(!input.validity.valid&&raw!=='')input.value='';
      else input.value=previous.get(input)??(raw===''?'':current==='kg'?loadInUnit(raw,'lb'):loadInKg(raw,'lb'));
      previous.set(input,raw);
    }
    refresh();
  };
  for(const input of inputs)input.oninput=()=>{previous.delete(input);check(input);};
  form.addEventListener('reset',()=>queueMicrotask(()=>{previous.clear();refresh();}));
  refresh();
}
function previewAccessoryGroup(group){
  modal('Review group',`<h3>${esc(group.name)} · ${split()}-day plan</h3>
    <div class="fields"><label>Training day<select name="dest">${plans[split()].map((_,d)=>`<option value="${d}" ${d===day()?'selected':''}>${nameOfDay(d)}</option>`).join('')}</select></label>
    <label>Repeat from<select name="from">${[week(),week()+1].map(w=>`<option value="${w}">Week ${w}</option>`).join('')}</select></label></div>
    <p>Weekly until retired. Each starts with handbook progression and an empty history. Changes here leave the saved group intact.</p>
    ${loadUnitPicker()}
    ${group.items.map((e,i)=>`<div class="plan-item"><b>${esc(e.name)}</b><p>${e.sets} × ${range(e)}</p>
      <p data-conflict="${i}"></p><label>Attach to<select name="slot${i}"></select></label>
      <div class="fields">${planStep(e.step,i)}${planStart('kg'+i,'Log later')}</div>
      <p class="hint" data-plan-hint="${i}"></p></div>`).join('')}
    <p class="tip" id="group-total"></p>${submit('Add weekly accessories')}`,f=>{
    const w=+f.get('from'),d=+f.get('dest'),prefix=split()+'-'+d+'-';
    const parents=session(d,w).filter(e=>!e.from),items=[];
    for(const [i,e] of group.items.entries()){
      const slot=f.get('slot'+i);
      if(!slot)continue;
      if(!parents.some(x=>x.slot===slot)||groupOverlap(e,prefix,w))return $('#error').textContent='Schedule changed. Reopen the group to review it.';
      const id=newAccessoryId(slot,items);
      items.push({...e,id,slot,from:w,...planWeights(f,i)});
    }
    if(!items.length)return $('#error').textContent='Choose a new accessory.';
    const before=structuredClone(state);
    state.accessories.push(...items);
    save(items.length+' added · '+nameOfDay(d)+' from W'+w,before);
  });
  const form=dialog.querySelector('form'),fields=form.elements;
  bindPlanUnits();
  function previews(){
    const data=new FormData(form);
    group.items.forEach((e,i)=>{
      const step=fields['step'+i],start=fields['kg'+i];
      form.querySelector('[data-plan-hint="'+i+'"]').textContent=step.disabled||!step.validity.valid||!start.validity.valid?'':planWeightHint(planWeights(data,i),fields.loadUnit.value,e.high);
    });
  }
  form.addEventListener('input',previews);
  function totals(){
    let count=0,sets=0;
    group.items.forEach((e,i)=>{
      const slot=fields['slot'+i],enabled=!slot.disabled&&slot.value!=='';
      fields['step'+i].disabled=fields['kg'+i].disabled=!enabled;
      if(enabled){count++;sets+=e.sets;}
    });
    $('#group-total').textContent=count+' exercises · '+sets+' weekly sets · '+nameOfDay(+fields.dest.value)+' from W'+fields.from.value;
    form.querySelector('[type=submit]').disabled=!count;
    previews();
  }
  function refresh(){
    const d=+fields.dest.value,w=+fields.from.value,parents=session(d,w).filter(e=>!e.from);
    group.items.forEach((e,i)=>{
      const slot=fields['slot'+i],duplicate=groupOverlap(e,split()+'-'+d+'-',w);
      const warning=duplicate?'Already scheduled on this day. Existing progression stays in place.':!parents.length?'No main lifts are active on this day.':'';
      dialog.querySelector('[data-conflict="'+i+'"]').textContent=warning;
      const previous=slot.options.length&&!slot.disabled?slot.value:null;
      slot.disabled=!!warning;
      slot.innerHTML=(warning?'':parents.map(x=>`<option value="${x.slot}">${esc(x.name)}</option>`).join(''))+'<option value="">Skip</option>';
      if(previous===''||parents.some(x=>x.slot===previous))slot.value=previous;
      slot.onchange=totals;
    });
    totals();
  }
  fields.dest.onchange=fields.from.onchange=refresh;
  refresh();
}
function reviseLift(e){
  const r=records(state,e.id,week()),started=r.current||draftSets(state,e,week()).length;
  const w=started?week()+1:week(),where=clockId();
  const planned=state.revisions?.filter(x=>x.id===e.id&&x.w<=w).sort((a,b)=>b.w-a.w)[0];
  const remaining=planned?Math.max(0,planned.w+planned.pause-w):0;
  const base=session(+e.id[2],w).find(x=>x.id===e.id)||{...e,...planned};
  modal('Schedule & prescription',`<h3>${esc(e.name)}</h3><p>Effective week ${w}. Earlier results and saved sets keep their original prescription.</p>
    <div class="fields"><label>Sets${number('sets',base.sets,1,10)}</label><label>Min reps${number('low',base.low,1,999)}</label><label>Max reps${number('high',base.high,1,999)}</label></div>
    ${planStepFields(base.step)}
    <label>Pause for weeks · 0 to keep active${number('pause',remaining,0,520)}</label>
    <p class="hint"><span id="pause-range" role="status"></span> Existing results remain visible.</p>${submit('Save changes')}`,data=>{
      const low=+data.get('low'),high=+data.get('high');
      if(high<low)return $('#error').textContent='Check the rep range.';
      if(where!==clockId()||$('#rf-conflict')||!currentStorage([key,coachKey]))return $('#error').textContent='The plan changed. Reopen the exercise to check the latest schedule.';
      if(Object.keys(state.drafts||{}).some(k=>k.startsWith(e.id+'@')&&+k.split('@')[1]>=w))return $('#error').textContent='Finish your saved sets in later weeks before changing the plan.';
      const before=structuredClone(state);
      const patch={id:e.id,w,low,high,sets:+data.get('sets'),pause:+data.get('pause'),step:planWeights(data).step};
      const revisions=(state.revisions||[]).filter(x=>x.id!==e.id||x.w!==w).concat(patch);
      const candidate={...state,revisions};
      const end=Math.min(next,w+patch.pause);
      if(!e.from)for(let check=w;check<end;check++){
        if(!workout(candidate,+e.id[2],check).some(x=>!x.from)&&session(+e.id[2],check).some(x=>x.id===e.id))
          return $('#error').textContent='Week '+check+' would have no main exercises on this day. Shorten the pause or schedule a break.';
      }
      state.revisions=revisions;
      save('Updated from week '+w,before);
    });
  bindPlanUnits();
  const weeks=$('#dialog [name=pause]');
  const next=Math.min(e.until||Infinity,...(state.revisions||[]).filter(x=>x.id===e.id&&x.w>w).map(x=>x.w));
  weeks.oninput=()=>{
    const end=w+Number(weeks.value);
    $('#pause-range').textContent=!weeks.checkValidity()?'Enter 0 to 520 whole weeks.':end===w?'Active from week '+w+'.':
      end>=next?'Paused until '+(next===e.until?'the exercise ends':'the next scheduled change')+' in week '+next+'.':
      'Pause ends before week '+end+'.';
  };
  weeks.oninput();
}
function variationPaused(e,j,w=week()){
  const id=e.slot+'-'+j;
  const patch=state.revisions?.filter(r=>r.id===id&&r.w<=w).sort((a,b)=>b.w-a.w)[0];
  return !!patch&&w<patch.w+patch.pause;
}
function pauseSchedule(){
  const byLift=new Map(),list=[];
  for(const patch of state.revisions||[]){
    if(!patch.id.startsWith(split()+'-'))continue;
    if(!byLift.has(patch.id))byLift.set(patch.id,new Map());
    const changes=byLift.get(patch.id);
    // Match workout's first revision at a given week.
    if(!changes.has(patch.w))changes.set(patch.w,patch);
  }
  const unpaused={...state,revisions:[]};
  for(const [id,changes] of byLift){
    const d=+id[2],extra=state.accessories.find(e=>e.id===id);
    if(!extra&&id.includes('-a'))continue;
    let next=extra?.until||Infinity;
    for(const patch of [...changes.values()].sort((a,b)=>b.w-a.w)){
      const end=Math.min(next,patch.w+patch.pause);
      next=patch.w;
      // Keep inactive variations reachable even when a different choice is scheduled.
      for(let start=Math.max(week(),patch.w,extra?.from||1);start<end;start++){
        if(state.drafts?.[id+'@'+start]||state.history.some(h=>h.id===id&&h.week===start))continue;
        const current=extra||workout(unpaused,d,start).find(e=>!e.from&&e.slot===id.slice(0,5));
        if(!current)continue;
        const alternate=current.id!==id;
        const lift=alternate?{id,slot:current.slot,name:current.choices[+id[6]]}:current;
        if(!lift.name)continue;
        list.push({patch,lift,start,end,d,alternate});
        break;
      }
    }
  }
  return list.sort((a,b)=>Number(a.alternate)-Number(b.alternate)||a.start-b.start||a.d-b.d);
}
function pausedLifts(){
  const n=pauseSchedule().length;
  return n?btn('pauses','Review exercise pauses · '+n,'secondary wide'):'';
}
function managePauses(){
  const list=pauseSchedule(),where=clockId();
  const cards=list.map(({patch,lift,start,end,d,alternate},i)=>{
    const current=start===week(),previous=list[i-1];
    const newSection=!previous||previous.alternate!==alternate||(!alternate&&(previous.start===week())!==current);
    const heading=alternate?'Other paused variations':current?'Paused now':'Scheduled pauses';
    const range=start===end-1?'Week '+start:'Weeks '+start+'–'+(end-1);
    const returns=session(d,end).some(e=>e.id===patch.id);
    const after=lift.until===end?'Exercise ends before week '+end:returns?'Back in week '+end:'Pause ends before week '+end+' · off schedule then';
    const replacement=state.accessories.some(a=>+a.slot[2]===d&&a.slot[0]===String(split())&&a.from===start&&a.until===start+1);
    return (newSection?'<h3 class="spaced">'+heading+'</h3>':'')+
      `<div class="plan-item"><small>${esc(liftPlace(lift,start))}</small><h3>${esc(lift.name)}</h3>
      <p><strong>${range}</strong> · ${after}</p>
      ${alternate?'<p>Ending this pause leaves your selected variation in place.</p>':replacement?'<p>One-time additions on this day will stay in the workout.</p>':''}
      ${btn('resume-lift:'+i,current?(alternate?'End pause':'Resume this week'):'Cancel pause','secondary wide')}</div>`;
  }).join('');
  modal('Paused exercises',`<p>${split()}-day program · Week ${week()}</p>`+
    (cards?'<p>Logged results, saved sets and later plan changes stay in place.</p>'+cards:'<p>No current or upcoming exercise pauses. Open an exercise’s schedule to pause it.</p>')+
    btn('week-preview','Preview next week','secondary wide'));
  const form=dialog.querySelector('form');
  list.forEach(({patch,start,alternate},i)=>form.querySelector('[data-action="resume-lift:'+i+'"]').onclick=event=>{
    event.stopPropagation();
    if(!dialog.open||!form.isConnected||$('#privacy-screen'))return;
    if(where!==clockId()||!state.revisions?.includes(patch)||$('#rf-conflict')||!currentStorage([key,coachKey]))
      return $('#error').textContent='The plan changed. Reopen pauses to check the latest schedule.';
    const before=structuredClone(state);
    patch.pause=Math.max(0,week()-patch.w);
    save(start===week()?(alternate?'Variation available':'Exercise resumed'):'Pause cancelled',before);
  });
}
function accessorySettings(source,id){
  const maps=['moveKeys','training','fine','gymSpecific','learnLift','pairEntry'].map(k=>prefs[k])
    .concat(prefs.profiles.flatMap(profile=>[profile.gear,profile.seats]))
    .filter(map=>map?.[source]!=null);
  for(const map of maps)map[id]=structuredClone(map[source]);
  return ()=>{for(const map of maps)delete map[id];};
}
function pastSetSummary(e,r){
  const runs=[];
  r.weights.forEach((kg,i)=>{
    const label=liveSetText(e,kg,r.reps[i],r.loadMode==='assisted',r.methods?.[i]);
    if(runs.at(-1)?.label===label)runs.at(-1).count++;
    else runs.push({label,count:1});
  });
  return runs.map(({label,count})=>(count>1?count+' sets of ':'')+label).join(' · ');
}
function upcomingAdditions(){
  return state.accessories.filter(e=>e.slot.startsWith(split()+'-')&&e.from>=week()&&(!e.until||e.until>e.from+1))
    .sort((a,b)=>a.from-b.from||a.slot.localeCompare(b.slot));
}
function additionLock(e,unsent){
  const id=e.id;
  if(state.history.some(r=>r.id===id))return 'Already logged';
  if(Object.keys(state.drafts||{}).some(k=>k.startsWith(id+'@')))return 'Saved sets in progress';
  if(unsent.some(k=>k.includes('-'+id+'@')))return 'Unsubmitted workout entry';
  if(state.links?.[id])return 'Shared progression';
  if(state.seeds?.[id])return 'Copied target';
  if(prefs.overrides?.[detailId(e,e.from)])return 'Week override';
  if(loadRule(e,e.from).mode==='percent')return 'Percentage target';
  return '';
}
function additionDrafts(){
  return Object.entries(localList(entryKey,{})).filter(([key,x])=>/^(log|set)-/.test(key)&&Date.now()-x?.time<7*86400000).map(([key])=>key);
}
function startWeekIssue(item,from){
  const {id,slot}=item,w=item.from,d=+slot[2];
  if(![week(),week()+1].includes(from)||!Number.isInteger(from)||from>1000000||w>week()+1)
    return 'Change the start from the week before it begins.';
  if(item.until)return 'This accessory already has an end week.';
  if(state.accessories.some(x=>x.id!==id&&x.slot===slot&&accessoryKey(x.name)===accessoryKey(item.name)&&Math.max(from,x.from)<(x.until??Infinity)))
    return 'An accessory with this name is already scheduled here in week '+from+'.';
  if(state.revisions?.some(x=>x.id===id&&x.w<=Math.max(w,from)))
    return 'A pause or prescription is scheduled for this lift.';
  if(state.pairs?.[id]||prefs.circuits?.[split()+'-'+d+'@'+w]?.includes(id))
    return 'Remove this lift from its superset or circuit before changing weeks.';
  if(loadRule(item,w).mode!==loadRule(item,from).mode)
    return 'The two weeks use different progression rules.';
  for(const n of [w,from]){
    const k=detailId(item,n),plan=prefs.returnPlan?.[split()];
    if(prefs.overrides?.[k]||prefs.rules?.[k]||prefs.weekRest?.[k]||plan?.loads?.[id]?.[n-plan.w]!=null)
      return 'Week '+n+' has custom targets or rest settings.';
  }
  if(from<w){
    const list=session(d,from);
    if(state.short?.[split()+'-'+d+'@'+from]||list.length&&list.every(x=>records(state,x.id,from).current))
      return 'That workout is already finished.';
  }
  return '';
}
function additionTarget(e,showConversion=false){
  const {current,previous}=records(state,e.id,e.from);
  if(current)return 'Logged · '+summary(current);
  const t=targetFor(e,previous,e.from);
  if(!t)return 'Choose a starting weight at the gym';
  const adjusted=showConversion&&e.startKg!=null&&t.kg!==e.startKg;
  const conversion=showConversion&&e.startKg!=null&&(prefs.pounds||adjusted)?'Entered · '+e.startKg+' kg. ':'';
  return conversion+(t.manual?'Review equipment · ':adjusted?'Adjusted target · ':'Target · ')+targetText(e,t);
}
function upcomingAccessories(query=''){
  const additions=upcomingAdditions(),unsent=additionDrafts(),sessions=new Map();
  const rows=additions.map(item=>{
    const d=+item.slot[2],w=item.from,key=d+'@'+w;
    if(!sessions.has(key))sessions.set(key,session(d,w));
    const lifts=sessions.get(key),e=lifts.find(x=>x.id===item.id);
    const parent=x=>x.slot===item.slot&&!x.from;
    const attachment=lifts.find(parent)?.name??workout({...state,revisions:[]},d,w).find(parent)?.name+' (paused)';
    const lock=e?additionLock(e,unsent):'Paused at start';
    const heading='Week '+w+' · '+nameOfDay(d)+' · '+attachment;
    return {item,e,lock,heading};
  });
  modal('Upcoming accessories',`<p>${split()}-day plan · Weekly additions from week ${week()}. Before the first set, edit your weight or switch between this week and next.</p>
    ${rows.length>4?'<input id="new-lifts-filter" type="search" maxlength="60" placeholder="Filter by lift, day or week" aria-label="Filter by lift, day or week"><p id="new-lifts-empty" hidden>No matching exercises.</p>':''}
    ${rows.map(({item,e,lock,heading},i)=>`<div class="plan-item">
      <small>${esc(heading)}</small>
      <h3>${esc(item.name)}</h3>
      ${e?'<p>'+esc(additionTarget(e))+'</p>':''}
      ${lock?'<p class="hint">'+lock+' · read only</p>':btn('edit-start:'+i,'Edit start week & weight','secondary wide')}
    </div>`).join('')||'<p>No new weekly accessories scheduled. Choose this week or next week when you add one.</p>'}
    ${btn('add','Add accessory','secondary wide')}${btn('accessory-lab','Back to accessories','textbutton wide')}`);
  const filter=$('#new-lifts-filter'),cards=dialog.querySelectorAll('.plan-item');
  if(filter){
    filter.value=query;
    filter.oninput=()=>{
      const terms=toolWords(filter.value);
      let count=0;
      rows.forEach(({item,heading},i)=>{
        const text=toolWords(item.name+' '+heading).join(' ');
        cards[i].hidden=!terms.every(t=>text.includes(t));
        if(!cards[i].hidden)count++;
      });
      $('#new-lifts-empty').hidden=count>0;
    };
    filter.oninput();
  }
  rows.forEach((row,i)=>{
    if(!row.lock)cards[i].querySelector('button').onclick=()=>editAddition(row,filter?.value);
  });
}
function editAddition({item,e},query){
  const w=e.from,d=+e.slot[2],assisted=loadRule(e,w).mode==='assisted';
  const where=clockId(),original=item.startKg,other=w===week()?w+1:week();
  const issue=startWeekIssue(item,other);
  const basis=assisted?'Enter assistance. Zero means no assistance.':[1,2].includes(prefs.pairEntry?.[e.id])?'Enter the weight per hand.':'Zero means bodyweight.';
  modal('Accessory start',`<h3>${esc(e.name)}</h3>
    <p>${countText(e)}</p>
    ${issue?'<p class="hint">Start fixed at week '+w+' · '+esc(issue)+'</p>':
      '<label>Repeat weekly from<select name="startWeek">'+[week(),week()+1].map(n=>'<option value="'+n+'" '+(n===w?'selected':'')+'>'+(n===week()?'This week':'Next week')+' · Week '+n+'</option>').join('')+'</select></label>'}
    <p id="start-place" aria-live="polite"></p>
    ${loadUnitPicker()}${planStart('startKg','Choose at the gym')}
    <p class="hint">${basis} Leave blank to choose at the gym.</p>
    <p class="tip" id="start-preview" aria-live="polite"></p>
    <p class="hint">Keeps your existing lift and settings. No sets will be logged.</p>
    ${submit('Save starting weight')}${btn('back-upcoming','Back to upcoming accessories','textbutton wide')}`,data=>{
      const error=msg=>$('#error').textContent=msg;
      if($('#rf-conflict')||!currentStorage([key,coachKey]))return error('Reopen the latest workout before making changes.');
      if(where!==clockId()||item.from!==w||item.startKg!==original||!upcomingAdditions().includes(item)||!session(d,w).some(x=>x.id===item.id)||additionLock(e,additionDrafts()))
        return error('This accessory has changed. Review upcoming accessories again.');
      const from=data.has('startWeek')?+data.get('startWeek'):w;
      if(from!==w){
        const conflict=startWeekIssue(item,from);
        if(conflict)return error(conflict);
      }
      const value=data.get('startKg'),kg=value===''?undefined:loadInKg(value,data.get('loadUnit'));
      if(kg===item.startKg&&from===w)return upcomingAccessories(query);
      const before=structuredClone(state);
      item.from=from;
      if(kg==null)delete item.startKg;else item.startKg=kg;
      save(from!==w?'Repeats from week '+from:kg==null?'Starting weight cleared':'Starting weight updated',before);
    });
  const form=dialog.querySelector('form'),fields=form.elements;
  form.querySelector('[data-action=back-upcoming]').onclick=()=>upcomingAccessories(query);
  fields.startKg.value=item.startKg??'';
  bindPlanUnits();
  function preview(){
    const raw=fields.startKg.value,u=fields.loadUnit.value;
    const from=fields.startWeek?+fields.startWeek.value:w;
    $('#start-place').textContent=liftPlace(e,from);
    form.querySelector('[type=submit]').textContent=from===w?'Save starting weight':'Start in week '+from;
    const startKg=raw===''?undefined:loadInKg(raw,u);
    $('#start-preview').textContent=fields.startKg.validity.valid?
      additionTarget({...e,from,startKg},true):'Check the starting weight.';
  }
  form.addEventListener('input',preview);preview();
}
function pastAccessories(){
  const past=state.accessories.filter(e=>e.id.startsWith(split()+'-')&&e.until!=null&&e.until<=week()+1&&e.from<=week()).sort((a,b)=>b.until-a.until||a.name.localeCompare(b.name));
  modal('Past accessories',`<p>${split()}-day program · Restart a retired or one-time exercise as a weekly accessory. Your previous logs and weeks off stay intact.</p>
    ${past.length?'<input id="past-search" type="search" maxlength="60" placeholder="Filter by exercise" aria-label="Filter by exercise"><div id="past-list"></div>':'<p>No past accessories in this program yet.</p>'}
    ${btn('accessory-lab','Back to accessories','textbutton wide')}`);
  if(!past.length)return;
  const latest=new Map();
  for(const r of state.history)if((latest.get(r.id)?.week||0)<r.week)latest.set(r.id,r);
  const input=$('#past-search'),list=$('#past-list');
  input.oninput=()=>{
    const query=accessoryKey(input.value);
    list.innerHTML=past.map((e,j)=>{
      if(!accessoryKey(e.name).includes(query))return '';
      const last=latest.get(e.id);
      return '<div class="plan-item"><b>'+esc(e.name)+'</b><p>'+esc(nameOfDay(+e.id[2]))+' · '+(e.until===e.from?'Retired before starting':'Through W'+(e.until-1))+'</p><p>'+(last?'W'+last.week+' · '+esc(pastSetSummary(e,last)):'No saved result')+'</p>'+btn('bring-back:'+j,'Review restart','secondary wide')+'</div>';
    }).join('')||'<p>No matching exercises.</p>';
    list.querySelectorAll('button').forEach(b=>b.onclick=()=>restartAccessory(past[+b.dataset.action.split(':')[1]]));
  };
  input.oninput();
}
function restartAccessory(e){
  // Carry the prescription, never the extra sets from the final workout.
  const revision=(state.revisions||[]).filter(x=>x.id===e.id&&x.w<=Math.max(e.from,e.until-1)).sort((a,b)=>b.w-a.w)[0];
  const {sets,low,high}=revision||e,step=revision?.step??state.steps[e.id]??e.step;
  const start=Math.max(week(),e.until),weeks=[start,...(start===week()?[start+1]:[])];
  const origin=+e.id[2];
  modal('Restart accessory',`<h3>${esc(e.name)}</h3>
    <p>${sets} sets × ${range({low,high})} reps · ${weightText(step)} step</p>
    <label>Every week on<select name="dest">${plans[split()].map((_,d)=>'<option value="'+d+'" '+(d===origin?'selected':'')+'>'+esc(nameOfDay(d))+'</option>').join('')}</select></label>
    <label>Start<select name="from">${weeks.map(w=>'<option value="'+w+'">Week '+w+(w===week()?' · this week':' · next week')+'</option>').join('')}</select></label>
    <label>Attach to<select name="parent" required></select></label>
    <p id="restart-warning" class="warning" role="status" hidden></p>
    <label class="checkbox"><input type="checkbox" name="share" checked>Share progression with the original</label>
    <p id="restart-reference" class="tip" aria-live="polite"></p>
    <p class="hint">Your equipment, entry units and progression method carry over. Review the first weight after a break.</p>
    ${submit('Restart weekly')}${btn('past-accessories','Back to past accessories','textbutton wide')}`,data=>{
      const d=+data.get('dest'),w=+data.get('from'),slot=data.get('parent');
      const error=text=>$('#error').textContent=text;
      if(!state.accessories.includes(e)||!weeks.includes(w)||!plans[split()][d]||w<e.until||!session(d,w).some(x=>!x.from&&x.slot===slot))return error('Schedule changed. Reopen the accessory.');
      if(groupOverlap(e,split()+'-'+d+'-',w))return error('This exercise is already scheduled on this day.');
      if($('#rf-conflict')||!currentStorage([key,coachKey]))return error('Reopen the latest workout before making changes.');
      const before=structuredClone(state);
      const id=newAccessoryId(slot);
      state.accessories.push({id,slot,name:e.name,muscle:e.muscle,sets,low,high,step,from:w});
      state.steps[id]=step;
      if(data.has('share'))linkAccessory(e.id,id);
      const revert=accessorySettings(e.id,id);
      if(!storePrefs()){revert();state=before;return error('Could not save equipment settings. Reopen the accessory and try again.');}
      save('Weekly from W'+w+' · '+nameOfDay(d),before,()=>{revert();storePrefs();});
    });
  const form=dialog.querySelector('form'),fields=form.elements,warning=$('#restart-warning');
  const results=comparisonRows(e).filter(r=>sameMachine(e,r)&&workingResult(r));
  function refresh(){
    const d=+fields.dest.value,w=+fields.from.value,parents=session(d,w).filter(x=>!x.from);
    const prev=fields.parent.value||e.slot;
    fields.parent.innerHTML=parents.map(x=>'<option value="'+x.slot+'" '+(x.slot===prev?'selected':'')+'>'+esc(x.name)+'</option>').join('');
    const overlap=groupOverlap(e,split()+'-'+d+'-',w);
    warning.textContent=overlap?'Already scheduled on this day now or in a future week. Choose another day.':!parents.length?'No active lifts. Choose another day or week.':'';
    warning.hidden=!warning.textContent;
    fields.parent.disabled=form.querySelector('[type=submit]').disabled=!warning.hidden;
    const last=results.find(r=>r.week<w||r.week===w&&r.day<d);
    const note=$('#restart-reference');
    note.hidden=!warning.hidden;
    note.textContent=!fields.share.checked?'Independent progress. Earlier results stay separate.':last?
      'Latest match · W'+last.week+' · '+nameOfDay(last.day)+' · '+pastSetSummary(e,last):
      'No matching result yet. Check the starting load when you train.';
  }
  fields.dest.onchange=fields.from.onchange=fields.share.onchange=refresh;refresh();
}
function distribute(e){
  if(!e?.from)return;
  const linked=state.links?.[e.id];
  const w=week()+Number(!!records(state,e.id,week()).current||draftSets(state,e,week()).length>0);
  modal('Move or copy accessory',`<p>${esc(e.name)} · from week ${w}. Choose an attachment on each destination day.</p>
    ${plans[split()].map((_,d)=>`<label>${nameOfDay(d)}<select name="day${d}"><option value="">No change</option>${session(d,w).filter(x=>!x.from&&x.slot!==e.slot).map(x=>`<option value="${x.slot}">${esc(x.name)}</option>`).join('')}</select></label>`).join('')}
    <label>Action<select name="op"><option value="copy">Copy to selected days</option><option value="move">Move and retire original</option></select></label>
    <label class="checkbox"><input type="checkbox" name="share" checked> Share progression with original</label>
    <p class="hint">Linked lifts use the latest matching result in program order. Each keeps its own log. Equipment, machine filters and entry units carry over. Independent copies need a fresh starting load for separate machines, separate gyms or mixed targets.</p>
    ${submit('Update accessories')}${linked?btn('unlink','Stop sharing on this lift','secondary wide'):''}`,data=>{
      const slots=plans[split()].map((_,d)=>data.get('day'+d)).filter(Boolean);
      const out=m=>$('#error').textContent=m;
      if(!slots.length)return out('Choose a destination.');
      if(slots.some(s=>state.accessories.some(x=>x.slot===s&&x.name.toLowerCase()===e.name.toLowerCase()&&(!x.until||x.until>w))))return out('That attachment already has this accessory.');
      if(data.get('op')==='move'&&(state.history.some(r=>r.id===e.id&&r.week>=w)||Object.keys(state.drafts||{}).some(k=>k.startsWith(e.id+'@')&&+k.split('@')[1]>=w)))return out('A later week has logged sets. Use Copy to keep them.');
      const planned=workout({...state,history:[]},day(),w).find(x=>x.id===e.id)||e;
      const before=structuredClone(state),base=targetFor(planned,records(state,e.id,w).previous,w);
      const seed=base&&!base.manual&&!base.parts&&!prefs.gymSpecific?.[e.id]&&!prefs.fine?.[e.id]?.separate;
      const cleanups=[];
      for(const slot of slots){
        const id=newAccessoryId(slot);
        const {name,muscle,low,high,sets,step}=planned;
        const item={id,slot,name,muscle,low,high,sets,step,from:w};
        if(seed)item.startKg=base.kg;
        state.accessories.push(item);state.steps[id]=step;
        if(data.has('share'))linkAccessory(e.id,id);
        else if(seed)(state.seeds??={})[id]={kg:base.kg,n:base.reps,w};
        cleanups.push(accessorySettings(e.id,id));
      }
      if(data.get('op')==='move')state.accessories.find(x=>x.id===e.id).until=w;
      storePrefs();save('Accessory schedule saved',before,()=>{cleanups.forEach(fn=>fn());storePrefs();});
    });
  if(linked)$('[data-action="unlink"]').onclick=()=>{const before=structuredClone(state);delete state.links[e.id];save('Progression separated',before);};
}
function carryOver(){
  const other=split()===3?6:3,list=[];
  for(let d=0;d<split();d++)for(const e of session(d)){
    if(state.history.some(r=>r.id===e.id)||draftSets(state,e,week()).length)continue;
    const source=state.history.filter(r=>workingResult(r)&&r.split===other&&r.name.toLowerCase()===e.name.toLowerCase()&&r.muscle===e.muscle&&r.reps.some(Boolean)&&!r.loadMode).sort((a,b)=>b.time-a.time)[0];
    const t=source&&recommendation(e,workingResult(source));
    if(t&&t.kg<=2000)list.push({e,d,t});
  }
  modal('Carry over starting loads',`<p>From ${other}-day to ${split()}-day · matching names and muscles with no results here. Review equipment and loads before accepting. Old history stays separate.</p>
    ${list.map(({e,d,t},i)=>`<label class="checkbox"><input type="checkbox" name="pick" value="${i}">${nameOfDay(d)} · ${esc(e.name)} · ${weightText(t.kg)} × ${t.reps}</label>`).join('')||'<p>No unused matches in this split.</p>'}
    ${list.length?submit('Use selected starting targets'):''}`,data=>{
      const before=structuredClone(state);
      for(const v of data.getAll('pick')){const {e,t}=list[+v];(state.seeds??={})[e.id]={kg:t.kg,n:t.reps,w:week()};}
      save('Starting targets saved',before);
    });
}

function cleanRoutines(items){
  if(!Array.isArray(items))throw Error('Invalid programs');
  const check=x=>{if(!x)throw Error('Invalid routine');};
  const label=x=>typeof x==='string'&&x.trim()&&x.length<=80;
  const num=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
  const load=v=>Number.isFinite(v)&&v>=0&&v<=2000;
  return items.map(p=>{
    check(label(p.name)&&Array.isArray(p.days));
    return {name:p.name,days:p.days.map(d=>{
      check(label(d.name)&&Array.isArray(d.lifts)&&num(d.cycle,1,100000));
      return {name:d.name,cycle:d.cycle,lifts:d.lifts.map(e=>{
        check(label(e.name)&&num(e.muscle,0,8)&&num(e.sets,1,10)&&num(e.low,1,999)&&num(e.high,e.low,999)&&load(e.step)&&e.step>0&&load(e.kg)&&Array.isArray(e.logs));
        return {name:e.name,muscle:e.muscle,sets:e.sets,low:e.low,high:e.high,step:e.step,kg:e.kg,logs:e.logs.map(r=>{
          check(num(r.cycle,1,d.cycle)&&Number.isFinite(r.time)&&Array.isArray(r.weights)&&num(r.weights.length,1,10)&&r.weights.every(load)&&Array.isArray(r.reps)&&r.reps.length===r.weights.length&&r.reps.every(n=>num(n,0,999)));
          return {time:r.time,cycle:r.cycle,weights:r.weights,reps:r.reps};
        })};
      })};
    })};
  });
}
function routines(){
  const list=state.routines||[];
  modal('Custom programs',`<p>Build independent programs or save extra days as templates. Each template advances independently and keeps its own weights.</p>
    ${list.map((p,i)=>`<div class="plan-item"><h3>${esc(p.name)}</h3>${p.days.map((d,j)=>btn('routine-open:'+i+':'+j,esc(d.name)+' · Session '+d.cycle,'secondary wide')).join('')}${btn('routine-day:'+i,'+ Add day or template','textbutton wide')}</div>`).join('')}
    <label>New program<input name="title" maxlength="80" required placeholder="e.g. My arm and core plan"></label>${submit('Create program')}`,data=>{
      const name=data.get('title').trim();if(!name)return;
      (state.routines??=[]).push({name,days:[]});persistTraining();render();routineDay(state.routines.length-1);
    });
}
function routineDay(i){
  modal('New workout template',`<label>Day name<input name="title" maxlength="80" required placeholder="e.g. Saturday arms"></label>
    <label>Start from<select name="source"><option value="">Empty workout</option>${plans[split()].map((_,d)=>'<option value="'+d+'">'+nameOfDay(d)+'</option>').join('')}</select></label>${submit('Save day')}`,data=>{
    const name=data.get('title').trim();if(!name)return;
    const lifts=data.get('source')===''?[]:session(+data.get('source')).map(({name,muscle,low,high,step,sets,startKg})=>({name,muscle,low,high,step,sets,kg:startKg||0,logs:[]}));
    const days=state.routines[i].days;
    days.push({name,cycle:1,lifts});persistTraining();render();routineOpen(i,days.length-1);
  });
}
function routineOpen(i,j){
  const d=state.routines[i].days[j],done=d.lifts.filter(e=>e.logs.at(-1)?.cycle===d.cycle).length;
  modal(d.name,`<p>Session ${d.cycle} · ${done}/${d.lifts.length} logged</p>
    ${d.lifts.map((e,n)=>{
      const current=e.logs.at(-1)?.cycle===d.cycle?e.logs.at(-1):null;
      const t=routineTarget(e,d.cycle);
      return `<div class="plan-item"><b>${esc(e.name)}</b><p>${current?summary(current):targetText(e,t)}</p>
        <div class="line">${current?'':btn('routine-hit:'+n,'Hit it','toolbtn')}${btn('routine-edit:'+n,current?'Edit':'Log actual','toolbtn')}</div>
        ${!current?btn('custom-rule:'+n,'Change sets & range','textbutton'):''}${e.logs.length?'<details><summary>History</summary>'+e.logs.slice().reverse().map(r=>'<p>'+dayOf(r)+' · '+summary(r)+'</p>').join('')+'</details>':''}</div>`;
    }).join('')}
    ${btn('routine-add','Add permanent exercise','secondary wide')}
    ${done?btn('routine-next','Finish & prepare next session','primary wide'):''}
    ${btn('routines','All programs','textbutton wide')}`);
  $('[data-action="routine-add"]').onclick=()=>routineExercise(i,j);
  if(done)$('[data-action="routine-next"]').onclick=()=>{
    if(done!==d.lifts.length&&!confirm('Finish with unlogged lifts? Their targets will carry forward.'))return;
    d.cycle++;persistTraining();render();routineOpen(i,j);
  };
  d.lifts.forEach((e,n)=>{
    const hit=$('[data-action="routine-hit:'+n+'"]'),t=routineTarget(e,d.cycle);
    const log=(weights,reps)=>{
      if(Math.max(...weights)>=500&&!confirm('Check the weight before saving. Continue?'))return;
      const current=e.logs.find(r=>r.cycle===d.cycle);
      if(current)Object.assign(current,{weights,reps});else e.logs.push({weights,reps,time:Date.now(),cycle:d.cycle});
      persistTraining();render();routineOpen(i,j);
    };
    if(hit)$('[data-action="custom-rule:'+n+'"]').onclick=()=>customRule(i,j,n);
    if(hit)hit.onclick=()=>log(Array(e.sets).fill(t.kg),Array(e.sets).fill(t.reps));
    $('[data-action="routine-edit:'+n+'"]').onclick=()=>{
      const r=e.logs.find(x=>x.cycle===d.cycle);
      modal(e.name,Array.from({length:e.sets},(_,k)=>`<div class="line edit-set"><b>Set ${k+1}</b><label>${unit()}${number('w'+k,displayLoad(r?.weights[k]??t.kg),0,displayLoad(2000),.01)}</label><label>Reps${number('n'+k,r?.reps[k]??t.reps,0,999)}</label></div>`).join('')+submit('Save sets'),data=>log(Array.from({length:e.sets},(_,k)=>inputLoad(+data.get('w'+k))),Array.from({length:e.sets},(_,k)=>+data.get('n'+k))));
    };
  });
}
function routineTarget(e,cycle){
  const r=e.logs.filter(x=>x.cycle<cycle).at(-1);
  const t=recommendation(e,r)||{kg:e.kg,reps:e.low};
  if(r&&r.weights.length<e.sets){t.kg=Math.min(...r.weights,t.kg);t.reps=e.low;}
  t.kg=Math.min(t.kg,2000);return t;
}
function customRule(i,j,n){
  const e=state.routines[i].days[j].lifts[n];
  modal(e.name,'<p>Earlier results keep their original sets.</p><div class="fields"><label>Sets'+number('sets',e.sets,1,10)+'</label><label>Min reps'+number('low',e.low,1,999)+'</label><label>Max reps'+number('high',e.high,1,999)+'</label></div><label>Step in kg'+number('step',e.step,.01,50,.01)+'</label>'+submit('Save changes'),data=>{
    if(+data.get('low')>+data.get('high'))return $('#error').textContent='Check the rep range.';
    for(const k of ['sets','low','high','step'])e[k]=+data.get(k);
    persistTraining();render();routineOpen(i,j);
  });
}
function routineExercise(i,j){
  modal('Add permanent exercise',`<label>Exercise<input name="name" required maxlength="80"></label>
    <label>Muscle<select name="group">${muscles.map((m,n)=>'<option value="'+n+'">'+m+'</option>').join('')}</select></label>
    <div class="fields"><label>Sets${number('sets',3,1,10)}</label><label>Min reps${number('low',8,1,999)}</label><label>Max reps${number('high',10,1,999)}</label></div>
    <label>Starting kg${number('load',0,0,2000,.01)}</label><label>Step kg${number('step',1,.01,50,.01)}</label>${submit('Save exercise')}`,data=>{
      const name=data.get('name').trim(),low=+data.get('low'),high=+data.get('high');
      if(!name||low>high)return $('#error').textContent='Check exercise name and rep range.';
      state.routines[i].days[j].lifts.push({name,muscle:+data.get('group'),low,high,sets:+data.get('sets'),step:+data.get('step'),kg:+data.get('load'),logs:[]});
      persistTraining();render();routineOpen(i,j);
    });
}
