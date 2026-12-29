'use strict';
const cardioTypes=['Run','Walk','Cycle','Row','Treadmill run','Treadmill walk','Mobility','Stretch'];
// Timed efforts are measured in seconds. Keep them separate from rep-based lifts.
function cleanTimedExercises(items){
  const ids=new Set(),int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
  const load=v=>Number.isFinite(v)&&v>=0&&v<=2000;
  const check=ok=>{if(!ok)throw Error('Invalid timed exercise');};
  check(Array.isArray(items));
  return items.map(({id,name,split,day,from,until,sets,seconds,kg,log})=>{
    check(int(id,1,Number.MAX_SAFE_INTEGER)&&!ids.has(id)&&typeof name==='string'&&name.trim()&&name.length<=60);
    ids.add(id);
    check([3,6].includes(split)&&int(day,0,split-1)&&int(from,1,1000000)&&(until==null||int(until,from,1000001)));
    check(int(sets,1,10)&&int(seconds,1,86400)&&load(kg)&&Array.isArray(log));
    const counts=new Map();
    return {id,name:name.trim(),split,day,from,until,sets,seconds,kg,log:log.map(({w,time,seconds,kg})=>{
      check(int(w,from,(until??1000001)-1)&&int(seconds,1,86400)&&load(kg)&&int(time,1,8640000000000000));
      counts.set(w,1+(counts.get(w)||0));check(counts.get(w)<=sets);
      return {w,time,seconds,kg};
    })};
  });
}
function timedToday(d=day(),w=week()){
  return (state.timedExercises||[]).filter(x=>x.split===split()&&x.day===d&&x.from<=w&&(!x.until||w<x.until));
}
function timedClock(slot,n){
  try{
    const cached=JSON.parse(sessionStorage.getItem(slot));
    if(cached?.n===n&&Number.isSafeInteger(cached.start)&&cached.start>=0&&cached.start<=Date.now()&&Number.isSafeInteger(cached.elapsed)&&cached.elapsed>=0)return cached;
  }catch{}
  return {start:0,elapsed:0};
}
function timedStatus(x,saved){
  const {start,elapsed}=timedClock('repflow.timed.'+x.id+'@'+week(),saved.length);
  if(start)return 'Running';
  if(elapsed)return 'Paused';
  if(saved.length===x.sets)return 'Done';
  return saved.length?'Next set':'Start';
}
function timedRows(){
  return timedToday().map(x=>{
    const saved=x.log.filter(r=>r.w===week()),total=saved.reduce((n,r)=>n+r.seconds,0);
    return btn('timed-set:'+x.id,'<span><b>'+esc(x.name)+'</b><small>'+saved.length+' / '+x.sets+' sets · '+x.seconds+'s target'+(x.kg?' · '+weightText(x.kg):'')+(total?'<br>'+clockFormat(total*1000)+' logged':'')+'</small></span><b>'+timedStatus(x,saved)+'</b>','timed-row');
  }).join('');
}
function timedHome(){
  const rows=timedRows(),list=(state.timedExercises||[]).filter(x=>x.split===split()&&x.day===day());
  modal('Timed exercises',`<p class="kicker">${esc(nameOfDay(day()))} · Week ${week()} · ${split()} days</p>
    ${rows||'<p>Add a hold or carry to this training day. Timed sets have their own history and do not affect lift targets.</p>'}
    ${btn('new-timed','Add timed exercise','primary wide')}
    ${list.some(x=>x.log.length)?'<h3 class="spaced">History for this day</h3>'+list.filter(x=>x.log.length).map(x=>'<details class="checklist"><summary>'+esc(x.name)+' · '+x.log.length+' sets</summary>'+timedHistory(x)+'</details>').join(''):''}
    <p class="hint">Saved sets are included in workout backups. Running stopwatches stay in this tab.</p>${btn('intervals','Interval timer','secondary wide')}`);
}
function timedHistory(x){
  const weeks=[...new Set(x.log.map(r=>r.w))].sort((a,b)=>b-a);
  return weeks.map(w=>'<p>W'+w+' · '+x.log.filter(r=>r.w===w).map(r=>r.seconds+'s'+(r.kg?' at '+weightText(r.kg):'')).join(' / ')+'</p>').join('');
}
function newTimed(){
  modal('Add timed exercise',`<label>Exercise name<input name="title" required maxlength="60" placeholder="Plank, dead hang or carry"></label>
    <div class="fields"><label>Sets${number('sets',3,1,10)}</label><label>Target seconds${number('seconds',30,1,86400)}</label></div>
    <label>Total added weight (${unit()})${number('load',0,0,displayLoad(2000),.01)}</label>
    <p class="hint">Use 0 for bodyweight. Repeats on ${esc(nameOfDay(day()))} from week ${week()} of your ${split()}-day plan.</p>
    <label class="checkbox"><input type="checkbox" name="once">This workout only</label>${submit('Add to workout')}`,f=>{
    const name=f.get('title').trim(),w=week(),until=f.has('once')?w+1:undefined;
    if(!name)return $('#error').textContent='Enter an exercise name.';
    const list=state.timedExercises||[];
    if(list.some(x=>x.split===split()&&x.day===day()&&accessoryKey(x.name)===accessoryKey(name)&&Math.max(w,x.from)<Math.min(until??Infinity,x.until??Infinity)))
      return $('#error').textContent='Already scheduled on this day. Use the existing timer or give this variation a distinct name.';
    const before=structuredClone(state);
    let id=Date.now();while(list.some(x=>x.id===id))id++;
    (state.timedExercises??=[]).push({id,name,split:split(),day:day(),from:w,until,sets:+f.get('sets'),seconds:+f.get('seconds'),kg:inputLoad(+f.get('load')),log:[]});
    save('Timed exercise added',before);
    $('.timed-work [data-action="timed-set:'+id+'"]')?.scrollIntoView({block:'nearest'});
  });
}
function timedSet(id,editing=-1){
  const x=timedToday().find(x=>x.id===id);
  if(!x)return timedHome();
  const w=week(),saved=x.log.filter(r=>r.w===w),old=saved[editing];
  const complete=saved.length>=x.sets,canTime=!old&&!complete;
  const lastWeek=x.log.reduce((n,r)=>r.w<w?Math.max(n,r.w):n,0);
  const best=x.log.filter(r=>r.w<=w&&r.kg===x.kg).reduce((n,r)=>Math.max(n,r.seconds),0);
  const slot='repflow.timed.'+id+'@'+w;
  let {start,elapsed}=canTime?timedClock(slot,saved.length):{start:0,elapsed:0};
  const pending=old||canTime;
  const title=old?'Edit set '+(editing+1):complete?'Completed':'Set '+(saved.length+1)+' of '+x.sets;
  modal(x.name,`<div class="timed-heading"><b>${title}</b><span>Target · ${x.seconds}s</span></div>
    ${canTime?`<div class="timed-face"><strong id="timed-clock" role="timer"></strong><progress id="timed-progress" max="${x.seconds}" value="0"></progress>
      <div>${btn('timed-run','Start','primary')}${btn('timed-reset','Reset','secondary')}</div></div>
      <p class="hint">Pause to review or enter seconds manually. The clock keeps running in this tab until paused. Nothing is logged automatically.</p>`:''}
    ${pending?`<div class="fields"><label>Actual seconds${number('seconds',old?.seconds??'',1,86400)}</label><label>Total added ${unit()}${number('load',displayLoad(old?.kg??saved.at(-1)?.kg??x.kg),0,displayLoad(2000),.01)}</label></div>
      ${submit(old?'Save correction':'Save timed set')}`:''}
    ${old?btn('timed-set:'+id,'Cancel edit','textbutton wide'):saved.map((r,i)=>btn('edit-time:'+i,'Set '+(i+1)+' · '+r.seconds+'s · '+weightText(r.kg)+' · Edit','secondary wide')).join('')}
    ${lastWeek?'<p>Last time · W'+lastWeek+' · '+x.log.filter(r=>r.w===lastWeek).map(r=>r.seconds+'s'+(r.kg?' at '+weightText(r.kg):'')).join(' / ')+'</p>':''}
    ${best?'<p>Best at '+weightText(x.kg)+' · '+best+'s</p>':''}
    ${btn('timed-home','Timed exercises & history','textbutton wide')}
    ${!old&&!x.until?btn('retire-timed','Stop repeating','textbutton wide'):''}`,f=>{
    if(!pending||start||!currentStorage([key]))return;
    const before=structuredClone(state),seconds=+f.get('seconds'),kg=inputLoad(+f.get('load'));
    if(old)Object.assign(old,{seconds,kg});
    else{
      const date=prefs.logDates?.[clockId()];
      x.log.push({w,seconds,kg,time:date&&date<=dateKey()?+localDay(date):Date.now()});
      try{sessionStorage.removeItem(slot)}catch{}
    }
    save(old?'Timed set corrected':'Set '+(saved.length+1)+' saved · '+seconds+'s',before);
    $('.timed-work [data-action="timed-set:'+id+'"]')?.scrollIntoView({block:'nearest'});
  });
  if(!old)saved.forEach((r,i)=>$('[data-action="edit-time:'+i+'"]').onclick=()=>timedSet(id,i));
  const retire=$('[data-action=retire-timed]');
  if(retire)retire.onclick=()=>{
    const end=w+Number(saved.length>0);
    if(x.log.some(r=>r.w>=end))return $('#error').textContent='Later weeks have saved sets. Stop repeating after the last logged week.';
    if(!confirm('Remove '+x.name+' from week '+end+' onward? Saved sets stay in history.'))return;
    const before=structuredClone(state);x.until=end;
    try{sessionStorage.removeItem(slot)}catch{}
    save('Timed exercise retired',before);
  };
  if(!canTime)return;
  const face=$('#timed-clock'),bar=$('#timed-progress'),run=$('[data-action=timed-run]');
  const input=$('#dialog [name=seconds]'),saveButton=$('#dialog [type=submit]');
  const time=()=>Math.max(0,elapsed+(start?Date.now()-start:0));
  function paint(){
    const ms=time();
    face.textContent=clockFormat(ms);bar.value=ms/1000;
    face.classList.toggle('met',ms>=x.seconds*1000);
  }
  function sync(){
    input.disabled=saveButton.disabled=!!start;
    run.textContent=start?'Pause':elapsed?'Resume':'Start';
    input.value=!start&&elapsed?Math.floor(elapsed/1000):'';
    paint();
  }
  function update(){
    try{if(start||elapsed)sessionStorage.setItem(slot,JSON.stringify({n:saved.length,start,elapsed}));else sessionStorage.removeItem(slot)}catch{}
    const badge=$('.timed-work [data-action="timed-set:'+id+'"]>b');
    if(badge)badge.textContent=timedStatus(x,saved);
    sync();
  }
  run.onclick=()=>{if(start){elapsed=time();start=0;}else start=Date.now();update();};
  $('[data-action=timed-reset]').onclick=()=>{start=elapsed=0;update();};
  sync();
  const timer=setInterval(()=>{
    if(!face.isConnected||!dialog.open)return clearInterval(timer);
    if(start)paint();
  },250);
}
function stepWeek(date,value=prefs.walkSteps?.[date]){
  const start=monday(date),end=dateKey();
  let total=0,recorded=0,days=0;
  for(let n=0;n<7;n++){
    const d=shiftDate(start,n);
    if(d>end)break;
    days++;
    const count=d===date?value:prefs.walkSteps?.[d];
    if(Number.isFinite(count)){recorded++;total+=count;}
  }
  return {start,total,recorded,days};
}
function cardioHome(){
  const rows=prefs.activities||[],today=dateKey(),start=monday(today),goals=prefs.cardioGoals||{};
  const weekRows=rows.filter(x=>!x.planned&&x.date>=start&&x.date<=today&&cardioTypes.indexOf(x.type)<6);
  const {total,recorded,days}=stepWeek(today);
  const steps=recorded?total:'—';
  const sum=k=>round(weekRows.reduce((a,x)=>a+x[k],0));
  const sorted=rows.map((x,i)=>({...x,i})).sort((a,b)=>b.date.localeCompare(a.date));
  modal('Cardio & steps',`<p class="kicker">Week of ${dayLabel(start)}</p>
    <div class="three-stats cardio-stats">${[['min',sum('minutes'),'minutes'],['km',sum('km'),'km'],['steps',steps,'steps']].map(([title,value,k])=>'<div><b>'+value+'</b><small>'+title+(goals[k]?' / '+Number(goals[k]):'')+'</small></div>').join('')}</div>
    <p class="hint" id="step-coverage">Steps recorded on ${recorded} of ${days} ${days===1?'day':'days'} this week${recorded?' · '+Math.round(total/recorded).toLocaleString('en-GB')+' per recorded day':''}</p>
    <div class="feature-grid">${btn('activity-add','Log or plan','toolbtn')}${btn('walk-goals','Steps & goals','toolbtn')}${btn('intervals','Interval timer','toolbtn')}${btn('recovery-day','Recovery day','toolbtn')}</div>
    ${btn('health-import','Samsung Health · steps & sleep','secondary wide')}<h3 class="spaced">Trends</h3><div class="fields"><label>Activity<select id="sport">${cardioTypes.map(t=>'<option>'+t+'</option>').join('')}</select></label>
    <label>Metric<select id="metric"><option>Distance</option><option>Duration</option><option>Pace</option></select></label></div>
    <div id="activity-plot"></div><div id="run-records"></div>
    <h3 class="spaced">Schedule & history</h3>${sorted.map(x=>btn('sport-edit:'+x.i,esc(x.date)+' · '+esc(x.type)+' · '+Number(x.minutes)+' min · '+Number(x.km)+' km'+(x.planned?' · planned':''),'secondary wide')).join('')||'<p>No activities logged.</p>'}
    ${btn('future','Training calendar','textbutton wide')}`);
  const draw=()=>{
    const type=$('#sport').value,metric=$('#metric').selectedIndex;
    const matches=sorted.filter(x=>x.type===type&&!x.planned).reverse();
    const points=matches.filter(x=>!metric||metric===1||x.km).map(x=>({date:x.date,v:[x.km,x.minutes,x.minutes/x.km][metric]}));
    plot($('#activity-plot'),points,['km','min','min/km'][metric]);
    const timed=matches.filter(x=>x.km&&x.minutes);
    $('#run-records').textContent=timed.length?'Longest · '+Math.max(...timed.map(x=>x.km))+' km · Fastest average · '+round(Math.min(...timed.map(x=>x.minutes/x.km)))+' min/km':'Log a distance and time to see records.';
  };
  $('#sport').onchange=$('#metric').onchange=draw;draw();
  $('[data-action=activity-add]').onclick=()=>editActivity();
  sorted.forEach(x=>$('[data-action="sport-edit:'+x.i+'"]').onclick=()=>editActivity(x.i));
  $('[data-action=walk-goals]').onclick=()=>editSteps(today);
}
function editSteps(initial,calendar=false){
  const goals={...prefs.cardioGoals},metrics=['minutes','km','steps'];
  const back=()=>calendar?recoveryCalendar(initial):cardioHome();
  const saved=d=>Number.isFinite(prefs.walkSteps?.[d])?prefs.walkSteps[d]:null;
  const fmt=n=>n.toLocaleString('en-GB');
  let date=initial,old=saved(date);
  modal(calendar?'Daily steps':'Steps & weekly goals',`
    ${calendar?'<h3>'+esc(dayLabel(initial))+' · '+esc(initial)+'</h3>':
      '<label>Date<input type="date" name="date" max="'+dateKey()+'" value="'+esc(initial)+'" required></label>'}
    <label>Daily step count<input name="count" type="number" inputmode="numeric" min="0" max="200000" step="1" placeholder="No reading"></label>
    <p class="hint">Leave blank to keep the current reading. Enter 0 to record a zero-step day.</p>
    <label class="checkbox" id="clear-count" hidden><input type="checkbox" name="clearCount"> Remove the saved count for this date</label>
    <p id="step-preview" role="status" class="tip"></p>
    ${calendar?'':'<h3>Weekly goals · 0 disables</h3><div class="fields cardio-goals">'+metrics.map(k=>'<label>'+k+number(k,Number(goals[k]||0),0,2000000,k==='km'?.01:1)+'</label>').join('')+'</div>'}
    ${submit('Save steps')}${btn('step-back',calendar?'Back to calendar':'Back to cardio','textbutton wide')}`,async data=>{
      if(!form.isConnected||!dialog.open||form.inert||$('#privacy-screen'))return;
      if(!date||date>dateKey()||!calendar&&data.get('date')!==date)return $('#error').textContent='Check the date.';
      if($('#rf-conflict')||!currentStorage([coachKey])||saved(date)!==old||
        !calendar&&metrics.some(k=>goals[k]!==prefs.cardioGoals?.[k]))
        return $('#error').textContent='Your readings or goals changed. Reopen steps to review them.';
      const value=reading(),changes={};
      if(value!==old){
        const counts={...prefs.walkSteps};
        if(value==null)delete counts[date];else counts[date]=value;
        changes.walkSteps=counts;
        changes.healthRevision=Date.now();
      }
      if(!calendar&&metrics.some(k=>+data.get(k)!==Number(goals[k]||0)))
        changes.cardioGoals=Object.fromEntries(metrics.map(k=>[k,+data.get(k)]));
      if(!Object.keys(changes).length)return back();
      form.inert=true;
      try{
        const text=JSON.stringify({...prefs,...changes});
        if(shieldActive())await queueDevice([[coachKey,text]]);else updateStored(coachKey,text);
      }catch{
        form.inert=false;
        if(form.isConnected)$('#error').textContent='Could not save. Check storage and any other Repflow windows.';
        return;
      }
      Object.assign(prefs,changes);
      render();
      if(form.isConnected&&dialog.open&&!$('#privacy-screen'))back();
    });
  const form=dialog.querySelector('form'),fields=form.elements,button=form.querySelector('[type=submit]');
  const reading=()=>fields.clearCount.checked?null:fields.count.value===''?old:+fields.count.value;
  function preview(){
    fields.count.disabled=fields.clearCount.checked;
    const value=reading(),tip=$('#step-preview');
    if(!date||!fields.count.validity.valid){
      button.disabled=true;tip.textContent=date?'Enter a whole number from 0 to 200,000.':'Choose a date through today.';return;
    }
    const change=value!==old,removing=change&&value==null;
    const action=removing?'Remove '+fmt(old)+' steps':change?(old==null?'Record '+fmt(value)+' steps':fmt(old)+' → '+fmt(value)+' steps'):
      old==null?'No reading saved':fmt(old)+' steps saved';
    const {start,total,recorded,days}=stepWeek(date,value);
    tip.textContent=action;
    tip.append(document.createElement('br'),'Week of '+dayLabel(start)+' · '+(recorded?fmt(total)+' steps on '+recorded+' of '+days+(days===1?' day':' days'):'No entries yet'));
    button.disabled=calendar&&!change;
    button.textContent=removing?'Remove saved count':calendar?'Save steps':change?'Save goals & steps':'Save goals';
  }
  function loadDate(){
    date=calendar?initial:fields.date.validity.valid?fields.date.value:'';
    old=saved(date);
    fields.count.value=old??'';
    fields.clearCount.checked=false;
    $('#clear-count').hidden=old==null;
    preview();
  }
  if(!calendar)fields.date.oninput=loadDate;
  fields.count.oninput=fields.clearCount.onchange=preview;
  form.querySelector('[data-action=step-back]').onclick=back;
  loadDate();
}
function editActivity(i){
  const x=prefs.activities?.[i]||{};
  modal('Activity',`<label>Type<select name="sport">${cardioTypes.map(t=>'<option '+(x.type===t?'selected':'')+'>'+t+'</option>').join('')}</select></label>
    <label>Date<input name="date" type="date" value="${esc(x.date||dateKey())}" required></label>
    <div class="fields"><label>Minutes${number('minutes',Number(x.minutes||20),.01,1440,.01)}</label><label>Distance (km)${number('km',Number(x.km||0),0,2000,.01)}</label></div>
    <div class="fields" id="tread-fields"><label>Speed (km/h)${number('speed',Number(x.speed||0),0,100,.01)}</label><label>Incline (%)${number('incline',Number(x.incline||0),-30,60,.01)}</label></div>
    <label class="checkbox"><input name="planned" type="checkbox" ${x.planned?'checked':''}> Planned · untick to complete</label>
    ${submit('Save activity')}${x.type?btn('delete-activity','Remove activity','danger wide'):''}`,data=>{
      const type=data.get('sport'),tread=type.startsWith('Treadmill'),date=data.get('date');
      const item={date,type,minutes:+data.get('minutes'),km:+data.get('km'),planned:data.has('planned')||date>dateKey(),speed:tread?+data.get('speed'):0,incline:tread?+data.get('incline'):0};
      if(x.type)prefs.activities[i]=item;else (prefs.activities??=[]).push(item);
      storePrefs();cardioHome();
    });
  const type=$('#dialog [name=sport]');type.onchange=()=>$('#tread-fields').hidden=!type.value.startsWith('Treadmill');type.onchange();
  if(x.type)$('[data-action=delete-activity]').onclick=()=>{if(confirm('Delete activity?')){prefs.activities.splice(i,1);storePrefs();cardioHome();}};
}
function intervals(){
  modal('Interval timer',`<div class="fields"><label>Work (s)${number('work',30,1,3600)}</label><label>Rest (s)${number('rest',30,0,3600)}</label><label>Rounds${number('rounds',8,1,100)}</label></div>
    <p>Keep this screen open. Closing the timer ends the intervals.</p>${submit('Start intervals')}`,data=>{
    const work=+data.get('work'),rest=+data.get('rest'),rounds=+data.get('rounds'),cycle=work+rest;
    const total=cycle*rounds-rest;
    let start=Date.now(),pause=0,last='';
    modal('Intervals',`<div class="interval-face"><h3 id="phase"></h3><strong id="interval-face"></strong></div>${btn('interval-pause','Pause','secondary wide')}${btn('cardio','Back to cardio','textbutton wide')}`);
    const face=$('#interval-face'),button=$('[data-action=interval-pause]');
    button.onclick=()=>{if(pause){start+=Date.now()-pause;pause=0;}else pause=Date.now();button.textContent=pause?'Resume':'Pause';};
    const timer=setInterval(()=>{
      if(!dialog.open||!face.isConnected)return clearInterval(timer);
      const elapsed=Math.floor(((pause||Date.now())-start)/1000),pos=elapsed%cycle;
      const title=elapsed>=total?'Complete':(pos<work?'Work':'Rest')+' · '+(1+Math.floor(elapsed/cycle))+' / '+rounds;
      if(last&&title!==last)alertRest();last=title;
      $('#phase').textContent=title;
      face.textContent=(elapsed>=total?0:(pos<work?work:cycle)-pos)+' s';
      if(elapsed>=total){clearInterval(timer);button.hidden=true;}
    },150);
  });
}
function recoveryDay(){
  const list=prefs.mobility||[],today=dateKey();
  modal('Recovery day',`<p>${dayLabel(today)} · ${list.filter(x=>x.done===today).length}/${list.length} completed</p>
    ${list.map((x,i)=>'<div class="plan-item"><b>'+esc(x.name)+'</b><p>'+esc(x.type)+' · '+Number(x.minutes)+' min</p><div class="line">'+btn('done-routine:'+i,x.done===today?'✓ Done':'Mark done','toolbtn','',x.done===today)+btn('del-routine:'+i,'Remove','textbutton')+'</div></div>').join('')||'<p>Build a repeatable list of your own stretches and mobility drills.</p>'}
    <label>Routine / movement<input name="name" maxlength="70" required></label><div class="fields"><label>Type<select name="type"><option>Mobility</option><option>Stretch</option></select></label><label>Minutes${number('minutes',5,1,240)}</label></div>
    ${submit('Add to routine')}${btn('intervals','Interval timer','secondary wide')}${btn('cardio','Activity log','secondary wide')}`,data=>{
    const name=data.get('name').trim();if(!name)return;
    (prefs.mobility??=[]).push({name,type:data.get('type'),minutes:+data.get('minutes')});storePrefs();recoveryDay();
  });
  list.forEach((x,i)=>{
    $('[data-action="done-routine:'+i+'"]').onclick=()=>{
      x.done=today;(prefs.activities??=[]).push({type:x.type,name:x.name,minutes:x.minutes,km:0,date:today});storePrefs();recoveryDay();
    };
    $('[data-action="del-routine:'+i+'"]').onclick=()=>{list.splice(i,1);storePrefs();recoveryDay();};
  });
}
