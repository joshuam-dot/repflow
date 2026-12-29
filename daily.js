'use strict';

// Queue positions are presentation only. Exercises keep their original workout IDs.
function queueIndices(list=session()) {
  const ids=prefs.queue?.[clockId()]||[];
  const rank=i=>{const n=ids.indexOf(list[i].id);return n<0?ids.length+i:n;};
  const busy=i=>Number(prefs.later?.[clockId()]?.includes(list[i].id)||false);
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
function dailyCheck() {
  const data=foodDay(dateKey());
  modal('Daily check-in',`<p>${dayLabel(dateKey())} · saved on this device</p>
    <label>First name · optional<input name="firstName" maxlength="24" value="${esc(prefs.firstName||'')}" placeholder="For your daily greeting"></label>
    <label>Sleep last night (hours)${number('sleep',data.sleep??'',0,24,.01)}</label>
    ${[['energy','Energy',['Very low','Low','Average','High','Very high']],['sore','Soreness',['None','Mild','Moderate','High','Very high']]].map(([id,title,options])=>`<label>${title}<select name="${id}">${options.map((name,n)=>`<option value="${n}" ${(data[id]??2)===n?'selected':''}>${name}</option>`).join('')}</select></label>`).join('')}
    ${checkInExtras(data)}<p class="hint">A personal summary of sleep, energy and soreness. Stress and motivation count when provided. It never changes your weights or measures medical fitness.</p>${submit('Save check-in')}`,form=>{
      prefs.firstName=form.get('firstName').trim();storePrefs();
      const today=foodDay(dateKey(),true);
      for(const k of ['sleep','energy','sore']) today[k]=+form.get(k);
      for(const k of ['stress','motivation'])today[k]=form.get(k)===''?null:+form.get(k);
      today.areas=muscles.map((_,i)=>form.get('sore'+i)===''?null:+form.get('sore'+i));
      if(saveFood()) {dialog.close();render();}
    });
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
  const recent=state.history.filter(x=>x.split===split()&&x.reps.some(Boolean)).reduce((t,x)=>Math.max(t,x.time),0);
  if(recent && Date.now()-recent>=14*86400000 && !prefs.returnMode?.[clockId()]) return 'Back after a break? Review lighter starting loads for today.';
  if(r!=null && r<50) return 'Low check-in score. Review the session or try a shorter plan.';
  for(const e of list) {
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
function reviewDay() {
  const active=!!prefs.returnMode?.[clockId()];
  modal('Today’s plan',`<p>${nameOfDay(day())} · Week ${week()} · ${finishForecast()}</p>
    <p class="hint">Time uses your median minutes per set for completed sessions of this workout, or set and rest estimates until there’s enough history.</p>
    ${queueIndices().map(i=>{
      const e=session()[i],{previous,current}=records(state,e.id,week()),t=targetFor(e,previous),advice=liftAdvice(e);
      return `<div class="plan-item"><b>${esc(e.name)}</b><p>Last · ${previous?summary(previous):'No earlier log'}</p>
        <strong>${current?'Logged · '+summary(current):t?'Target · '+targetText(e,t)+(t.manual?' · check equipment':''):'Set starting weight · '+range(e)+' reps'}</strong>
        ${!current&&t?'<p class="hint">'+odds(e,t,week())+'</p>':''}
        ${advice?'<p class="tip">'+esc(advice)+'</p>':''}</div>`;
    }).join('')}
    <h3>Return after a break</h3>
    <p>Optional 10% reduction from your previous working load, rounded down to your equipment step. Applies to unstarted lifts for this session only. Review before logging.</p>
    ${btn('return-mode',active?'Turn off return mode':'Use lighter targets today','secondary wide')}
    ${btn('order','Reorder exercises','secondary wide')}`);
}
function dailyAction(action,arg,extra) {
  if(action==='order') return queueEditor();
  if(action==='postpone') return moveLater(+arg);
  if(action==='readiness') return dailyCheck();
  if(action==='review-day') return reviewDay();
  if(action==='return-mode') {
    const modes=prefs.returnMode??={};modes[clockId()]=!modes[clockId()];
    storePrefs();render();return reviewDay();
  }
  if(action==='fewer') {
    const input=arg==='live'?$('#live-reps'):$('[name="rep'+arg+'"]');
    const base=input.value===''&&input.dataset.goal?+input.dataset.goal:+input.value;
    input.value=Math.max(0,base-Number(extra));input.dispatchEvent(new Event('input',{bubbles:true}));
  }
}
