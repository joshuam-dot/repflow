'use strict';
if(window.top!==window.self){document.body.replaceChildren();throw Error('Open Repflow directly');}
const $ = selector => document.querySelector(selector);
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function icon(name, size = 18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]}</svg>`;
}
function btn(action, label, cls = '', title = '', disabled = false) {
  return `<button type="button" data-action="${action}" class="${cls}" ${title ? `aria-label="${esc(title)}" title="${esc(title)}"` : ''} ${disabled ? 'disabled' : ''}>${label}</button>`;
}
const key = 'repflow.v1';
const dialog = $('#dialog');
const main = $('#main');
let priorInstall=false;
let state = fresh(), page = 'workout', filter = '', toastTimeout, storageOK = true;
// Take the initial snapshot and start listening in one script. Another
// window can reset a clock or save a set while earlier scripts are loading.
let clockRun=readClock();
const observed=new Map([coachKey,foodKey,key].map(k=>[k,rawValue(k)]));
for(const [k,obj] of [[coachKey,prefs],[foodKey,food]]){
  const raw=observed.get(k);
  if(raw&&!raw.startsWith(encryptedPrefix))try{Object.assign(obj,JSON.parse(raw));}catch{}
}
window.addEventListener('storage',syncClockWindow);
window.addEventListener('storage',syncProfileWindow);
window.addEventListener('storage',syncWorkoutWindow);
try {
  const saved = localStorage.getItem(key);
  if (saved) {
    state = validate(JSON.parse(saved));
    priorInstall=true;
  }
} catch { storageOK = false; }
const split = () => state.split;
const position = () => state.positions[split()];
const week = () => position()[0];
const day = () => position()[1];
const session = (d = day(), w = week()) => workout(state, d, w);
const nameOfDay = d => titles[d % 3] + (split() === 6 ? d < 3 ? ' A' : ' B' : '');
const range = e => e.low === e.high ? e.low : e.low + '–' + e.high;
const countText = e => `${e.sets} ${e.sets === 1 ? 'set' : 'sets'} <span>×</span> ${range(e)} reps${e.name === 'Dumbbell Lunges' ? ' each leg' : ''}`;
const thumb = muscle => `<div role="img" aria-label="${muscles[muscle]}" class="thumb" style="background-position:${muscle % 3 * 50}% ${Math.floor(muscle / 3) * 50}%"></div>`;
const weightText = kg => kg === 0 ? 'Bodyweight' : displayLoad(kg) + ' '+unit();
function summary(r) {
  if(r.methods?.some(Boolean)||new Set(r.weights).size>1||r.reps.includes(0))return extendedSummary(r);
  return loggedLoad(r,r.weights[0])+' · '+(new Set(r.reps).size>1?r.reps.join('/'):r.reps.length+' × '+r.reps[0])+' reps';
}
let undoSnapshot,undoSettings;
function toast(text, withUndo=false) {
  clearTimeout(toastTimeout);
  $('#toast').textContent = text;
  $('#toast').classList.toggle('record-toast',text.startsWith('New personal best'));
  if(text.startsWith('New personal best')) $('#toast').insertAdjacentHTML('afterbegin',icon('trophy',20));
  if (withUndo) $('#toast').insertAdjacentHTML('beforeend',btn('undo','Undo'));
  $('#toast').classList.toggle('undoable',withUndo);
  $('#toast').classList.add('show');
  toastTimeout = setTimeout(() => {
    $('#toast').classList.remove('show','undoable');
    $('#toast').replaceChildren();
    undoSnapshot=undoSettings=undefined;
  }, withUndo?5500:2400);
}
function persistTraining() {
  checkpointClock();
  if (storageOK) {
    try {
      validate(state);
      const before=localStorage.getItem(key),after=JSON.stringify(state);
      updateStored(key,after);
      archiveWorkouts(before,after);dailyCopy();
    }
    catch { storageOK = false; }
  }
  window.repflowCloud?.changed();
}
function save(message, snapshot, onUndo) {
  undoSnapshot=snapshot;
  undoSettings=onUndo;
  persistTraining();
  dialog.close();
  render();
  if($('#rf-conflict'))toast('Changes paused. Check the newer window before continuing.');
  else if (message) toast(message,!!snapshot);
}
function changePage(to) {
  page = to;
  filter = '';
  dialog.close();
  render();
  window.scrollTo(0, 0);
}
function switches() {
  return `<div class="toggle">${[3, 6].map(n => btn('split:'+n, n+'-day PPL', n === split() ? 'active' : '')).join('')}</div>`;
}
function weekNav() {
  return `<div class="weeknav"><h2>${icon('calendar-days', 20)}Week ${week()}</h2><div>${btn('prev', icon('chevron-left'), 'icon', 'Previous week', week() === 1)}${btn('next', icon('chevron-right'), 'icon', 'Next week')}</div></div>`;
}
function completed(d) {
  return session(d).filter(e => records(state, e.id, week()).current).length;
}
function schedule() {
  return `<section class="panel schedule">${weekNav()}${switches()}<div class="days">${calendar[split()].map((d, i) => {
    const rest = d === -1;
    const active = day() === d;
    const done = !rest && completed(d) === session(d).length;
    const text = rest ? 'Rest' : nameOfDay(d);
    const inner = `<small>${days[i]}</small><strong>${text}</strong>${rest ? icon('moon',16) : done ? icon('circle-check',18) : icon('chevron-right',17)}`;
    return rest ? `<div class="rest">${inner}</div>` : btn('day:'+d, inner, (active?'active ':'') + (done?'done':''), days[i] + ' • ' + text);
  }).join('')}</div>${prefs.dates[split()]?btn('program','Template days · see actual dates '+icon('arrow-right',14),'textbutton schedule-link'):''}</section>`;
}
function forecastLift(e,w){
  const {current,previous}=records(state,e.id,w);
  const last=profileResult(e,previous,w),draft=draftSets(state,e,w);
  const target=targetFor(e,last,w),scheduled=e.from===w&&!current&&!draft.length;
  const status=current?'Logged':draft.length?draft.length+' of '+e.sets+' sets saved':scheduled?'New accessory':'';
  const label=current?summary(current):target?.manual?'Review load':target?targetText(e,target):draft.length?'Continue saved sets':'Choose starting weight';
  return {current,last,draft,target,scheduled,status,label};
}
// Resolve the actual scheduled exercise, including a return from a temporary
// variation. A linked accessory may have moved to a different training day.
function followingWeek(e){
  const w=week()+1,d=Number(e.id[2]),list=session(d,w);
  let lift=list.find(x=>x.id===e.id);
  if(!lift&&!e.from)lift=list.find(x=>!x.from&&x.slot===e.slot);
  const group=state.links?.[e.id];
  if(!lift&&e.from&&group){
    for(let j=0;j<split()&&!lift;j++)
      lift=session(j,w).find(x=>x.from&&state.links?.[x.id]===group);
  }
  const title='Week '+w;
  if(!lift){
    const patch=state.revisions?.filter(x=>x.id===e.id&&x.w<=w).sort((a,b)=>b.w-a.w)[0];
    const status=e.from&&e.until<=w?(e.until===e.from+1?'This workout only':'Accessory retired'):
      patch&&w<patch.w+patch.pause?'Paused':'Off schedule';
    const text=status==='This workout only'?status+' · No repeat in week '+w:title+' · '+status;
    return {d,text,short:text,why:''};
  }
  const {current,draft,target,label,status}=forecastLift(lift,w);
  const dayIndex=Number(lift.id[2]);
  const changed=lift.id!==e.id;
  const location=changed?(e.from?'Linked · Day '+(dayIndex+1)+' · ':'')+lift.name:'';
  const stateLabel=current||draft.length?status:'';
  const text=[title,location,stateLabel,label].filter(Boolean).join(' · ');
  const why=current?'':target?.why||'';
  const brief=current?'Already logged':draft.length?status:label.length>64?'See set targets':label;
  const short=[title,changed?(e.from?'Linked · Day '+(dayIndex+1):lift.name):'',brief].filter(Boolean).join(' · ');
  return {lift,d:dayIndex,text,short,why};
}
function previewNextWeek(savedIndex=-1){
  const w=week()+1;
  const saved=session()[savedIndex],next=saved?followingWeek(saved):null;
  const tabs=plans[split()].map((_,d)=>btn('preview-day:'+d,'<small>Day '+(d+1)+'</small>'+esc(nameOfDay(d)),'toolbtn'));
  modal('Week '+w+' preview',`
    <p class="hint">${split()}-day program · Targets update as you log. Previewing a day keeps your current workout open.</p>
    <div class="preview-days" role="group" aria-label="Training day">${tabs.join('')}</div>
    <div id="preview-lifts"></div>
    ${saved?btn('back-to-saved','Back to saved lift','secondary wide return-saved'):btn('close','Done','secondary wide')}`);
  if(saved)$('#dialog [data-action=back-to-saved]').onclick=()=>{
    const i=session().findIndex(x=>x.id===saved.id);
    if(w!==week()+1||i<0||!records(state,saved.id,week()).current)return dialog.close();
    liftComplete(i);
  };
  const buttons=[...dialog.querySelectorAll('.preview-days button')];
  function select(d){
    const id=split()+'-'+d+'@'+w,list=session(d,w),timed=timedToday(d,w);
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===d)));
    const lifts=queueIndices(list,id).map(i=>{
      const e=list[i],{current,last,draft,target,status,label}=forecastLift(e,w);
      const tags=[status,e.from?(e.until===e.from+1?'One time':e.from===w?'Weekly':'Weekly accessory'):state.swaps?.[e.slot+'@'+w]!=null?'One-time swap':'',
        !current&&loadRule(e,w).mode==='gradual'?'Gradual':'',!current&&prefs.later?.[id]?.includes(e.id)?'Later':''].filter(Boolean);
      const why=current?'Logged results. Targets reflect current settings.':target?.why||(draft.length?'Finish this lift to set the next target.':'Choose a load when you log this lift.');
      return `<details class="preview-lift"${e.id===next?.lift?.id?' open':''}><summary><b>${esc(e.name)}</b>
        ${tags.length?'<small>'+esc(tags.join(' · '))+'</small>':''}
        <strong>${esc(label)}</strong></summary>
        <p class="hint">${esc(why)}</p>
        <div class="set-grid">${setComparison(e,last,target,current,draft,w,d)}</div></details>`;
    });
    const timedRows=timed.map(x=>{
      const logs=x.log.filter(r=>r.w===w);
      const load=kg=>kg?' · '+weightText(kg):'';
      const results=logs.map(r=>r.seconds+'s'+load(r.kg));
      return '<div class="preview-lift"><b>'+esc(x.name)+'</b><strong>'+x.sets+' × '+x.seconds+'s'+load(x.kg)+'</strong>'+
        (results.length?'<small>Logged · '+results.join(' / ')+'</small>':'')+'</div>';
    });
    $('#preview-lifts').innerHTML='<h3 aria-live="polite">'+esc(nameOfDay(d))+' · Day '+(d+1)+'</h3>'+
      (lifts.length?'<p class="hint">Tap a lift for its sets and last result.</p>'+lifts.join(''):'<p>No lifts planned.</p>')+
      (timedRows.length?'<h3 class="spaced">Timed exercises</h3>'+timedRows.join(''):'');
  }
  buttons.forEach((b,d)=>b.onclick=()=>select(d));
  select(next?.d??day());
  const focus=$('#preview-lifts details[open] summary');
  if(focus){focus.focus({preventScroll:true});focus.scrollIntoView({block:'center'});}
}
function forecast() {
  const w=week()+1;
  let upcoming=false;
  const items = session(day(),w).map(e => {
    const {current,draft,target,scheduled,status,label}=forecastLift(e,w);
    if(scheduled&&(!e.until||e.until>w+1))upcoming=true;
    if(!target&&!scheduled&&!current&&!draft.length)return '';
    const note=[status,!current&&target?.manual?'Preview for details':''].filter(Boolean).join(' · ');
    return `<div class="target"><span>${esc(e.name)}</span><strong>${esc(label)}${note?'<small>'+note+'</small>':''}</strong></div>`;
  }).join('');
  return `<section class="panel forecast ${items?'':'empty'}">
    <div class="row"><h2>${icon('trending-up',21)}Next week</h2>${btn('rules',icon('info',17),'icon','How targets work')}</div>
    ${btn('week-preview','Preview all days','secondary wide')}
    ${items ? items + (upcoming?btn('upcoming-accessories','Review upcoming accessories','secondary wide'):'') + btn('next', 'View week '+(week()+1)+icon('arrow-right',16),'textbutton') :
    `<p>Log your lifts to see next week’s recommended weights here.</p>
    <svg class="curve" viewBox="0 0 340 78" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="orange" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff6629" stop-opacity=".25"/><stop offset="1" stop-color="#ff6629" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 68H340M0 43H340M0 18H340" stroke="#ffffff0b" stroke-dasharray="4 5"/>
    <path d="M0 66L64 53L98 58L165 32L205 40L269 16L340 4V78H0Z" fill="url(#orange)"/>
    <path d="M0 66L64 53L98 58L165 32L205 40L269 16" stroke="#ff692c" stroke-width="2.4" fill="none"/>
    <path d="M269 16L340 4" stroke="#ff692c" stroke-width="2.4" stroke-dasharray="5 5"/>
    <circle cx="269" cy="16" r="7" fill="#ff682c" opacity=".2"/><circle cx="269" cy="16" r="4" fill="#ff682c"/>
    </svg>`}
  </section>`;
}
function card(e, index) {
  const {current, previous:latest} = records(state,e.id,week());
  const previous=profileResult(e,latest,week());
  const draft=draftSets(state,e,week());
  const target = targetFor(e,previous);
  const name = esc(e.name);
  const note=milestoneLabel(e);
  const details = current ? summary(current) : draft.length ? draft.length+' / '+e.sets+' sets saved' : target ? targetText(e,target) : countText(e);
  const buttons = current ? btn('log:'+index, icon('check',17)+'Logged', 'logged', 'Edit '+e.name) :
    draft.length ? btn('train:'+index,icon('play',15)+'Resume','log','Resume '+e.name) :
    target?.manual ? btn('log:'+index,'Log actual','log') :
    target ? btn('hit:'+index, icon('check',17)+'Hit it', 'log', 'Hit it • '+e.name) + btn((target.parts?.[0]?.side?'train:':'log:')+index, 'Missed', 'secondary miss','Enter actual result for '+e.name) :
    btn('log:'+index, icon('plus',17)+'Log lift','log','Log lift • '+e.name);
  return `<article data-index="${index}" class="lift ${e.from?'accessory':''} ${!current && target?'recommended':''}">
    ${thumb(e.muscle)}<div class="details">
    ${e.from ? (e.until===e.from+1?'<small>Accessory · once</small>':'<small>Accessory · weekly</small>') : state.swaps?.[e.slot+'@'+week()]!=null?'<small>One workout swap</small>':''}<h3>${name}</h3>
    ${note}${exerciseHint(e)}${prefs.later?.[clockId()]?.includes(e.id)&&!current?'<small>Return later</small>':''}${prefs.limits[clockId()]&&priorityPlan().includes(index)?'<small>Priority</small>':''}
    <div class="prescription">${details}</div>
    ${!current && target ? `<div class="reason">${previous?"Last · "+summary(previous):"First target"}</div><div class="reason">${target.why}</div>` : ''}
    </div><div class="actions">${buttons}</div>
    ${btn('more:'+index,icon('ellipsis-vertical',20),'icon more',e.name+' options')}${ratingRow(e,index)}${liftGrid(e,index,previous,target,current,draft)}</article>`;
}
function dashboard() {
  const exercises = session(), done = completed(day()), total = exercises.length;
  const type = day()%3, label = titles[type];
  const sets = exercises.reduce((s,e) => s+e.sets,0);
  const started=done||exercises.some(e=>draftSets(state,e,week()).length);
  const next=done===total||state.short?.[clockId()]?-1:nextExercise();
  const showSet=next>=0&&screenLayout()!=='custom';
  return `<div class="layout">
    ${schedule()}
    <div class="work">${safetyReminder()}${reminderStrip()}${dueItems()}
      <section class="hero ${label.toLowerCase()}">
        <div class="kicker">Week ${week()} <i></i> Day ${day()+1}</div>
        <h1>${label === 'Legs' ? 'Leg' : label} Day</h1>
        <div class="groups">${groups[type].join('<b>•</b>')}</div>
        <div class="stats">${icon('dumbbell',18)}${total} exercises <i></i> ${icon('layers',17)}${sets} sets</div>
        ${next<0?btn('recap',icon('circle-check',17)+'Summary','start'):showSet?'':btn('train',icon('play',16)+(started?'Resume':'Start workout'),'start')}
      </section>
      ${showSet?nextSetButton(exercises[next],started):''}
      ${homeModules()}
      <div id="finish-live">${finishBanner()}</div>${budgetStrip()}
      <div class="row heading"><h2>Exercises${btn('order',icon('repeat-2',16)+'Order','order-btn','Reorder exercises')}</h2><div class="progress"><span><strong>${done}</strong> / ${total} complete</span><progress max="${total}" value="${done}"></progress></div></div>
      ${!showSet && done && next>=0 ? btn('unfinished','Next up · '+esc(exercises[next].name),'nextup') : ''}
      <div class="lifts">${queueIndices(exercises).map(i=>card(exercises[i],i)).join('')}</div>
      ${timedToday().length?'<section class="timed-work"><div class="row"><h3>Timed exercises</h3>'+btn('timed-home','Manage','textbutton')+'</div>'+timedRows()+'</section>':''}
      ${split()===3 && day()===2 && !exercises.some(e=>e.name==='Weighted Ab Crunch') ? btn('abs',icon('plus')+'Optional weighted ab crunch','optional') : ''}
      ${btn('add',icon('plus')+'Add accessory','add')}${btn('library',icon('book-open')+'Exercise library','secondary wide')}
      ${done===total || state.short?.[clockId()] ? btn('advance', 'Next workout '+icon('arrow-right'),'primary wide') : ''}
    </div>
    ${screenLayout()==='simple'||prefs.cards?.forecast===false?"":forecast()}
  </div>`;
}
function program() {
  return `<div class="sectiontitle"><h1>Program</h1>${switches()}</div>
  <div class="row intro"><p>Push / Pull / Legs · Week ${week()} · ${split()===3?'Monday, Wednesday and Friday':'Monday through Saturday'}</p>${btn('rules','Progression guide '+icon('info',16),'textbutton')}</div>
  <div class="analysis-links">${btn('blocks',icon('layers',16)+blockStatus(),'toolbtn')}${btn('deload:'+week(),'Deload week '+week(),'toolbtn')}${btn('kit','Gym equipment','toolbtn')}${btn('library','Exercise library','toolbtn')}</div>
  ${programTools()}${planningPanel()}<div class="programs">${plans[split()].map((plan,d) => `<section class="panel">
    <small class="kicker">Day ${d+1} · ${days[calendar[split()].indexOf(d)]}</small><h2>${nameOfDay(d)}</h2>
    ${session(d).map(e=>`<div class="target"><span>${esc(e.name)}</span><strong>${e.sets} × ${range(e)}</strong></div>`).join('')}
    ${btn('day:'+d,'Open workout '+icon('arrow-right',16),'textbutton')}</section>`).join('')}</div>
    <p class="source">Based on Wood Coaching’s <em>The Dysfunctional Lifters Handbook</em>, pp. 70–74. Each split keeps its own training log. Use the exercise menu to add accessories or choose a listed alternative.</p>`;
}
function progressPage() {
  const entries = state.history.filter(r=>r.split===split()).sort((a,b)=>b.week-a.week || b.day-a.day || b.time-a.time);
  const options = new Map(entries.map(r=>[r.id,r.name]));
  if (!options.has(filter)) filter = '';
  const rows = entries.filter(r=>!filter || r.id===filter&&sameMachine({id:filter},r));
  const stats=trainingStats(rows),indices=new Map(state.history.map((r,i)=>[r,i]));
  return `<div class="sectiontitle"><h1>Progress</h1>${switches()}</div>
    ${entries.length ? `<section class="panel history"><div class="row"><h2>Lift history</h2>
    <select id="filter" aria-label="Filter by exercise"><option value="">All exercises</option>${[...options].map(([id,n])=>`<option value="${id}" ${id===filter?'selected':''}>${esc(n)} · Day ${+id.split('-')[1]+1}</option>`).join('')}</select></div>
    ${btn("trends",icon("trending-up",16)+"Strength trends","textbutton")}
    ${progressChart(stats,filter)}${filter?strengthHistory(rows):""}
    <p>${rows.length} lifts · ${stats.sets} sets completed · ${stats.reps} reps</p>
    ${rows.map(r=>`<div class="historyrow">${thumb(r.muscle)}<div class="details"><h3>${esc(r.name)}</h3><p>Week ${r.week} · ${nameOfDay(r.day)} · ${new Date(r.time).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}${r.rating?' · '+r.rating:''}${r.rir!=null?' · '+r.rir+' RIR':''}</p><div class="history-actions">${btn('view-sets:'+indices.get(r),'View sets','textbutton','View sets for '+r.name+' · Week '+r.week)}${btn('edit-history:'+indices.get(r),icon('pencil',14)+'Edit','textbutton edit-link','Edit '+r.name+' · Week '+r.week)}</div></div><strong>${summary(r)}</strong></div>`).join('')}</section>` :
    `<section class="panel welcome">${icon('chart-no-axes-combined',42)}<h2>Track your first lift</h2><p>Your weights, sets and reps will appear here after you log a lift.</p>${btn('workout','Open workout '+icon('arrow-right'),'primary')}</section>`}
  `;
}
function render() {
  applyLook();
  setAppearance();
  const tabs=navOrder(navRows),active=tabs.some(([id])=>id===page)?page:'hub';
  $('#nav').innerHTML=tabs.map(([id,i,n])=>btn(id,icon(i,18)+n,id===active?'active':'')).join('');
  main.innerHTML = (storageOK?'':'<p class="warning">Browser storage unavailable. Changes are temporary. Export your log in Settings before closing.</p>') +
    (page==='workout'?phoneSync.banner()+dashboard():page==='program'?program():page==='insights'?insightsPage():page==='nutrition'?nutritionPage():progressPage());
  if(page==='nutrition') weighSummary();
  refreshDashboard();refreshPendingInputs();displayRelease();
}
function modal(title, body, onSave) {
  forgetScreen();stopSplit();dialog.classList.remove('floor-mode',"one-hand","immersive","focused");dialog.ontouchstart=dialog.ontouchend=null;
  dialog.innerHTML = `<div class="row modalhead"><h2 id="dialogTitle">${esc(title)}</h2>${btn('close',icon('x',21),'icon','Close')}</div>
    <form>${body}<div id="error" role="alert"></div></form>`;
  $('dialog form').onsubmit = event => {
    event.preventDefault();
    onSave?.(new FormData(event.target));
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const focus = $('dialog [autofocus]');
  if (focus) {focus.focus(); focus.select?.();}
}
const submit = text => `<button type="submit" class="primary wide">${text}</button>`;
function number(name, value, min=0, max=100, step=1, extra='') {
  return `<input type="number" name="${name}" inputmode="${step===1?'numeric':'decimal'}" min="${min}" max="${max}" step="${step}" value="${value}" required ${extra}>`;
}
function logDialog(e,shortcut='') {
  const {previous:latest,current} = records(state,e.id,week());
  const previous=profileResult(e,latest,week());
  const target = targetFor(e,previous);
  const plan=!current&&!draftSets(state,e,week()).length?actualSetPlan(e,target):null;
  const mixed = current ? new Set(current.weights).size>1 : !!target?.parts;
  const count = target?.reps ?? e.low;
  const source=!current&&previous&&!!previous.loadMode===assistanceEntry(e)?previous:null;
  const reusable=source&&quickRepeat(source,e.sets);
  modal(e.name,`
    <p>Week ${week()} · ${countText(e)}</p>
    ${exerciseTools(e)}${exerciseHint(e)}
    ${!current?btn('train:'+session().findIndex(item=>item.id===e.id),icon('play',15)+'Track one set at a time','track-link'):''}
    ${source&&!reusable?'<p class="hint">W'+source.week+' has a different set count, a miss or a special set. Track one set at a time to copy matching completed sets.</p>':''}
    ${target?`<p class="tip">Target &nbsp; ${targetText(e,target)}</p>`:''}
    <label id="same">${assistanceEntry(e)?'Assistance':current?.perHand&&pairFactor(e)===1?'Per hand':eachLabel(e)} (${unit()})${number('kg',entryLoad(e,current?.weights[0]??''),0,entryLoad(e,2000),.01,'placeholder="Enter actual weight" autofocus')}</label>
    <label class="checkbox"><input type="checkbox" id="vary" ${mixed?'checked':''}> Different weights per set</label>
    <div class="setlist">${Array.from({length:e.sets},(_,i)=>`<div class="setrow">
      <span>Set ${i+1}</span>
      <label class="vary">${unit()} ${number('kg'+i,entryLoad(e,current?.weights[i]??(mixed&&plan?plan[i].kg:'')),0,entryLoad(e,2000),.01,'aria-label="Weight for set '+(i+1)+'"')}</label>
      <div class="repcontrol"><span>Reps</span>
        ${btn('less:'+i,icon('minus',16),'icon','Subtract one rep from set '+(i+1))}
        ${number('rep'+i,current?.reps[i]??target?.parts?.[i]?.reps??count,0,999,1,'aria-label="Reps for set '+(i+1)+'"')}
        ${btn('moreRep:'+i,icon('plus',16),'icon','Add one rep to set '+(i+1))}
      </div>
    </div>${quickReps(i)}`).join('')}</div>
    ${editSpecial(current)}${rirControl(current?.rir)}${missChoice()}
    <p class="hint">Enter 0 reps for a missed set. For bodyweight lifts, log only added weight. ${assistanceEntry(e)?'Enter the machine assistance directly.':pairFactor(e)===2?'Enter the combined pair here. Targets and history are per hand.':'For dumbbells, enter weight per hand.'}</p>
    <label class="checkbox"><input type="checkbox" name="hold" ${current?.hold?'checked':''}> Repeat instead of increasing next week</label>
    ${submit(current?'Update lift':'Save lift')}
    ${current?btn('delete','Remove log','danger wide'):''}
  `,data=>{
    const weights = [], reps = [];
    for(let i=0;i<e.sets;i++){
      weights.push(readLoad(e,+data.get($('#vary').checked?'kg'+i:'kg')));
      reps.push(Number(data.get('rep'+i)));
    }
    const before=structuredClone(state);
    if(!checkLoad(e,weights)||!checkReps(e,reps))return;
    rememberMiss(e,data);
    forgetForm();
    logResult(state,e,day(),week(),weights,reps,data.has('hold'));pulse();
    const edited=records(state,e.id,week()).current;
    if(current?.rating) edited.rating=current.rating;
    if(current?.methods){edited.methods=current.methods;updateMethods(edited,data);}
    recordRir(e,data);
    if(current) edited.time=current.time;
    afterLift(e,!!current);if(!current)celebrateSet(e);
    save(recordMessage(e,current)||'Lift saved · '+followingWeek(e).short,before);
  });
  function toggle(fill=true) {
    const varying = $('#vary').checked;
    $('#same').hidden = varying;
    const input = $('#same input');
    input.disabled = varying;
    document.querySelectorAll('.vary').forEach(l=>{
      l.hidden=!varying;
      l.firstElementChild.disabled=!varying;
      if (fill&&varying && !l.firstElementChild.value) l.firstElementChild.value=input.value;
    });
  }
  toggle();
  // Populate newly visible fields before the bubbling input event saves them.
  $('#vary').oninput=()=>toggle();
  $('#vary').onchange=toggle;
  rememberScreen('log',e);rememberForm(logEntryKey(e,!!current));
  if(reusable)bindQuickRepeat(e,reusable,toggle);
  if(plan)bindActualSets(e,plan,toggle,shortcut);
  if (mixed&&!shortcut) $('input[name="kg0"]').focus();
  if (current) $('dialog [data-action="delete"]').onclick=()=>modal('Remove this log?',`<p>${esc(e.name)} · Week ${week()}. Future targets will be recalculated.</p>${submit('Remove log')}`,()=>{
    const before=structuredClone(state);
    recycleLift(current);
    state.history=state.history.filter(r=>r!==current);
    if(state.short) delete state.short[clockId()];
    save('Log removed',before);
  });
}
function options(e, i) {
  const where=clockId(),gym=prefs.gym;
  const r = records(state,e.id,week());
  const next=r.current?followingWeek(e):null;
  const target=r.current?null:targetFor(e,r.previous);
  const canSwap = e.choices?.length>1 && !draftSets(state,e,week()).length;
  modal(e.name,`
    <p>${muscles[e.muscle]} · ${countText(e)}</p>
    ${exerciseTools(e)}${exerciseHint(e)}
    ${btn('lift-config:'+i,'Machine & dumbbell entry','secondary wide')}${btn('precise:'+i,'Load options & next week','secondary wide')}${milestoneLabel(e,true)}${liftActions(e,i)}
    ${!r.current?btn('train:'+i,icon('play',15)+'Track one set at a time','track-link'):''}
    ${state.history.some(item=>item.id===e.id)?btn('chart:'+i,icon('trending-up')+'View progress','textbutton wide'):''}
    ${r.previous?`<p>Week ${r.previous.week} · ${summary(r.previous)}</p>`:''}
    ${next?`<p class="tip follow-week">${esc(next.text)}${next.why?'<br>'+esc(next.why):''}</p>`:target?`<p class="tip">Target · ${target.manual?'Review load':esc(targetText(e,target))}<br>${esc(target.why||'')}</p>`:''}
    ${!e.from ? btn('add:'+i,icon('plus')+'Add accessory to this exercise','secondary wide') : btn('remove:'+i,icon('trash-2')+'Retire accessory','danger wide')}
    ${canSwap?`<label>Default variation<select name="choice" ${r.current?'disabled':''}>${e.choices.map((n,j)=>{
      const paused=variationPaused(e,j);
      return `<option value="${j}" ${j===e.usual?'selected':''} ${paused&&j!==e.usual?'disabled':''}>${esc(n)}${paused?' · Paused':''}</option>`;
    }).join('')}</select></label>${r.current?'<p class="hint">This lift is logged. Change variations in a new week.</p>':''}`:''}
    ${e.from?`<p class="tip">${e.until===e.from+1?'One workout':'Weekly'} · ${nameOfDay(day())} · since week ${e.from}. ${state.links?.[e.id]?'Progression shared across days.':'Targets use this accessory’s own working sets.'}</p>`:""}${coachFields(e)}
    ${planStepFields(e.step)}
    <p class="hint">Use the smallest increase available for this lift. Each variation keeps separate targets.</p>${submit('Save settings')}
  `,data=>{
    if(where!==clockId()||gym!==prefs.gym||!session().some(x=>x.id===e.id)||$('#rf-conflict')||!currentStorage([key,coachKey]))return $('#error').textContent='Workout changed. Reopen your exercise.';
    if(data.has('choice')&&+data.get('choice')!==e.usual){
      const j=+data.get('choice');
      if(!e.choices?.[j]||variationPaused(e,j)||draftSets(state,e,week()).length||records(state,e.id,week()).current)
        return $('#error').textContent='That variation is unavailable this week. Check paused exercises or saved sets.';
    }
    if(!saveCoachFields(e,data,readGear)) return;
    const {step}=planWeights(data);
    if(step!==e.step){
      state.steps[e.id]=step;
      const change=state.revisions?.filter(x=>x.id===e.id&&x.w<=week()).sort((a,b)=>b.w-a.w)[0];
      if(change)change.step=state.steps[e.id];
    }
    if (data.has('choice') && +data.get('choice')!==e.usual) {
      state.choices[e.slot+'@'+week()]=Number(data.get('choice'));
      if(state.swaps) delete state.swaps[e.slot+'@'+week()];
    }
    save('Exercise settings saved');
  });
  bindGoalFields(e.id);
  const readGear=bindGearFields(e);
  bindPlanUnits();
}
function accessory(parent, abs = false, swap = null, template = null) {
  const bases = workout({...state,revisions:[]},day(),week()).filter(e=>!e.from);
  const muscle=template?.muscle??(abs?8:(parent??bases[0]).muscle);
  const source=swap?'-swap-'+swap.id:template?.key?'-library-'+template.key:template?'-suggest-'+muscle:'';
  const draftKey='accessory-'+clockId()+'-'+(parent?.slot||'main')+'-'+abs+source;
  const w=week(),workoutDay=nameOfDay(day()),plan=split()+'-day plan';
  modal(swap?'Swap this workout':'Add accessory',`
    <label>Attach to<select name="slot" id="slot" required>${bases.map(e=>`<option value="${e.slot}" ${parent?.slot===e.slot?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label>
    <label>Exercise name<input name="name" maxlength="60" required placeholder="e.g. Cable fly" value="${esc(template?.name??(abs?'Weighted Ab Crunch':''))}" autofocus></label>
    <label>Muscle group<select name="muscle" id="muscle" required>${muscles.map((m,i)=>`<option value="${i}" ${muscle===i?'selected':''}>${m}</option>`).join('')}</select></label>
    <div class="fields"><label>Sets${number('sets',Number(template?.sets??3),1,10)}</label><label>Min reps${number('low',Number(template?.low??(abs?15:10)),1,999)}</label><label>Max reps${number('high',Number(template?.high??(abs?15:12)),1,999)}</label></div>
    <div class="fields">${loadUnitPicker()}${planStep(1)}</div>
    ${planStart('startKg','Or log your first result at the gym')}
    <p id="step-hint" class="hint"></p>
    <label class="checkbox"><input type="checkbox" name="once" ${swap?'checked disabled':''}> This workout only${swap?' · replaces '+esc(swap.name):''}</label>
    <label id="accessory-start">Repeat from<select name="defer"><option value="0">Week ${w} · this week</option><option value="1">Week ${w+1} · next week</option></select></label>
    <p id="accessory-schedule" class="tip" aria-live="polite"></p>
    <p class="hint" id="accessory-progression">Each accessory builds reps, then adds your weight step after every set reaches the maximum. Choose a step up to 10% of a nonzero load.</p>${submit(swap?'Swap this workout':'Add recurring accessory')}
  `,data=>{
    const name=data.get('name').trim(), slot=data.get('slot'), low=+data.get('low'), high=+data.get('high');
    if(!name || low>high) return $('#error').textContent='Enter a name and a valid rep range.';
    const {step,startKg}=planWeights(data);
    const once=!!swap||data.has('once'),from=w+Number(!once&&data.get('defer')==='1'),until=once?w+1:Infinity;
    if(!bases.some(e=>e.slot===slot)||from>1000000||once&&until>1000000)return $('#error').textContent='Check the attachment and start week.';
    if(state.accessories.some(x=>x.slot===slot&&accessoryKey(x.name)===accessoryKey(name)&&Math.max(x.from,from)<Math.min(x.until??Infinity,until)))return $('#error').textContent='Already scheduled here. Use the existing accessory to keep its progression, or give this variation a distinct name.';
    const before=structuredClone(state);
    if(swap){
      if(records(state,swap.id,week()).current||draftSets(state,swap,week()).length)return $('#error').textContent='This lift has already started.';
      const {id,sets,step,low,high}=swap;
      state.revisions=(state.revisions||[]).filter(x=>x.id!==id||x.w!==week()).concat({id,sets,step,low,high,w:week(),pause:1});
    }
    state.accessories.push({...(once?{until}:{}),...exercise(name,+data.get('muscle'),low,high,step,+data.get('sets')),id:newAccessoryId(slot),slot,from,...(startKg!=null?{startKg}:{})});
    const k=template?.key;
    if(k)(prefs.moveKeys??={})[state.accessories.at(-1).id]=k;
    state.steps[state.accessories.at(-1).id]=step;
    forgetForm();storePrefs();save(once?'Saved for this workout':'Every '+workoutDay+' workout from week '+from,before);
  });
  const form=dialog.querySelector('form'),once=form.elements.once,defer=form.elements.defer;
  // Update dependent fields before the form records the input event.
  if(!template&&!abs&&!swap)$('#slot').oninput=()=>$('#muscle').value=bases[$('#slot').selectedIndex].muscle;
  rememberForm(draftKey);
  bindPlanUnits();
  const preview=()=>{
    if(!form.isConnected)return;
    if(swap)once.checked=true;
    const oneOff=once.checked,from=w+Number(!oneOff&&defer.value==='1');
    $('#accessory-start').hidden=defer.disabled=oneOff;
    $('#accessory-progression').hidden=oneOff;
    $('#dialog [type=submit]').textContent=swap?'Swap this workout':oneOff?'Add once':from>w?'Repeat from week '+from:'Add recurring accessory';
    $('#accessory-schedule').textContent=(oneOff?workoutDay+' · week '+w+' only':'Every '+workoutDay+' workout from week '+from+' until retired')+' · '+plan+'. Starting weight is a target. Log the lift when you train.';
    const fields=form.elements;
    $('#step-hint').textContent=fields.startKg.validity.valid&&fields.step.validity.valid?planWeightHint(planWeights(new FormData(form)),fields.loadUnit.value,!oneOff&&fields.high.value):'';
  };
  form.addEventListener('input',preview);
  form.addEventListener('reset',()=>queueMicrotask(preview));
  preview();
}
function rules() {
  modal('How targets work',`
    <p>Log each working set. Your next target uses the latest earlier result for that exercise in this workout.</p>
    <h3>Build reps, then weight</h3><p>If all sets reach the top of the range, add one weight step and restart at the lower end. Otherwise aim for one more rep than your lowest set, at the same weight.</p>
    <h3>When a set falls short</h3><p>Below the minimum, the app drops one step. With different weights it uses the lightest load at the low end of the range.</p>
    <h3>Adjust to your equipment</h3><p>Change the step under each lift’s menu. Increases above 10% of a nonzero load are held. For bodyweight movements, 0 means no added load.</p>
    <h3>Optional difficulty ratings</h3><p>Tap a rating again to clear it. Enable adaptive targets under Coaching & equipment to use ratings for progression. Review the new target in Next week.</p>
    ${btn('coaching','Coaching & equipment','secondary wide')}
    <p class="hint">Adapted from Wood Coaching, pp. 66–74. The exact steps, missed-set and mixed-weight rules are app defaults.</p>
    ${btn('close','Got it','primary wide')}`);
}
function settings() {
  modal('Settings',`${window.repflowSettings?.() ?? '<p>Kilograms (kg)</p><h3>Training split</h3>'}${switches()}
    <p>Each split saves its own week, targets and accessory lifts. Adjust the weight step in each exercise’s menu.</p>
    ${layoutButton()}
    ${btn('vault','Security & backup coverage','secondary wide')}${btn('layout-plus','Display & shortcuts','secondary wide')}
    ${btn('profile',icon('target')+'Profile & appearance','secondary wide')}
    ${btn('transfer',icon('download')+'Backup & phone transfer','secondary wide')}
    ${btn('training-prefs','Gym controls & units','secondary wide')}${btn('coaching',icon('zap')+'Coaching & equipment','secondary wide')}
    ${btn('schedule-setup',icon('calendar-days')+'Schedule & reminders','secondary wide')}
    ${btn('rules',icon('info')+'How targets work','secondary wide')}
    ${btn('privacy',icon('circle-check')+'Privacy lock','secondary wide')}
    ${btn('release',icon('zap')+'What’s new','secondary wide')}
    ${btn('check-data','Data checks & reminders','secondary wide')}${btn('migration','Phone migration checklist','secondary wide')}${backupHealth()}${window.repflowCloud?.panel() || ''}
    ${btn('recovery',icon('history')+'Recovery snapshots','secondary wide')}
    ${btn('csv',icon('download')+'Export workouts to CSV','secondary wide')}
    <h3 class="spaced">Local backup</h3><p>Backups include workouts, ratings, reps in reserve, goals and supersets. For settings, nutrition, health and measurements, create an encrypted archive. Photos stay on this device.</p>
    ${btn('backup',icon('download')+'Export backup','secondary wide')}
    ${btn('restore',icon('upload')+'Import backup','secondary wide')}
    <input type="file" id="file" accept=".json" hidden>`);
  $('#file').onchange = async event=>{
    const file=event.target.files[0];
    if(!file) return;
    try {
      if(file.size>20000000)throw Error();
      const restored=validate(JSON.parse(await file.text()));
      if(!event.target.isConnected||!dialog.open||$('#privacy-screen'))return;
      modal('Replace current data?',`${historyDiff(restored)}${selectiveButton(restored)}<p>Restore ${restored.history.length} logged lifts and both plans from the backup? This replaces your training log, ratings, goals and pairs. Device-only data stays here.</p>${submit('Restore backup')}`,()=>{
        if(!allowReplace(restored))return;stopClock();state=restored; storageOK=true; filter=''; save('Backup restored');
      });bindSelective(restored);
    } catch { $('#error').textContent='Choose a valid Repflow backup.'; }
  };
}
function validate(data) {
  const int = (v, min, max=1000000)=> Number.isInteger(v) && v>=min && v<=max;
  const val = (v,min=0,max=2000)=> Number.isFinite(v) && v>=min && v<=max;
  const okName = n=>typeof n==='string' && n.trim() && n.length<=60;
  const slot = s=>/^[36]-[0-5]-[0-4]$/.test(s) && plans[s[0]][s[2]]?.[s[4]];
  const id = s=>typeof s==='string' && /^[36]-[0-5]-[0-4]-([0-2]|a\d+)$/.test(s) && slot(s.slice(0,5));
  if(data.version!==1 || ![3,6].includes(data.split) ||
    ![3,6].every(n=>Array.isArray(data.positions[n]) && int(data.positions[n][0],1) && int(data.positions[n][1],0,n-1)) ||
    !Object.entries(data.steps).every(([s,v])=>id(s) && val(v,.01,50)) ||
    !Object.entries(data.choices).every(([s,v])=>/^[36]-\d-\d@\d+$/.test(s) && int(v,0,slot(s.slice(0,5)).alternatives.length)) ||
    !data.accessories.every(e=>id(e.id) && e.id.startsWith(e.slot+'-a') && slot(e.slot) && okName(e.name) && int(e.muscle,0,8) && int(e.sets,1,10) && int(e.low,1,999) && int(e.high,e.low,999) && val(e.step,.01,50) && int(e.from,1) && (e.startKg==null||val(e.startKg)) && (!e.until||int(e.until,e.from))) ||
    !data.history.every(r=>id(r.id) && okName(r.name) && int(r.day,0,5) && int(r.week,1) && int(r.muscle,0,8) && Number.isFinite(r.time) && [3,6].includes(r.split) && int(r.weights.length,1,10) && r.weights.length===r.reps.length && r.weights.every(w=>val(w)) && r.reps.every(n=>int(n,0,999)))) throw Error('Invalid data');
  // Only the workout schema can cross the import and backup boundary.
  const clean=fresh();
  clean.split=data.split;
  for(const n of [3,6]) clean.positions[n]=data.positions[n].slice(0,2);
  clean.choices={...data.choices};
  if(data.swaps) {
    for(const [k,v] of Object.entries(data.swaps)) {
      if(!/^[36]-\d-\d@\d+$/.test(k) || !int(v,0,slot(k.slice(0,5)).alternatives.length)) throw Error('Invalid swap');
    }
    clean.swaps={...data.swaps};
  }
  if(data.times) {
    for(const [k,v] of Object.entries(data.times)) {
      if(!/^(3-[012]|6-[0-5])@\d+$/.test(k)||!Number.isSafeInteger(v)||v<0) throw Error('Invalid time');
    }
    clean.times={...data.times};
  }
  clean.steps={...data.steps};
  clean.accessories=data.accessories.map(({id,slot,name,muscle,sets,low,high,step,from,until,startKg})=>{
    if(typeof slot!=='string' || !id.startsWith(slot+'-a') || (until!=null && !int(until,from))) throw Error('Invalid accessory');
    return {id,slot,name,muscle,sets,low,high,step,from,until,...(startKg!=null?{startKg}:{})};
  });
  clean.history=data.history.map(({id,name,muscle,day,week,split,weights,reps,hold,time,rating,rir,methods,loadMode,gymId,restBefore,perHand})=>({
    id,name,muscle,day,week,split,weights,reps,hold:!!hold,time,...(perHand===true&&loadMode!=='assisted'?{perHand:true}:{}),...(typeof gymId==='string'&&/^\d{1,20}$/.test(gymId)?{gymId}:{}),...(loadMode==="assisted"?{loadMode}:{}),...(ratings.includes(rating)?{rating}:{}),...(int(rir,0,5)?{rir}:{}),...(methods?{methods:validMethods(methods,reps.length)}:{}),...(restBefore!=null?{restBefore:validRests(restBefore,reps.length)}:{})
  }));
  planFields(data,clean,id,int,val);
  for(const [key,sets] of Object.entries(data.drafts || {})) {
    const [exerciseId,w,...extra]=key.split('@');
    if(extra.length || !id(exerciseId) || !int(+w,1) || String(+w)!==w) throw Error('Invalid draft');
    const exercise=workout({...clean,split:+exerciseId[0]},+exerciseId[2],+w).find(e=>e.id===exerciseId);
    if(!exercise || records(clean,exerciseId,+w).current || !Array.isArray(sets) ||
        !int(sets.length,1,exercise.sets-1) ||
        sets.some(set=>!Array.isArray(set)||set.length!==2||!val(set[0])||!int(set[1],0,999))) throw Error('Invalid sets');
    clean.drafts ??= {};
    clean.drafts[key]=sets;
    if(data.draftRest?.[key]!=null)(clean.draftRest??={})[key]=validRests(data.draftRest[key],sets.length);
    if(data.pendingMethods?.[key])(clean.pendingMethods??={})[key]=validMethods(data.pendingMethods[key],sets.length);
  }
  for(const [field,check] of [
    ['goals',(k,v)=>id(k)&&val(v,.01)],
    ['pairs',(k,v)=>id(k)&&id(v)&&v!==k&&k.slice(0,3)===v.slice(0,3)&&data.pairs[v]===k],
    ['short',(k,v)=>/^(3-[012]|6-[0-5])@\d+$/.test(k)&&Number.isSafeInteger(v)&&v>0&&v<=8640000000000000]
  ]) {
    if(!data[field]) continue;
    if(!Object.entries(data[field]).every(([k,v])=>check(k,v))) throw Error('Invalid '+field);
    clean[field]={...data[field]};
  }
  if(new Set(clean.history.map(r=>detailId(r,r.week))).size!==clean.history.length) throw Error('Duplicate lift');
  return clean;
}

