'use strict';

// Queue positions are presentation only. Exercises keep their original workout IDs.
function queueIndices(list=session(),id=clockId()) {
  const ids=prefs.queue?.[id]||[];
  const rank=i=>{const n=ids.indexOf(list[i].id);return n<0?ids.length+i:n;};
  const busy=i=>Number(prefs.later?.[id]?.includes(list[i].id)||false);
  return list.map((_,i)=>i).sort((a,b)=>busy(a)-busy(b)||rank(a)-rank(b));
}
function queueEditor() {
  const list=session(),order=queueIndices(list);
  modal('Workout order',`<p>Reorder this workout only. Your log and future plan stay in place.</p>
    <div class="queue-list"></div>${submit('Save order')}${btn('default-order','Restore program order','secondary wide')}`,()=>{
      (prefs.queue??={})[clockId()]=order.map(i=>list[i].id);
      if(prefs.later) delete prefs.later[clockId()];
      storePrefs();dialog.close();render();
    });
  function draw() {
    $('.queue-list').innerHTML=order.map((i,n)=>`<div class="line"><b>${esc(list[i].name)}</b>
      ${btn('earlier:'+n,'↑','toolbtn','Move up',n===0)}${btn('later:'+n,'↓','toolbtn','Move down',n===order.length-1)}</div>`).join('');
  }
  draw();
  $('.queue-list').onclick=ev=>{
    const b=ev.target.closest('button');if(!b)return;
    const [dir,n]=b.dataset.action.split(':'),j=+n+(dir==='earlier'?-1:1);
    [order[n],order[j]]=[order[j],order[n]];draw();
  };
  $('[data-action="default-order"]').onclick=()=>{
    if(prefs.queue) delete prefs.queue[clockId()];
    if(prefs.later) delete prefs.later[clockId()];
    storePrefs();dialog.close();render();
  };
}
function moveLater(i) {
  const list=session(),id=list[i].id;
  const order=queueIndices(list).filter(n=>n!==i);
  const next=order.find(n=>priorityPlan().includes(n)&& !records(state,list[n].id,week()).current);
  if(next==null) return;
  (prefs.queue??={})[clockId()]=[...order,i].map(n=>list[n].id);
  const deferred=prefs.later??={};
  deferred[clockId()]=[...new Set([...(deferred[clockId()]||[]),id])];
  storePrefs();render();train(next);
}
function pendingOrder() {
  const list=session(),plan=priorityPlan(),later=prefs.later?.[clockId()]||[];
  const pending=queueIndices(list).filter(i=>plan.includes(i)&&!records(state,list[i].id,week()).current);
  const rank=i=>(later.includes(list[i].id)?4:0)+(draftSets(state,list[i],week()).length?0:1);
  return pending.sort((a,b)=>rank(a)-rank(b));
}
function quickReps(id) {
  return '<div class="quick-reps"><span>Fewer reps</span>'+[1,2,3].map(n=>btn('fewer:'+id+':'+n,'−'+n,'toolbtn','Subtract '+n+' from '+(id==='live'?'this set':'set '+(+id+1)))).join('')+'</div>';
}
function rirControl(value) {
  return `<label class="rir">Reps in reserve · last set<select name="rir"><option value="">Skip</option>${[0,1,2,3,4,5].map(n=>`<option value="${n}" ${value===n?'selected':''}>${n===5?'5+':n} left</option>`).join('')}</select></label>`;
}
function recordRir(e,data) {
  const r=records(state,e.id,week()).current;
  if(data.get('rir')) r.rir=+data.get('rir');
}
function suggestedRest(e) {
  const prev=records(state,e.id,week()).previous;
  const base=e.low<=8?120:e.low>=12?60:90;
  return prev?.rating==='Failed'||prev?.rating==='Difficult'||prev?.rir===0?(base>=120?180:120):prev?.rating==='Easy'?Math.max(60,base-30):base;
}
function selectedRest(e) {
  return prefs.weekRest?.[detailId(e)]??prefs.rest?.[e.id]??(prefs.autoSmart?'smart':(prefs.restDefault??(automaticRest?duration:0)));
}
function restSeconds(e) {
  const s=selectedRest(e);
  return s==='smart'?suggestedRest(e):+s;
}
function restSelect(e) {
  const s=selectedRest(e);
  return `<div class="restprefs"><label for="auto-rest">Rest for this lift</label><select id="auto-rest">
  <option value="smart" ${s==='smart'?'selected':''}>Smart · ${suggestedRest(e)}s</option>
  ${[0,...restOptions].map(t=>`<option value="${t}" ${s===t?'selected':''}>${t?t+' sec':'Off'}</option>`).join('')}</select></div>`;
}
function setLiftRest(e,value) {
  if(prefs.weekRest)delete prefs.weekRest[detailId(e)];
  prefs.restDefault??=automaticRest?duration:0;
  (prefs.rest??={})[e.id]=value==='smart'?value:+value;
  storePrefs();
  if(value==='0') skipRest();
}
function trackRest(e,extra=0) {
  const base=restSeconds(e),s=base?base+extra:0;
  if(!s) return skipRest();
  remaining=s;timerUsed=true;deadline=Date.now()+s*1000;
  rememberTimer();tick();
}
// The diary and Samsung imports store hundredths of an hour. One minute
// survives a round trip at that precision. Keep an untouched decimal exact.
function sleepFields(value,required=false){
  return `<div class="sleep-entry">
    <label id="sleep-decimal">Sleep (decimal hours)<input name="sleep" type="number" inputmode="decimal" step=".01" min="0" max="24" value="${Number.isFinite(value)?value:''}" ${required?'required':''}></label>
    <div class="fields" id="sleep-clock" hidden>
      <label>Sleep hours<input name="sleepH" type="number" inputmode="numeric" min="0" max="24" placeholder="0" disabled></label>
      <label>Minutes<input name="sleepM" type="number" inputmode="numeric" min="0" max="59" placeholder="0" disabled></label>
    </div>
    ${btn('sleep-format','Use hours & minutes','textbutton')}
    <p id="sleep-preview" role="status" class="hint"></p>
  </div>`;
}
function bindSleepFields(clock=false){
  const form=dialog.querySelector('form'),fields=form.elements;
  const decimal=fields.sleep,h=fields.sleepH,m=fields.sleepM,clear=fields.clearSleep;
  const required=decimal.required,button=form.querySelector('[data-action=sleep-format]');
  const preview=$('#sleep-preview'),original=decimal.value;
  function splitHours(){
    const minutes=Math.round(+decimal.value*60);
    h.value=decimal.value===''?'':Math.floor(minutes/60);
    m.value=decimal.value===''?'':minutes%60;
  }
  function update(){
    const remove=!!clear?.checked;
    $('#sleep-decimal').hidden=clock;
    $('#sleep-clock').hidden=!clock;
    button.textContent=clock?'Use decimal hours':'Use hours & minutes';
    button.disabled=decimal.disabled=remove;
    h.disabled=m.disabled=!clock||remove;
    decimal.required=required&&!clock;
    h.required=required&&clock&&m.value==='';
    m.setCustomValidity('');
    if(clock&&!remove){
      const total=+h.value*60+(+m.value);
      if(total>1440)m.setCustomValidity('Enter up to 24 hours in total.');
      if(!h.value&&!m.value)decimal.value='';
      else if(h.validity.valid&&m.validity.valid&&(decimal.value===''||Math.round(+decimal.value*60)!==total))
        decimal.value=original!==''&&Math.round(+original*60)===total?original:round(total/60);
    }
    const blank=decimal.value===''&&!decimal.validity.badInput;
    const valid=decimal.validity.valid&&h.validity.valid&&m.validity.valid;
    const duration=dayMetricText('sleep',Math.round(+decimal.value*60));
    preview.textContent=remove?'This removes only the sleep total for this date.':
      blank&&!h.value&&!m.value&&!h.validity.badInput&&!m.validity.badInput?(required?'Enter your sleep duration.':'Leave blank to keep the saved reading.'):
      !valid?(clock?'Use whole hours and 0–59 minutes, up to 24 hours total.':'Use 0–24 hours with up to two decimal places.'):
      duration+' · '+decimal.value+' hours';
    if(form.querySelector('#sleep-wake'))form.querySelector('[type=submit]').disabled=!remove&&(!valid||blank||decimal.value===original);
  }
  button.onclick=()=>{
    const invalid=[decimal,h,m].find(input=>!input.disabled&&!input.validity.valid&&!input.validity.valueMissing);
    if(invalid){invalid.reportValidity();return;}
    clock=!clock;
    if(clock)splitHours();else h.value=m.value='';
    update();
  };
  decimal.oninput=h.oninput=m.oninput=update;
  if(clear)clear.onchange=()=>{update();form.querySelector('[type=submit]').textContent=clear.checked?'Remove saved sleep':'Save sleep';};
  if(clock)splitHours();
  update();
}
function editSleep(on){
  const old=foodDay(on).sleep;
  modal('Sleep duration',`<h3 id="sleep-wake">Woke up · ${esc(dayLabel(on))} · ${esc(on)}</h3>
    ${sleepFields(old)}
    ${Number.isFinite(old)?'<label class="checkbox"><input type="checkbox" name="clearSleep"> Remove sleep for this date</label>':''}
    <p class="hint">Enter zero for a sleepless night. Sleep stages and other readings stay unchanged.</p>
    ${submit('Save sleep')}${btn('sleep-back','Back to calendar','textbutton wide')}`,async data=>{
      if(!form.isConnected||!dialog.open||form.inert||$('#privacy-screen'))return;
      if(on>dateKey()||$('#rf-conflict')||!currentStorage([foodKey])||foodDay(on).sleep!==old)
        return $('#error').textContent='Your diary changed. Reopen the calendar to check the latest reading.';
      const remove=data.has('clearSleep');
      if(!remove&&!data.get('sleep'))return;
      const entry={...foodDay(on)};
      if(remove)delete entry.sleep;else entry.sleep=+data.get('sleep');
      const revision=Date.now();
      form.inert=true;
      try{
        const text=JSON.stringify({...food,days:{...food.days,[on]:entry},healthRevision:revision});
        if(shieldActive())await queueDevice([[foodKey,text]]);else updateStored(foodKey,text);
      }catch{
        form.inert=false;
        if(form.isConnected)$('#error').textContent='Could not save sleep. Check storage and any other Repflow windows.';
        return;
      }
      food.days[on]=entry;food.healthRevision=revision;
      render();
      if(form.isConnected&&dialog.open&&!$('#privacy-screen'))recoveryCalendar(on);
    });
  const form=dialog.querySelector('form');
  form.querySelector('[data-action=sleep-back]').onclick=()=>recoveryCalendar(on);
  bindSleepFields(true);
}
function dailyCheck() {
  const on=dateKey(),data=foodDay(on),old=data.sleep;
  modal('Daily check-in',`<p>Wake date · ${dayLabel(on)} · saved on this device</p>
    <label>First name · optional<input name="firstName" maxlength="24" value="${esc(prefs.firstName||'')}" placeholder="For your daily greeting"></label>
    ${sleepFields(old,true)}
    ${[['energy','Energy',['Very low','Low','Average','High','Very high']],['sore','Soreness',['None','Mild','Moderate','High','Very high']]].map(([id,title,options])=>`<label>${title}<select name="${id}">${options.map((name,n)=>`<option value="${n}" ${(data[id]??2)===n?'selected':''}>${name}</option>`).join('')}</select></label>`).join('')}
    ${checkInExtras(data)}<p class="hint">A personal summary of sleep, energy and soreness. Stress and motivation count when provided. It never changes your weights or measures medical fitness.</p>${submit('Save check-in')}`,form=>{
      if($('#privacy-screen')||!dialog.open)return;
      if(dateKey()!==on||foodDay(on).sleep!==old||$('#rf-conflict')||!currentStorage([foodKey,coachKey]))return $('#error').textContent='Your date or diary changed. Reopen the check-in.';
      prefs.firstName=form.get('firstName').trim();storePrefs();
      const today=foodDay(on,true);
      if(old!==+form.get('sleep'))food.healthRevision=Date.now();
      for(const k of ['sleep','energy','sore']) today[k]=+form.get(k);
      for(const k of ['stress','motivation'])today[k]=form.get(k)===''?null:+form.get(k);
      today.areas=muscles.map((_,i)=>form.get('sore'+i)===''?null:+form.get('sore'+i));
      if(saveFood()) {dialog.close();render();}
    });
  bindSleepFields();
}
function readiness() {
  const d=foodDay(dateKey());
  if(d.energy==null||d.sleep==null)return null;
  const values=[Math.min(1,d.sleep/8),d.energy/4,(4-d.sore)/4];
  if(d.stress!=null)values.push((4-d.stress)/4);
  if(d.motivation!=null)values.push(d.motivation/4);
  return Math.round(100*values.reduce((a,b)=>a+b,0)/values.length);
}
function finishForecast() {
  const plan=priorityPlan(),list=session();
  const past=Object.entries(state.times||{}).filter(([k,v])=>k.startsWith(split()+'-'+day()+'@')&&+k.split('@')[1]<week()&&v>=300000&&v<18000000)
    .map(([k,v])=>{
      const w=+k.split('@')[1],rows=state.history.filter(r=>r.split===split()&&r.day===day()&&r.week===w);
      if(!rows.length||rows.length<session(day(),w).length&&!state.short?.[k]) return null;
      return v/60000/rows.reduce((s,r)=>s+r.reps.length,0);
    }).filter(Boolean).sort((a,b)=>a-b);
  let minutes=0;
  for(const i of plan) {
    const e=list[i];
    if(records(state,e.id,week()).current) continue;
    const sets=e.sets-draftSets(state,e,week()).length;
    minutes+=past.length?sets*past[Math.floor(past.length/2)]:1+sets*(.75+restSeconds(e)/60);
  }
  if(!minutes||state.short?.[clockId()]) return 'Done';
  const finish=new Date(Date.now()+minutes*60000).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
  return '~'+Math.ceil(minutes)+' min · '+finish;
}
function sessionAdvice() {
  const list=session(),r=readiness();
  const today=dateKey();
  const recent=state.history.filter(x=>x.split===split()&&x.week<=week()&&x.reps.some(Boolean)&&Number.isFinite(new Date(x.time).getTime())&&dayOf(x)<=today).reduce((t,x)=>Math.max(t,x.time),0);
  if(recent && Date.now()-recent>=14*86400000 && !prefs.returnMode?.[clockId()]) return 'Back after a break? Review lighter starting loads for today.';
  if(r!=null && r<50) return 'Low check-in score. Review the session or try a shorter plan.';
  for(const i of pendingOrder()) {
    const e=list[i];
    const tip=liftAdvice(e);
    if(tip) return e.name+' · '+tip;
  }
  for(const e of list) {
    const goal=state.goals?.[e.id];
    if(goal) return e.name+' · '+goalForecast(e.id,goal);
  }
  return prefs.returnMode?.[clockId()]?'Return mode is on for this workout.':'View today’s targets and return mode';
}
function dailyPanel() {
  const h=new Date().getHours(),score=readiness(),stats=activityStats();
  return `<section class="day-brief">
    <div class="line"><b>Good ${h<12?'morning':h<18?'afternoon':'evening'}${prefs.firstName?', '+esc(prefs.firstName):''}</b>
      ${btn('readiness',score==null?'Check in':score+'% check-in','check-pill','Daily check-in')}</div>
    <div class="brief-stats"><span>${icon('clock-3',14)}<span data-finish>${finishForecast()}</span></span><span>${icon('zap',14)}${stats.streak} wk streak</span><span>${icon('trophy',14)}${stats.records} PRs this month</span></div>
    ${btn('review-day','<span>'+esc(sessionAdvice())+'</span>'+icon('chevron-right',17),'brief-link')}
  </section>`;
}
function reviewDay(initial='all') {
  const id=clockId(),active=!!prefs.returnMode?.[id],list=session(),planned=priorityPlan();
  const entries=localList(entryKey,{}),later=prefs.later?.[id]||[];
  const version=(e,i,store)=>JSON.stringify([e.id,!!records(state,e.id,week()).current,draftSets(state,e,week()).length,
    pendingInputs(e,i,store).map(x=>[x.key,x.time])]);
  const rows=queueIndices(list).map(i=>{
    const e=list[i],{previous,current}=records(state,e.id,week()),saved=draftSets(state,e,week()).length;
    const links=pendingInputs(e,i,entries),review=recentComparison(e),advice=liftAdvice(e,review);
    const t=targetFor(e,previous),prior=profileResult(e,previous,week());
    const otherSetup=prior&&((prior.gymId||'')!==(gymProfile()?.key||'')||recordedMachine(prior)!==(prefs.fine?.[e.id]?.setup||'')||
      !!prior.loadMode!==assistanceEntry(e)||!!prior.perHand!==(!assistanceEntry(e)&&[1,2].includes(prefs.pairEntry?.[e.id])));
    const last=prior?[prior.id!==e.id?'Linked lift':'',otherSetup?'Different setup':'','W'+prior.week+' D'+(prior.day+1),summary(prior)].filter(Boolean).join(' · '):
      previous?'No earlier log for this setup':'No earlier log';
    const status=[current?'Complete':saved?saved+' of '+e.sets+' sets saved':'To do',links.length?'Unsubmitted':'',
      !current&&later.includes(e.id)?'Later':'',!current&&!planned.includes(i)?'Outside time plan':'',e.from?'Accessory':''].filter(Boolean);
    const target=current?'Logged · '+summary(current):saved?'Set '+(saved+1)+' · '+nextSetPreview(e):
      t?'Target · '+targetText(e,t)+(t.manual?' · check equipment':''):'Set starting weight · '+range(e)+' reps';
    const actions=links.length?links.map(x=>x.button).join(''):current?'':btn('train:'+i,saved?'Resume set '+(saved+1):'Start set 1','toolbtn');
    return {i,remaining:!current,draft:!!(saved||links.length),version:version(e,i,entries),
      html:`<div class="plan-item review-lift" data-lift="${i}">
        <small>${status.join(' · ')}</small><h3>${esc(e.name)}</h3>
        <p>Last · ${esc(last)}</p><strong>${esc(target)}</strong>
        ${!current&&t?'<p class="hint">'+odds(e,t,week())+'</p>':''}
        <div class="review-actions">${actions}${btn('review-card:'+i,'Sets &amp; targets','toolbtn')}</div>
        ${advice?'<p class="tip">'+esc(advice)+'</p>':''}${trendDetails(review)}</div>`};
  });
  const filters=[['all','All',rows.length],['remaining','Remaining',rows.filter(x=>x.remaining).length],['draft','Drafts',rows.filter(x=>x.draft).length]];
  modal('Today’s plan',`<p>${esc(nameOfDay(day()))} · Week ${week()} · ${finishForecast()}</p>
    <div class="review-filters" role="group" aria-label="Show lifts">${filters.map(([key,name,n])=>btn('review-filter:'+key,name+' · '+n,'toolbtn')).join('')}</div>
    <p id="review-status" class="hint" role="status"></p>
    <div id="review-lifts">${rows.map(x=>x.html).join('')}</div>
    <p class="hint">Time uses your median minutes per set for completed sessions of this workout, or set and rest estimates until there’s enough history.</p>
    <h3>Return after a break</h3>
    <p>Optional 10% reduction from your previous working load, rounded down to your equipment step. Applies to unstarted lifts for this session only. Review before logging.</p>
    ${btn('return-mode',active?'Turn off return mode':'Use lighter targets today','secondary wide')}
    ${btn('order','Reorder exercises','secondary wide')}`);
  const form=$('#dialog form'),items=[...form.querySelectorAll('.review-lift')];
  let selected=initial;
  function show(filter){
    selected=filter;
    items.forEach((item,n)=>item.hidden=filter!=='all'&&!rows[n][filter]);
    for(const b of form.querySelectorAll('.review-filters button'))b.setAttribute('aria-pressed',String(b.dataset.action==='review-filter:'+filter));
    const count=items.filter(x=>!x.hidden).length;
    $('#review-status').textContent=count?count+' lift'+(count===1?'':'s')+' · '+(active?'Return mode on':'Workout order'):
      filter==='draft'?'No saved sets in progress or unsubmitted entries.':filter==='remaining'?'No remaining lifts.':'No lifts scheduled.';
  }
  show(initial);
  form.onclick=event=>{
    const button=event.target.closest('button[data-action]');if(!button)return;
    const [action,arg]=button.dataset.action.split(':');
    if(action==='review-filter'){event.stopPropagation();return show(arg);}
    if(!button.closest('.review-lift')&&!['return-mode','order'].includes(action))return;
    if(!dialog.open||$('#privacy-screen')||$('#rf-conflict')||!currentStorage([key,coachKey]))return event.stopPropagation();
    const i=+arg,e=session()[i];
    if(clockId()!==id||(button.closest('.review-lift')&&(!e||version(e,i,localList(entryKey,{}))!==rows.find(x=>x.i===i)?.version))){
      event.stopPropagation();reviewDay(selected);
      $('#review-status').textContent='Workout changed. Review the refreshed list before continuing.';return;
    }
    if(action==='review-card'){event.stopPropagation();openWorkoutCard(i);}
  };
}
function dailyAction(action,arg,extra) {
  if(action==='order') return queueEditor();
  if(action==='postpone') return moveLater(+arg);
  if(action==='readiness') return dailyCheck();
  if(action==='review-day') return reviewDay();
  if(action==='return-mode') {
    const selected=$('.review-filters [aria-pressed=true]')?.dataset.action.split(':')[1];
    const modes=prefs.returnMode??={};modes[clockId()]=!modes[clockId()];
    storePrefs();render();return reviewDay(selected);
  }
  if(action==='fewer') {
    const input=arg==='live'?$('#live-reps'):$('[name="rep'+arg+'"]');
    const base=input.value===''&&input.dataset.goal?+input.dataset.goal:+input.value;
    input.value=Math.max(0,base-Number(extra));input.dispatchEvent(new Event('input',{bubbles:true}));
  }
}
