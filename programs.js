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
    <p class="hint">Linked lifts use the latest earlier result in program order. Each keeps its own log. Independent copies start with the current recommendation.</p>
    ${submit('Update accessories')}${linked?btn('unlink','Stop sharing on this lift','secondary wide'):''}`,data=>{
      const slots=plans[split()].map((_,d)=>data.get('day'+d)).filter(Boolean);
      const out=m=>$('#error').textContent=m;
      if(!slots.length)return out('Choose a destination.');
      if(slots.some(s=>state.accessories.some(x=>x.slot===s&&x.name.toLowerCase()===e.name.toLowerCase()&&(!x.until||x.until>w))))return out('That attachment already has this accessory.');
      if(data.get('op')==='move'&&(state.history.some(r=>r.id===e.id&&r.week>=w)||Object.keys(state.drafts||{}).some(k=>k.startsWith(e.id+'@')&&+k.split('@')[1]>=w)))return out('A later week has logged sets. Use Copy to keep them.');
      const before=structuredClone(state),base=targetFor(e,records(state,e.id,w).previous,w);
      for(const slot of slots){
        const id=slot+'-a'+Date.now();
        const item={id,slot,name:e.name,muscle:e.muscle,low:e.low,high:e.high,sets:e.sets,step:e.step,from:w};
        if(base&&!base.manual)item.startKg=base.kg;
        state.accessories.push(item);state.steps[id]=e.step;
        if(data.has('share')){
          state.links??={};state.links[e.id]=linked||e.id;state.links[id]=linked||e.id;
        }else if(base&&!base.manual)(state.seeds??={})[id]={kg:base.kg,n:base.reps,w};
        if(prefs.moveKeys?.[e.id])prefs.moveKeys[id]=prefs.moveKeys[e.id];
        if(prefs.training?.[e.id])prefs.training[id]=structuredClone(prefs.training[e.id]);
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