let duration=90, remaining=90, deadline=0, timerUsed=false;
function tick() {
  watchTick();updateClocks();
  checkReminder();
  if(deadline) {
    remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    speakRest();
    if(!remaining) {
      deadline=0;
      rememberTimer();
      if(!dialog.open) toast('Rest complete');
      alertRest();restDetails();
      if(dialog.open && $('#clock')) timerDialog();
    }
  }
  const time = Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
  if ($('#clock')) $('#clock').textContent=time;
  const display=timerUsed?(remaining?time:'Done'):'Rest timer';
  if($('#timer').textContent!==display) $('#timer').innerHTML=icon('timer',18)+'<span>'+display+'</span>';
  $('#timer').classList.toggle('timing',timerUsed);
  updateRest(time);
}
function hitLift(i,confirmed=''){
  const e=session()[i];
  if(!e||records(state,e.id,week()).current||draftSets(state,e,week()).length)return;
  const target=targetFor(e,records(state,e.id,week()).previous);
  if(!target||target.manual)return logDialog(e);
  const pending=pendingInputs(e,i,localList(entryKey,{}));
  if(pending.length){
    const version=JSON.stringify([detailId(e),target,pending.map(x=>[x.key,x.time])]);
    if(confirmed!==version){
      modal('Unsubmitted entry',`<p>${esc(e.name)} · Week ${week()}</p>
        <p>Resume your draft to save what you actually lifted.</p>
        <div class="pending-inputs">${pending.map(x=>x.button).join('')}</div>
        <p class="tip">Target · ${esc(targetText(e,target))}</p>
        <p>Logging the target skips your draft. Undo the log to return to it.</p>
        ${btn('use-target','Log target instead','secondary wide')}`);
      const form=dialog.querySelector('form');
      form.querySelector('[data-action=use-target]').onclick=event=>{
        event.stopPropagation();
        if(!dialog.open||!form.isConnected||$('#privacy-screen'))return;
        if($('#rf-conflict')||!currentStorage([key,coachKey])||session()[i]?.id!==e.id||!pendingInputs(e,i,localList(entryKey,{})).length)
          return $('#error').textContent='Entry changed. Reopen the workout to check it.';
        hitLift(i,version);
      };
      return;
    }
  }
  const before=structuredClone(state);
  logResult(state,e,day(),week(),target.parts?.map(x=>x.kg)??Array(e.sets).fill(target.kg),target.parts?.map(x=>x.reps)??Array(e.sets).fill(target.reps));
  if(target.parts?.[0]?.side)records(state,e.id,week()).current.methods=target.parts.map(p=>p.side);
  pulse();afterLift(e,false);celebrateSet(e);
  return save(recordMessage(e)||'Target logged · '+followingWeek(e).short,before);
}
function timerDialog() {
  modal('Rest timer',`<div id="clock"></div>
  <div class="presets">${[60,90,120,180].map(n=>btn('duration:'+n,n+'s',duration===n?'active':'')).join('')}</div>
  ${btn('run',icon(deadline?'pause':'play')+(deadline?'Pause':remaining===duration||!remaining?'Start':'Resume'),'primary wide')}
  ${btn('reset',icon('rotate-ccw')+'Reset','secondary wide')}`);
  tick();
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-action]');
  if(!button||$('#privacy-screen')||button.closest('#rf-conflict')) return;
  const [action,arg]=button.dataset.action.split(':');
  if(runTool(action))return;
  $('#toast').classList.remove('show','undoable');
  $('#toast').replaceChildren();
  const i=Number(arg), e=session()[i];
  if(['split','day','next','prev','advance'].includes(action)) stopClock();
  switch(action) {
    case 'purge-health':case 'purge-drafts':case 'purge-guest':case 'purge-audit':return clearPrivate(action.split('-')[1]);
    case 'today-panel':return todayPanel();
    case 'home-layout':return homeLayout();
    case 'workout-menu':return workoutMenu();
    case 'date-session':return sessionDate();
    case 'station':return photoPanel(e);
    case 'extra-set':return extraSet(e);
    case 'simulate':return simulator(e);
    case 'performance':return performanceReport();
    case 'patterns':return patterns();
    case 'return-plan':return comeback();
    case 'stockroom':return stockroom();
    case 'health-import':return samsungPanel();
    case 'migration':return migrationChecklist();
    case 'daily-copies':return dailyCopies();
    case 'verify-json':return verifyWorkoutFile();
    case 'lift-config':return liftConfig(i);
    case 'rotate-lift':return shortRotation(i);
    case 'precise':return preciseLift(i);
    case 'exchange':return accessory(e,false,e);
    case 'last-miss':case 'beat':return quickActual(i,action==='last-miss');
    case 'lift-log':return liftLog(i);
    case 'rep-history':return showTargetHistory(i);
    case 'compare-sets':case 'compare-saved':return compareSets(i,action==='compare-saved');
    case 'hub':return toolsHub();
    case 'find-lift':return toolsHub(true);
    case 'week-preview':return previewNextWeek();
    case 'saved-preview':if(e&&records(state,e.id,week()).current)return previewNextWeek(i);return;
    case 'progression-list':return progressionList();
    case 'busy':return busyEquipment();
    case 'measured-history':return measuredHistory();
    case 'routines':return routines();
    case 'routine-open':return routineOpen(i,+button.dataset.action.split(':')[2]);
    case 'routine-day':return routineDay(i);
    case 'revise':return reviseLift(e);
    case 'distribute':return distribute(e);
    case 'accessory-groups':return accessoryGroups();
    case 'upcoming-accessories':return upcomingAccessories();
    case 'past-accessories':return pastAccessories();
    case 'carry':return carryOver();
    case 'pauses':return managePauses();
    case 'strategy':return progressionPanel(e);
    case 'star-lift':return favouriteLift(e);
    case 'training-prefs':return trainingPreferences();
    case 'future':return futureCalendar();
    case 'history-search':return searchLog();
    case 'restore-lift':return restoreLift(e);
    case 'fast-food':return fastFood();
    case 'food-tools':return foodTools();
    case 'growth':return growthDashboard();
    case 'cardio':return cardioHome();
    case 'intervals':return intervals();
    case 'timed-home':return timedHome();
    case 'new-timed':return newTimed();
    case 'timed-set':return timedSet(i);
    case 'recovery-day':return recoveryDay();
    case 'journey':return journey();
    case 'load-tool':return loadTool();
    case 'check-data':return checkData();
    case 'profile':case 'year':case 'weekly-coach':case 'muscle':case 'deload':case 'blocks':
    case 'transformation':case 'skip-photo':case 'wipe':case 'recipe':case 'scan':case 'meal-week':
    case 'pantry':case 'supplements':case 'taken':case 'transfer':case 'trash':case 'duplicates':case 'seal':case 'unseal':
      return studioAction(action,i);
    case 'add-load': {
      const input=$('#live-kg');input.value=round(Math.min(+input.max,+input.value+i));input.dispatchEvent(new Event('input',{bubbles:true}));return;
    }
    case 'library':return liftLibrary();
    case 'new-move':return editMove(i);
    case 'attach-move':return attachMove(i);
    case 'move-image':return moveImage(arg);
    case 'kit':return gymSetup();
    case 'readiness': case 'review-day': case 'return-mode': case 'order': case 'postpone': case 'fewer':
      return dailyAction(action,arg,button.dataset.action.split(':')[2]);
    case 'nutrition': case 'food-plan': case 'food-prev': case 'food-next': case 'food-add': case 'water': case 'water-edit':
    case 'meal-list': case 'shopping': case 'weigh': case 'body-trends': case 'compare-photos': return foodAction(action,i);
    case 'month': return monthReport();
    case 'trends': return trends();
    case 'awards': return awards();
    case 'records': return prHistory();
    case 'share-card': return shareWorkout();
    case 'csv': return csvExport();
    case 'view-sets': return viewLoggedSets(i);
    case 'edit-history': return editHistory(i);
    case 'privacy': return setupPrivacy();
    case 'lock-now': return lockScreen();
    case 'recovery': return recoveryList();
    case 'release': acknowledgeRelease();return releaseNotes();
    case 'dismiss-release': return acknowledgeRelease();
    case 'warmup': return warmup(e);
    case 'coaching': return coaching();
    case 'rate': return rateLift(e,i,+button.dataset.action.split(':')[2]);
    case 'due': case 'schedule-setup': case 'off-schedule': case 'calendar-file':
    case 'budget': case 'short-finish': case 'clear-budget': return plannerAction(action);
    case 'insights': case 'weekly': case 'report-prev': case 'report-next': case 'goal':
    case 'heat-prev': case 'heat-next': case 'heat-day': return insightsAction(action,i);
    case 'journal': case 'measure': case 'gallery': return journalAction(action);
    case 'train': startClock();return train(Number.isInteger(i)?i:nextExercise());
    case 'session-clock': return showSessionClock();
    case 'plates': return showPlates(e);
    case 'demo': return showDemo(e);
    case 'swap': return showSwap(e);
    case 'helper-close': return $('#helper').close();
    case 'recap': return recap();
    case 'chart': filter=e.id; page='progress'; dialog.close();render();return window.scrollTo(0,0);
    case 'skip-rest': return skipRest();
    case 'extend-rest': return addRest();
    case 'undo':
      if(undoSnapshot) {undoSettings?.();state=undoSnapshot;save('Change undone');}
      return;
    case 'unfinished': {
      const index=nextExercise();
      const row=$('.lift[data-index="'+index+'"]');
      row?.scrollIntoView({block:'center',behavior:'smooth'});
      row?.querySelector('.log')?.focus({preventScroll:true});
      return;
    }
    case 'less':case 'moreRep':{const input=$('input[name="rep'+i+'"]');if(input.value===''&&input.dataset.goal)input.value=input.dataset.goal;if(action==='less')input.stepDown();else input.stepUp();input.dispatchEvent(new Event('input',{bubbles:true}));return;}

    case 'workout': case 'program': case 'progress': return changePage(action);
    case 'close': return dialog.close();
    case 'split':
      viewedWeek=0;
      state.split=i; filter=''; return save();
    case 'next': case 'prev':
      position()[0]=Math.max(1,week()+(action==='next'?1:-1)); save(); return window.scrollTo(0,0);
    case 'advance':
      if(day()===split()-1) position()[0]++;
      position()[1]=(day()+1)%split(); save(); return window.scrollTo(0,0);
    case 'day':
      position()[1]=i; page='workout'; save(); return window.scrollTo(0,0);
    case 'log': return logDialog(e);
    case 'hit':return hitLift(i);
    case 'more': return options(e,i);
    case 'add': return accessory(e);
    case 'abs': return accessory(session().find(x=>x.name==='Standing Calf Raise'),true);
    case 'remove': {
      if(Object.keys(state.drafts||{}).some(k=>k.startsWith(e.id+'@') && Number(k.split('@')[1])>=week())) {
        return modal('Unfinished sets','<p>Finish or discard the saved sets for this accessory before retiring it.</p>'+btn('close','Got it','primary wide'));
      }
      const until=state.history.filter(r=>r.id===e.id).reduce((n,r)=>Math.max(n,r.week+1),week());
      return modal('Retire accessory?',`<p>Remove ${esc(e.name)} starting week ${until}? Saved lifts stay in Progress.</p>${submit('Retire accessory')}`,()=>{
        const before=structuredClone(state);
        state.accessories.find(a=>a.id===e.id).until=until;
        save('Retired from W'+until,before);
      });
    }
    case 'settings': return settings();
    case 'rules': return rules();
    case 'backup': {
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));
      a.download='repflow-'+new Date().toISOString().slice(0,10)+'.json';
      a.click();prefs.lastExport=dateKey();storePrefs();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return;
    }
    case 'restore': return $('#file').click();
    case 'timer': return timerDialog();
    case 'duration': duration=i; // fall through to reset
    case 'reset': skipRest();return timerDialog();
    case 'run':
      timerUsed=true;
      deadline=deadline?0:Date.now()+(remaining||duration)*1000;
      rememberTimer();
      return timerDialog();
  }
});
main.addEventListener('change',event=>{
  if(event.target.id==='diary-date'&&event.target.value&&event.target.checkValidity()) {diaryDate=event.target.value;render();}
  if(event.target.id==='filter') { filter=event.target.value; render(); }
});
dialog.addEventListener('close',()=>{if(!dialog.open){quickTracking=false;refreshPendingInputs();}if(pendingHealth)setTimeout(receiveHealth,0);});
window.addEventListener('storage',event=>{if(event.key===entryKey||event.key===null)refreshPendingInputs();});
window.addEventListener('pageshow',event=>{if(event.persisted)refreshPendingInputs();});
dialog.addEventListener('click',event=>{
  if(event.target===dialog && !dialog.matches(':hover')&&(!prefs.guardTaps||!trackingLift))dialog.close();
});
$('header [data-action="settings"]').innerHTML=icon('settings',20);
function bootRepflow(){
installWorkoutGuard();showAvatar();refreshMass();restoreTimer();
wakeScreen();
tick();
setInterval(tick,500);
setInterval(()=>{
  if($('#finish-live')&&finishTime())$('#finish-live').innerHTML=finishBanner();
  if($('[data-finish]'))$('[data-finish]').textContent=finishForecast();
  if($('.daily-tasks')&&!dialog.open)$('.daily-tasks').outerHTML=dueItems();
},30000);
render();
lockScreen();dailyCopy();receiveHealth();initScreen();
}
if(shieldActive()||[coachKey,foodKey].some(k=>observed.get(k)?.startsWith(encryptedPrefix))){
  document.body.inert=true;
  openDevice().then(()=>{document.body.inert=false;bootRepflow();}).catch(()=>{
    document.body.replaceChildren();document.body.inert=false;document.body.textContent='Could not open protected records. Keep this browser data intact. Reopen with the original profile and device key.';
  });
}else bootRepflow();
