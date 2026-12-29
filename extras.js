'use strict';
function programTools(){
  return '<div class="analysis-links">'+btn('routines','Custom programs','toolbtn')+btn('carry','Carry over lifts','toolbtn')+btn('future','Calendar & breaks','toolbtn')+pausedLifts()+'</div>';
}
function toolSections(){
  return [
    ['Quick access',toolRows],
    ['Today',[['today-panel','calendar-days','Daily briefing'],['health-import','activity','Samsung Health'],['workout-menu','dumbbell','Workout setup'],['home-layout','layers','Home layout'],['patterns','clock-3','Recovery patterns'],['performance','trending-up','Performance'],['stockroom','book-open','Food & stock'],['migration','history','Phone transfer']]],
    ['Training',[['week-preview','calendar-days','Next week preview'],['compare-sets','trending-up','Compare sets'],['training-prefs','timer','Gym controls'],['routines','layers','Custom programs'],['future','calendar-days','Calendar & breaks'],['pauses','calendar-days','Paused exercises'],['load-tool','weight','Adjustable weights'],['busy','repeat-2','Equipment in use'],['library','book-open','Exercise library']]],
    ['Activity & food',[['cardio','activity','Cardio & steps'],['intervals','timer','Intervals'],['recovery-day','clock-3','Recovery day'],['food-tools','book-open','Meal planning']]],
    ['Your progress',[['growth','target','Muscle dashboard'],['journey','trophy','My journey'],['history-search','history','Search & notebook'],['check-data','circle-check','Data checks']]]];
}
const toolAliases={
  pauses:'pause resume cancel return schedule accessory lifts',
  'week-preview':'forecast next weeks plan weights lifts sets reps training targets upcoming days',
  'app-status':'update check offline files download app status version repair',
  'dry-run':'recovery test check verify encrypted file backup',
  'verify-json':'test check backup workout file',
  'compare-days':'recovery compare lifting training days sleep energy steps soreness',
  'compare-splits':'compare split programs three six 3 6 day days performance progress exercises',
  'compare-blocks':'compare blocks review weeks performance volume working sets exercises',
  'past-accessories':'retired accessory return bring back restore once recurring',
  'upcoming-accessories':'new upcoming accessory starting weight load scheduled future next week recurring reschedule postpone defer change start',
  'compare-sets':'compare same weight sets reps history previous matches',
  'gym-desk':'measure rest tracking finish time partner swipe notifications',
  'measured-history':'recorded rest times between sets',
  'timed-home':'planks holds carries stopwatch hangs seconds',
  'accessory-groups':'accessories templates recurring reusable groups',
  'accessory-lab':'accessory lifts muscles',
  'progression-list':'gradual progression overload micro progression assistance weights targets rep bank handbook',
  'recovery-calendar':'sleep steps heart rate energy activity edit count daily',
  cardio:'walk steps count weekly goals activity distance',
  'screen-layout':'simple standard advanced custom tabs navigation',
  'layout-plus':'pins theme light dark',
  'health-import':'samsung health connect sleep steps',
  'vault':'cloud backup restore security passphrase',
  'training-prefs':'units kg pounds lb lbs',
  'transfer':'backup migration export import',
  'release':'whats new updates changes guide missed reps switch lift copy set fill blank weights',
  'busy':'busy equipment occupied reorder queue',
  'plates':'plate calculator barbell',
  'timer':'rest countdown',
  'history-search':'notes diary'
};
function toolDirectory(){
  const tools=[...toolSections().flatMap(([,links])=>links),...extraPins,
    ...(window.repflowAppStatus?[['app-status','download','Updates & offline files']]:[]),
    ['screen-layout','layers','Choose layout'],['release','zap','What’s new'],
    ['dry-run','circle-check','Test encrypted backup'],['verify-json','history','Verify workout JSON'],
    ['settings','settings','Settings'],
    ['privacy','circle-check','Privacy PIN'],['coaching','dumbbell','Coaching & equipment'],
    ['schedule-setup','calendar-days','Schedule & reminders'],['transfer','history','Encrypted transfer'],
    ['profile','activity','Appearance and profile'],...navRows.filter(([a])=>a!=='hub')];
  return [...new Map(tools.map(row=>[row[0],row])).values()];
}
function toolWords(text){
  return text.toLowerCase().replace(/[’']/g,'').replace(/[-&·]+/g,' ').trim().split(/\s+/).filter(Boolean);
}
function matchingTools(tools,words){
  const exact=[],partial=[];
  for(const row of tools){
    const [action,,title]=row,terms=toolWords(title+' '+(toolAliases[action]||''));
    if(words.every(w=>terms.includes(w)))exact.push(row);
    else if(words.every(w=>terms.some(t=>t.includes(w))))partial.push(row);
  }
  // A query like "rest" should not surface restore controls.
  return exact.length?exact:partial;
}
function workoutMatches(list){
  const entries=localList(entryKey,{}),later=prefs.later?.[clockId()]||[];
  return queueIndices(list).map(i=>{
    const e=list[i],done=!!records(state,e.id,week()).current;
    const n=draftSets(state,e,week()).length,pending=pendingInputs(e,i,entries).length;
    const deferred=!done&&later.includes(e.id);
    const status=[done?'Logged':n?n+' of '+e.sets+' sets saved':'To do',pending?'Unsubmitted':'',deferred?'Later':'',e.from?'Accessory':''].filter(Boolean);
    const terms=[e.name,...status,done?'completed finished':'remaining unfinished',n||pending?'draft drafts resume':'',deferred?'busy deferred':'',e.from?'accessories':''];
    return {i,words:toolWords(terms.join(' ')),label:status.join(' · '),draft:!!(n||pending),later:deferred,logged:done};
  });
}
function openWorkoutCard(i){
  if(page!=='workout')changePage('workout');else dialog.close();
  const panel=$('.lift[data-index="'+i+'"] .set-grid');
  if(!panel)return;
  panel.open=true;
  const summary=panel.querySelector('summary');
  summary.focus({preventScroll:true});
  summary.scrollIntoView({block:'center'});
}
function toolsHub(liftsOnly=false){
  const visible=new Set(navOrder(navRows).map(([id])=>id));
  const hiddenPages=navRows.filter(([id])=>!visible.has(id));
  const sections=[...(hiddenPages.length?[['Pages',hiddenPages]]:[]),...toolSections()];
  const gridOf=links=>'<div class="feature-grid">'+links.map(([id,glyph,n])=>btn(id,icon(glyph,17)+n,'toolbtn')).join('')+'</div>';
  modal('More','<div class="tool-search"><input type="search" id="tool-filter" aria-label="Find a tool or lift" placeholder="Find a tool or lift" maxlength="64" enterkeyhint="search">'+
    btn('lift-filter','Lifts','toolbtn','Show lifts from this workout only')+'</div>'+
    '<div id="filtered-tools" hidden></div><div id="all-tools">'+layoutButton()+sections.map(([heading,links],i)=>{
    const grid=gridOf(links);
    return prefs.collapseTools?'<details class="checklist" '+(!i||heading==='Quick access'?'open':'')+'><summary>'+heading+'</summary>'+grid+'</details>':'<h3 class="spaced">'+heading+'</h3>'+grid;
  }).join('')+
    '<p class="hint">Tools work on this device. Include settings and nutrition in your encrypted export to keep activity, notes and food plans.</p>'+btn('transfer','Encrypted transfer','secondary wide')+btn('release','What’s new','textbutton wide')+'</div>');
  const input=$('#tool-filter'),hits=$('#filtered-tools'),all=$('#all-tools'),tools=toolDirectory();
  const toggle=$('#dialog [data-action=lift-filter]'),list=session(),active=clockId(),lifts=workoutMatches(list);
  const shortcuts=document.createElement('div');
  shortcuts.className='lift-filters';hits.before(shortcuts);
  for(const [key,title] of [['draft','Drafts'],['later','Later'],['logged','Logged']]){
    if(!lifts.some(x=>x[key]))continue;
    const button=document.createElement('button');
    button.type='button';button.className='toolbtn';button.textContent=title;button.dataset.status=key;
    button.onclick=()=>{input.value=button.getAttribute('aria-pressed')==='true'?'':title;input.oninput();};
    shortcuts.append(button);
  }
  function reset(){liftsOnly=false;input.value='';input.oninput();input.focus();}
  toggle.onclick=()=>{liftsOnly=!liftsOnly;input.oninput();};
  input.oninput=()=>{
    const words=toolWords(input.value);
    toggle.setAttribute('aria-pressed',String(liftsOnly));
    shortcuts.hidden=!liftsOnly||!shortcuts.childElementCount;
    let status='';
    for(const b of shortcuts.children){
      const pressed=liftsOnly&&words.length===1&&words[0]===b.textContent.toLowerCase();
      b.setAttribute('aria-pressed',String(pressed));
      if(pressed)status=b.dataset.status;
    }
    input.placeholder=liftsOnly?'Lift name or status':'Find a tool or lift';
    all.hidden=liftsOnly||!!words.length;hits.hidden=!all.hidden;
    if(hits.hidden)return hits.replaceChildren();
    const found=liftsOnly?[]:matchingTools(tools,words);
    // Prefer a status like "later" over a partial name like "lateral raise".
    const exact=lifts.filter(x=>words.every(w=>x.words.includes(w)));
    const matches=status?lifts.filter(x=>x[status]):exact.length?exact:lifts.filter(x=>words.every(w=>x.words.some(t=>t.includes(w))));
    const counts=[found.length&&found.length+' tool'+(found.length===1?'':'s'),matches.length&&matches.length+' lift'+(matches.length===1?'':'s')].filter(Boolean);
    const empty=liftsOnly?'No matching lifts. Try a name or clear the search.':'No matching tools or lifts. Try a shorter name.';
    hits.innerHTML='<p class="hint" role="status">'+(counts.join(' · ')||empty)+'</p>'+
      (found.length?gridOf(found):'')+
      (matches.length?'<h3>'+esc(nameOfDay(day()))+' · Week '+week()+'</h3><p class="hint">Tap a lift to open Sets &amp; targets.</p><div class="lift-switcher">'+
        matches.map(({i,label})=>btn('find-card:'+i,'<b>'+esc(list[i].name)+'</b><small>'+esc(label)+'</small>','switch-row')).join('')+'</div>':'')+
      btn('clear-filter','Show all tools','textbutton wide');
    hits.querySelector('[data-action="clear-filter"]').onclick=reset;
    for(const {i} of matches)hits.querySelector('[data-action="find-card:'+i+'"]').onclick=()=>{
      if($('#privacy-screen')||!dialog.open||!hits.isConnected)return;
      if(active!==clockId()||session()[i]?.id!==list[i].id)return toolsHub(true);
      openWorkoutCard(i);
    };
  };
  input.onkeydown=event=>{
    if(event.key!=='Enter'||event.isComposing)return;
    event.preventDefault();
    const results=hits.querySelectorAll('.toolbtn,.switch-row');
    if(results.length===1)results[0].click();
    else input.blur();
  };
  input.oninput();
}
function progressionList(){
  const upcoming=new Set(session(day(),week()+1).map(e=>e.id));
  const rows=session().map((e,i)=>{
    const w=week()+Number(!!records(state,e.id,week()).current);
    const mode=loadRule(e,w).mode;
    const label=w>week()&&!upcoming.has(e.id)?'Off schedule':ruleNames[mode]||ruleNames.regular;
    return btn('strategy:'+i,esc(e.name)+'<br>W'+w+' · '+esc(label),'secondary wide');
  });
  modal('Progression by lift','<p>'+esc(nameOfDay(day()))+' · Choose a lift to review its next target and method. Select Gradual to increase one set at a time. Changes only apply after you save.</p>'+
    (rows.join('')||'<p>No lifts on this day.</p>')+btn('rules','How targets work','textbutton wide'));
}
function busyEquipment(){
  const list=session(),later=prefs.later?.[clockId()]||[];
  modal('Equipment in use',`<p>Tick unavailable stations. These lifts move to the end of the session until you return to them. Use a lift’s Swap button to substitute an exercise.</p>
    ${list.map((e,i)=>records(state,e.id,week()).current?'':'<label class="checkbox"><input type="checkbox" name="later" value="'+i+'" '+(later.includes(e.id)?'checked':'')+'>'+esc(e.name)+'</label>').join('')}
    ${submit('Update workout order')}`,data=>{
      (prefs.later??={})[clockId()]=data.getAll('later').map(i=>list[i].id);storePrefs();dialog.close();render();
    });
}
function availableDate(date){
  const sorted=[...(prefs.breaks||[])].sort((a,b)=>a.start.localeCompare(b.start));
  for(const x of sorted)if(date>=x.start&&date<=x.end)date=shiftDate(x.end,1);
  return date;
}
function futureCalendar(offset=0){
  const start=shiftDate(dateKey(),offset*28),end=shiftDate(start,27);
  let item=scheduledNext()||{w:week(),d:day(),date:availableDate(dateKey())};
  const rows=[];
  for(let n=0;n<28*(offset+1)&&item.date<=end;n++,item=advanceDate(item)){
    if(item.date>=start)rows.push({...item,title:'W'+item.w+' · '+nameOfDay(item.d)});
  }
  for(const x of prefs.activities||[])if(x.date>=start&&x.date<=end)rows.push({date:x.date,title:x.type+' · '+x.minutes+' min'+(x.planned?' planned':' logged')});
  rows.sort((a,b)=>a.date.localeCompare(b.date));
  modal('Workout calendar',`<div class="line">${btn('earlier-block','Earlier','toolbtn','',offset===0)}${dayLabel(start)} – ${dayLabel(end)}${btn('later-block','Later','toolbtn','',offset>=12)}</div>
    <p class="hint">${prefs.dates[split()]?'Based on your saved schedule.':'Preview starts at your selected workout today. Save a schedule to anchor dates.'} Breaks push strength workouts forward and keep training weeks intact.</p>
    <div class="feature-grid">${btn('schedule-setup','Schedule','toolbtn')}${btn('cardio','Plan cardio','toolbtn')}</div>
    ${(prefs.breaks||[]).map((x,i)=>'<div class="line">'+esc(x.start)+' – '+esc(x.end)+btn('end-break:'+i,'Remove','textbutton')+'</div>').join('')}
    <details class="checklist"><summary>Schedule a break</summary><label>From<input type="date" name="start" required value="${dateKey()}"></label><label>Through<input type="date" name="end" required value="${dateKey()}"></label>${submit('Save break')}</details>
    ${rows.map((r,i)=>'<div class="line plan-item"><span>'+dayLabel(r.date)+'</span>'+(r.w?btn('open-date:'+i,r.title,'textbutton'):esc(r.title))+'</div>').join('')||'<p>No sessions in this period.</p>'}`,data=>{
      const start=data.get('start'),end=data.get('end');
      if(start>end||end>'9998-12-31')return $('#error').textContent='Check the end date.';
      (prefs.breaks??=[]).push({start,end});storePrefs();render();futureCalendar(offset);
    });
  $('#dialog [data-action=earlier-block]').onclick=()=>futureCalendar(offset-1);
  $('#dialog [data-action=later-block]').onclick=()=>futureCalendar(offset+1);
  dialog.querySelectorAll('[data-action^="end-break:"]').forEach((b,i)=>b.onclick=()=>{prefs.breaks.splice(i,1);storePrefs();render();futureCalendar(offset);});
  rows.forEach((x,i)=>{if(x.w)$('[data-action="open-date:'+i+'"]').onclick=()=>openTraining(split(),x.w,x.d);});
}
function openTraining(s,w,d){
  stopClock();state.split=s;state.positions[s]=[w,d];page='workout';filter='';save();window.scrollTo(0,0);
}
function unfinishedWork(){
  const open=new Map();
  for(const r of state.history)open.set(r.split+'-'+r.day+'@'+r.week,[r.split,r.week,r.day]);
  for(const key of Object.keys(state.drafts||{}))open.set(key.slice(0,3)+'@'+key.split('@')[1],[+key[0],+key.split('@')[1],+key[2]]);
  return [...open.entries()].filter(([k,[s,w,d]])=>!state.short?.[k]&&workout({...state,split:s},d,w).some(e=>!records(state,e.id,w).current)).map(x=>x[1]);
}
function safetyReminder(){
  const reminder=prefs.exportDays??30;
  const last=prefs.lastExport||state.history.map(dayOf).sort()[0];
  const due=reminder&&last&&shiftDate(last,reminder)<=dateKey();
  const open=unfinishedWork().filter(([s,w,d])=>s!==split()||w!==week()||d!==day());
  return (due?btn('check-data','Time to export your training log','textbutton wide'):'')+(open.length?btn('check-data',open.length+' other unfinished workout'+(open.length===1?'':'s'),'textbutton wide'):'');
}
function checkData(){
  const open=unfinishedWork();
  let report='Workout data passed format and duplicate checks.';
  try{validate(state);validate(JSON.parse(localStorage.getItem(key)||JSON.stringify(state)));if(!storageOK)throw Error();}
  catch{report='Check storage or backup format before making further changes.';}
  modal('Data checks',`<p class="tip">${report}</p>${backupHealth()}${btn('daily-copies',dailyProblem?'Daily copies · check storage':'Daily copies','secondary wide')}${btn('verify-json','Verify workout file','secondary wide')}
    ${btn('backup','Export workouts','secondary wide')}${btn('transfer','Encrypted transfer','secondary wide')}
    <p>Last export requested · ${esc(prefs.lastExport||'No date saved')}</p>
    <label>Remind me every (days) · 0 disables${number('days',Number(prefs.exportDays??30),0,365)}</label>${submit('Save reminder')}
    <h3 class="spaced">Unfinished workouts</h3>${open.map(([s,w,d],i)=>btn('resume-old:'+i,s+'-day · W'+w+' · Day '+(d+1),'secondary wide')).join('')||'<p>All caught up.</p>'}`,data=>{
      prefs.exportDays=+data.get('days');storePrefs();dialog.close();render();
    });
  open.forEach((x,i)=>$('[data-action="resume-old:'+i+'"]').onclick=()=>openTraining(...x));
}
async function restoreLift(e){
  try{
    await recoveryQueue;
    const prior=(await recoveryStore(s=>s.getAll())).reverse();
    const list=[],seen=new Set(state.history.filter(x=>x.id===e.id).map(x=>JSON.stringify(x)));
    for(const x of prior)for(const r of x.workouts.history.filter(x=>x.id===e.id)){
      const signature=JSON.stringify(r);if(seen.has(signature))continue;seen.add(signature);list.push(r);
    }
    modal('Older versions','<p>'+esc(e.name)+' · from the last 12 local snapshots. Only the selected result will be restored.</p>'+(list.map((r,i)=>btn('old-lift:'+i,'W'+r.week+' · '+summary(r),'secondary wide')).join('')||'<p>No different results available.</p>'));
    list.forEach((r,i)=>$('[data-action="old-lift:'+i+'"]').onclick=()=>{
      if(draftSets(state,e,r.week).length||!session(r.day,r.week).some(x=>x.id===e.id))return $('#error').textContent='Finish pending sets or restore the original exercise schedule first.';
      if(!confirm('Restore this result for week '+r.week+'? This replaces any existing entry for this lift that week.'))return;
      const before=structuredClone(state);
      const history=state.history.filter(x=>x.id!==e.id||x.week!==r.week).concat(r);
      state=validate({...state,history});save('Lift restored',before);
    });
  }catch{modal('Older versions','<p>Local snapshots unavailable.</p>');}
}
function searchLog(query=''){
  const notes=prefs.notebook||[];
  modal('History & notebook',`<label>Search<input type="search" id="search-all" placeholder="Lift, date, week, note or activity" value="${esc(query)}"></label>
    <details class="checklist"><summary>Add note or feature idea</summary><label>Type<select name="type"><option>Training journal</option><option>Feedback</option><option>Feature idea</option></select></label>
    <label>Note<textarea name="note" maxlength="2000" required></textarea></label><p>Private on this device. No message is sent.</p>${submit('Save note')}</details><div id="found"></div>`,data=>{
      if(!data.get('note').trim())return;
      (prefs.notebook??=[]).push({date:dateKey(),type:data.get('type'),note:data.get('note').trim()});storePrefs();searchLog();
    });
  const entries=state.history.map(r=>[dayOf(r),r.name+' · '+muscles[r.muscle]+' · '+r.split+'-day W'+r.week+' · '+summary(r),()=>openTraining(r.split,r.week,r.day)]);
  notes.forEach((x,i)=>entries.push([x.date,x.type+' · '+x.note,()=>{if(confirm('Delete this note?')){notes.splice(i,1);storePrefs();searchLog();}},'Delete']));
  for(const p of state.routines||[])for(const d of p.days)for(const e of d.lifts)for(const r of e.logs)entries.push([dayOf(r),p.name+' · '+d.name+' · '+e.name+' · '+summary(r)]);
  for(const x of prefs.activities||[])entries.push([x.date,x.type+' · '+x.minutes+' min · '+x.km+' km']);
  for(const [date,day] of Object.entries(food.days))for(const x of day.items)entries.push([date,x.name+' · '+x.qty+' servings']);
  entries.sort((a,b)=>b[0].localeCompare(a[0]));
  const box=$('#search-all');
  box.oninput=()=>{
    const found=entries.filter(x=>x.slice(0,2).join(' ').toLowerCase().includes(box.value.toLowerCase()));
    $('#found').innerHTML='<p>'+found.length+' matches</p>'+found.map(([d,text,go,label],i)=>'<div class="plan-item"><small>'+esc(d)+'</small><p>'+esc(text)+'</p>'+(go?btn('go-found:'+i,label||'Open workout','textbutton'):'')+'</div>').join('');
    found.forEach((x,i)=>{if(x[2])$('[data-action="go-found:'+i+'"]').onclick=x[2];});
  };box.oninput();
}
function offlineCue(e){
  const cues=[
    [/romanian/i,'Start standing. Soften the knees, move the hips back with the weights close to your legs, then stand tall.'],
    [/deadlift/i,'Start with the weight near your shins. Brace, push the floor away and extend the hips. Lower close to your legs.'],
    [/leg press calf|calf/i,'Keep the balls of your feet supported. Raise your heels, pause and lower slowly.'],
    [/leg press/i,'Keep hips against the pad. Bend the knees under control and press the platform away through your feet.'],
    [/lunge/i,'Take a controlled step, lower both knees and push through the lead foot to return. Repeat on the other side.'],
    [/squat/i,'Set your stance, brace and bend your hips and knees together. Keep feet planted as you stand.'],
    [/leg curl/i,'Align knees with the machine pivot. Bend your knees against the pad, then slowly straighten them.'],
    [/leg extension/i,'Adjust the pad above your ankles. Extend the working knee, pause, then lower smoothly.'],
    [/crunch/i,'Keep the resistance steady and curl your ribs toward your pelvis. Return with control.'],
    [/lateral/i,'With elbows slightly bent, raise your arms out to the sides toward shoulder level. Lower slowly.'],
    [/face pull/i,'Pull the rope or band toward your face with elbows out. Separate your hands, then reverse slowly.'],
    [/reverse.*fly/i,'Hinge forward and hold the torso steady. Open your arms out to the sides, then lower.'],
    [/fly/i,'Maintain a soft elbow bend. Bring your arms together in front of your chest and slowly open them.'],
    [/curl/i,'Keep the upper arms steady. Bend the elbows to raise the load. Lower without swinging.'],
    [/row/i,'Hold your torso steady. Draw your elbows back toward your sides, then reach forward under control.'],
    [/pulldown/i,'Sit tall with thighs secured. Draw elbows down toward the torso and return slowly overhead.'],
    [/pull-up|chin-up/i,'Start with a secure grip. Pull your chest toward the bar, then lower with control.'],
    [/skull|triceps|pushdown/i,'Keep upper arms steady. Extend your elbows against resistance and control the return.'],
    [/shoulder press/i,'Start around shoulder height. Keep the torso steady and press overhead. Return to your starting position.'],
    [/press/i,'Set your shoulders against the pad or bench. Press away from the chest and return slowly.']
  ];
  return cues.find(([pattern])=>pattern.test(e.name))?.[1]||prefs.notes?.[e.id]||'Save your setup and technique cues in exercise notes for offline use.';
}
