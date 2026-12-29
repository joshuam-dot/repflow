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
function previewAccessoryGroup(group){
  modal('Review group',`<h3>${esc(group.name)} · ${split()}-day plan</h3>
    <div class="fields"><label>Training day<select name="dest">${plans[split()].map((_,d)=>`<option value="${d}" ${d===day()?'selected':''}>${nameOfDay(d)}</option>`).join('')}</select></label>
    <label>Repeat from<select name="from">${[week(),week()+1].map(w=>`<option value="${w}">Week ${w}</option>`).join('')}</select></label></div>
    <p>Weekly until retired. Set an optional starting weight per exercise or enter it at the gym. Each starts with handbook progression and an empty history.</p>
    ${group.items.map((e,i)=>`<div class="plan-item"><b>${esc(e.name)}</b><p>${e.sets} × ${range(e)} · ${e.step} kg step</p>
      <p data-conflict="${i}"></p><label>Attach to<select name="slot${i}"></select></label>
      <label>Starting kg · optional<input type="number" name="kg${i}" min="0" max="2000" step="0.01" inputmode="decimal" placeholder="Log later"></label></div>`).join('')}
    <p class="tip" id="group-total"></p>${submit('Add weekly accessories')}`,f=>{
    const w=+f.get('from'),d=+f.get('dest'),prefix=split()+'-'+d+'-';
    const parents=session(d,w).filter(e=>!e.from),items=[];
    let stamp=Date.now();
    for(const [i,e] of group.items.entries()){
      const slot=f.get('slot'+i),kg=f.get('kg'+i);
      if(!slot)continue;
      if(!parents.some(x=>x.slot===slot)||groupOverlap(e,prefix,w))return $('#error').textContent='Schedule changed. Reopen the group to review it.';
      let id;
      do{id=slot+'-a'+stamp++;}while(state.accessories.some(x=>x.id===id)||state.history.some(x=>x.id===id));
      items.push({...e,id,slot,from:w,...(kg!==''&&kg!=null?{startKg:+kg}:{})});
    }
    if(!items.length)return $('#error').textContent='Choose a new accessory.';
    const before=structuredClone(state);
    state.accessories.push(...items);
    save(items.length+' added · '+nameOfDay(d)+' from W'+w,before);
  });
  function groupOverlap(e,prefix,w){
    return state.accessories.some(a=>a.slot.startsWith(prefix)&&(!a.until||a.until>Math.max(a.from,w))&&accessoryKey(a.name)===accessoryKey(e.name));
  }
  const form=dialog.querySelector('form'),fields=form.elements;
  function totals(){
    let count=0,sets=0;
    group.items.forEach((e,i)=>{
      const slot=fields['slot'+i],enabled=!slot.disabled&&slot.value!=='';
      fields['kg'+i].disabled=!enabled;
      if(enabled){count++;sets+=e.sets;}
    });
    $('#group-total').textContent=count+' exercises · '+sets+' weekly sets · '+nameOfDay(+fields.dest.value)+' from W'+fields.from.value;
    form.querySelector('[type=submit]').disabled=!count;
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
  const w=started?week()+1:week();
  const base=session(+e.id[2],w).find(x=>x.id===e.id)||e;
  modal('Schedule & prescription',`<h3>${esc(e.name)}</h3><p>Effective week ${w}. Earlier results and saved sets keep their original prescription.</p>
    <div class="fields"><label>Sets${number('sets',base.sets,1,10)}</label><label>Min reps${number('low',base.low,1,999)}</label><label>Max reps${number('high',base.high,1,999)}</label></div>
    <label>Step (kg)${number('step',base.step,.01,50,.01)}</label>
    <label>Pause for weeks · 0 to keep active${number('pause',0,0,520)}</label>
    <p class="hint">Paused lifts return automatically. Existing results remain visible.</p>${submit('Save changes')}`,data=>{
      const low=+data.get('low'),high=+data.get('high');
      if(high<low)return $('#error').textContent='Check the rep range.';
      if(Object.keys(state.drafts||{}).some(k=>k.startsWith(e.id+'@')&&+k.split('@')[1]>=w))return $('#error').textContent='Finish your saved sets in later weeks before changing the plan.';
      const before=structuredClone(state);
      const patch={id:e.id,w,low,high,sets:+data.get('sets'),pause:+data.get('pause'),step:+data.get('step')};
      state.revisions=(state.revisions||[]).filter(x=>x.id!==e.id||x.w!==w).concat(patch);
      if(!session(+e.id[2],w).some(x=>!x.from)){state=before;return $('#error').textContent='Keep at least one main exercise active, or schedule a break instead.';}
      save('Updated from week '+w,before);
    });
}
function pausedLifts(){
  const active=(state.revisions||[]).filter(x=>x.id.startsWith(split()+'-')&&x.pause&&x.w+x.pause>week());
  return active.length?btn('pauses','Review paused lifts · '+active.length,'secondary wide'):'';
}
function managePauses(){
  const list=state.revisions.filter(x=>x.id.startsWith(split()+'-')&&x.pause&&x.w+x.pause>week());
  modal('Paused exercises',list.map((x,i)=>{
    const e=workout({...state,revisions:[]},+x.id[2],x.w).find(y=>y.id===x.id);
    return `<p>${esc(e?.name||x.id)} · W${x.w}–${x.w+x.pause-1}</p>${btn('resume-lift:'+i,'End pause','secondary wide')}`;
  }).join(''));
  list.forEach((x,i)=>$('[data-action="resume-lift:'+i+'"]').onclick=()=>{x.pause=Math.max(0,week()-x.w);save('Pause updated');});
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
      for(const slot of slots){
        const id=slot+'-a'+Date.now();
        const {name,muscle,low,high,sets,step}=planned;
        const item={id,slot,name,muscle,low,high,sets,step,from:w};
        if(seed)item.startKg=base.kg;
        state.accessories.push(item);state.steps[id]=step;
        if(data.has('share')){
          state.links??={};state.links[e.id]=linked||e.id;state.links[id]=linked||e.id;
        }else if(seed)(state.seeds??={})[id]={kg:base.kg,n:base.reps,w};
        for(const k of ['moveKeys','training','fine','gymSpecific','learnLift','pairEntry'])
          if(prefs[k]?.[e.id]!=null)prefs[k][id]=structuredClone(prefs[k][e.id]);
        for(const profile of prefs.profiles)for(const k of ['gear','seats'])
          if(profile[k]?.[e.id]!=null)profile[k][id]=structuredClone(profile[k][e.id]);
      }
      if(data.get('op')==='move')state.accessories.find(x=>x.id===e.id).until=w;
      storePrefs();save('Accessory schedule saved',before);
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
