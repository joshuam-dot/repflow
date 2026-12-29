'use strict';

let viewedWeek=0,heatOffset=0;
const fmtKg=n=>round(n).toLocaleString('en-GB')+' kg';
const latestWeek=()=>state.history.reduce((w,r)=>r.split===split()?Math.max(w,r.week):w,0);
const estimate=r=>r.loadMode?0:Math.max(0,...r.reps.map((n,i)=>n>0&&n<=10?round(r.weights[i]*(n===1?1:1+n/30)):0));
const tonnage=r=>r.loadMode?0:r.reps.reduce((s,n,i)=>{const m=r.methods?.[i];return s+(m?.kind==='sides'?m.left*m.lr+m.right*m.rr:n*r.weights[i]);},0);
const percent=n=>(n>0?'+':'')+round(n*100)+'%';
function weeklyData(w) {
  const rows=state.history.filter(r=>r.split===split()&&r.week===w);
  const volume=muscles.map(()=>({kg:0,sets:0}));
  let total=0,done=0,time=0,prs=0,progressing=0,compared=0,short=0;
  const flat=[],down=[],changes=[];
  for(let d=0;d<split();d++) {
    const key=split()+'-'+d+'@'+w;
    if(session(d,w).every(e=>rows.some(r=>r.id===e.id))) done++;
    else if(state.short?.[key] && rows.some(r=>r.day===d)) {short++;done++;}
    time+=key===clockId()?elapsedMs():state.times?.[key]||0;
  }
  for(const r of rows) {
    const group=volume[r.muscle];
    total+=tonnage(r);group.kg+=tonnage(r);
    group.sets+=r.reps.filter(n=>n>0).length;
    const m=liftMilestones(state.history,r.id,w);
    if(m.record) prs++;
    if(m.plateau) flat.push(r.name);
    const prev=records(state,r.id,w).previous;
    if(!prev) continue;
    compared++;
    const a=estimate(prev),b=estimate(r);
    if(a&&b&&prev.week===w-1) changes.push(b/a-1);
    const score=x=>[Math.max(0,...x.weights.map((kg,i)=>x.reps[i]?kg:0)),x.reps.reduce((s,n)=>s+n,0)];
    const compare=(x,y)=>score(x)[0]-score(y)[0]||score(x)[1]-score(y)[1];
    if(compare(r,prev)>0) progressing++;
    const older=records(state,r.id,prev.week).previous;
    if(older && !r.hold && !prev.hold && r.weights.length===prev.weights.length && prev.weights.length===older.weights.length &&
       compare(r,prev)<0 && compare(prev,older)<0) down.push(r.name);
  }
  const strength=changes.length?percent(changes.reduce((a,b)=>a+b,0)/changes.length):'—';
  return {rows,total,done,time,prs,progressing,compared,flat,down,volume,strength,short};
}
function reportPanel(w,report) {
  const {rows,total,done,time,prs,progressing,compared,flat,down,strength,short}=report;
  const stats=[[done+'/'+split(),'Workouts'],[fmtKg(total),'Volume'],[strength,'Est. strength'],[prs,'New records'],[time?clockFormat(time):'—','Tracked time'],[progressing+'/'+compared,'Improving']];
  return `<section class="panel week-report">
    <div class="weeknav"><h2>Week ${w} report</h2><div>${btn('report-prev',icon('chevron-left'),'icon','Earlier report',w<=1)}${btn('report-next',icon('chevron-right'),'icon','Later report',w>=Math.max(week(),latestWeek()))}</div></div>
    <div class="metrics">${stats.map(([stat,label])=>`<div><strong>${stat}</strong>${label}</div>`).join('')}</div>
    ${!rows.length?'<p>Log your first working sets this week to build your report.</p>':''}
    ${short?'<p>Includes '+short+' short session(s).</p>':''}
    ${down.length?'<p class="tip"><b>Consider a lighter week</b><br>Performance fell twice in a row on '+esc(down.join(', '))+'. Review your last three sessions before changing loads. Targets are unchanged.</p>':''}
    ${flat.length?'<p>Plateau · '+flat.length+' / '+rows.length+' · '+esc(flat.join(', '))+'. Check your weight step and notes.</p>':rows.length?'<p>No three-week plateaus detected.</p>':''}
    <details><summary>How to read your report</summary><p>Each program week counts finished lifts. Strength averages changes in estimated maximum for matching lifts from the previous week. A dash means no comparison yet. Improvement compares heaviest successful weight then total reps with your previous log. A flat result for three weeks flags a plateau.</p></details></section>`;
}
function volumePanel(volume) {
  const peak=Math.max(1,...volume.map(v=>v.sets));
  return `<section class="panel"><h2>Volume by muscle</h2><p>Week ${viewedWeek} · primary muscle only</p>
    ${volume.map((v,i)=>`<div class="volume-row"><span>${muscles[i]}</span><progress value="${v.sets}" max="${peak}"></progress><b>${v.sets}${prefs.volumeGoals?.[split()]?.[i]!=null?'/'+prefs.volumeGoals[split()][i]:''} sets</b><span>${fmtKg(v.kg)}</span></div>`).join('')}
    <p class="hint">Logged kg × reps. Uses added weight for bodyweight lifts and per-hand values for dumbbells. Missed sets count as zero.</p></section>`;
}
function strengthHistory(rows) {
  const points=rows.filter(estimate).slice(0,8).reverse();
  if(!points.length) return '<p class="hint">Estimated max needs a weighted set of 1–10 reps.</p>';
  return `<div class="max-line"><b>Estimated one-rep max</b>${points.map(r=>`<span>W${r.week} · ${fmtKg(estimate(r))}</span>`).join('')}</div>`;
}
function comparePanel() {
  const today=new Date(),current=new Map();
  for(const r of state.history) if(r.split===split()&&estimate(r)&&(!current.has(r.id)||r.time>current.get(r.id).time)) current.set(r.id,r);
  function change(r,n) {
    const month=new Date(today.getFullYear(),today.getMonth()-n,1);
    const past=state.history.filter(x=>x.id===r.id && x.time<r.time && dateKey(new Date(x.time)).slice(0,7)===dateKey(month).slice(0,7)).sort((a,b)=>b.time-a.time).find(estimate);
    return past && new Date(r.time)>=new Date(today.getFullYear(),today.getMonth(),1)?percent(estimate(r)/estimate(past)-1):'—';
  }
  return `<section class="panel"><h2>Strength comparison</h2>
    <p>Latest estimated one-rep max · change from one and three calendar months ago</p>
    ${current.size?`<div class="comparison"><b>Lift</b><b>Latest</b><b>1 mo</b><b>3 mo</b>
    ${[...current.values()].map(r=>`<span>${esc(r.name)}<small>Day ${r.day+1} · ${dayLabel(dateKey(new Date(r.time)))}</small></span><strong>${fmtKg(estimate(r))}</strong><span>${change(r,1)}</span><span>${change(r,3)}</span>`).join('')}</div>`:'<p>Log a weighted set of 1–10 reps to start comparing.</p>'}
    <details><summary>About estimates</summary><p>Best estimate per lift from logged sets. A single rep uses the actual load. For 2–10 reps the Epley estimate is kg × (1 + reps / 30). This is a trend, not a test target. Comparisons need a log this month and in the comparison month. See Progress for week-by-week values.</p></details></section>`;
}
function goalName(id){
  return state.history.find(r=>r.id===id)?.name||session(+id[2]).find(e=>e.id===id)?.name||state.accessories.find(e=>e.id===id)?.name||
    [plans[split()][+id[2]][+id[4]].name,...plans[split()][+id[2]][+id[4]].alternatives][+id[6]]||'Exercise';
}
function goalPanel() {
  const goals=Object.entries(state.goals||{}).filter(([id])=>+id[0]===split());
  return `<section class="panel"><div class="row"><h2>Strength goals</h2>${btn('goal',icon('plus',16)+'Goal','textbutton')}</div>
    ${goals.map(([id,target],i)=>{
      const name=goalName(id),history=goalHistory(id),{best,kg,perHand}=history;
      const mixed=best&&!!best.perHand!==perHand;
      const progress=(mixed?loggedLoad(best,kg):displayLoad(kg))+' / '+loggedLoad({perHand},target);
      const reps=best&&Math.max(...best.reps.filter((_,j)=>best.weights[j]===kg));
      return `<div class="goal-row"><div class="row"><b>${esc(name)} · D${+id[2]+1}</b>${btn('goal:'+i,icon('pencil',16),'icon','Edit goal')}</div>
        <progress aria-label="${esc(name)} goal" max="${target}" value="${Math.min(kg,target)}"></progress>
        <p>${kg>=target?'Reached · ':''}${esc(progress)}</p>
        ${best?'<p class="hint">Best · '+dayOf(best)+' · W'+best.week+' · '+reps+' rep'+(reps===1?'':'s')+(mixed?' · Different load type':'')+'</p>':''}
        <p class="hint">${esc(goalForecast(id,target,history))}</p>${paceRange(id,target,history)}</div>`;
    }).join('')||'<p>Set a milestone for your heaviest successful set.</p>'}</section>`;
}
function goalEditor(i) {
  const id=Object.keys(state.goals||{}).filter(k=>+k[0]===split())[i],where=clockId();
  const list=plans[split()].flatMap((_,d)=>session(d).map(e=>`<option value="${e.id}">D${d+1} · ${esc(nameOfDay(d))} · ${esc(e.name)}</option>`)).join('');
  if(!id&&!list)return toast('No active lifts this week.');
  const current=()=>dialog.open&&!$('#privacy-screen')&&where===clockId()&&!$('#rf-conflict')&&currentStorage([key,coachKey]);
  modal(id?'Edit goal':'New goal',`${id?'<h3 class="goal-title">'+esc(goalName(id))+' · D'+(+id[2]+1)+'</h3>':'<label>Exercise<select name="lift">'+list+'</select></label>'}
    ${goalFields('kg')}
    <p class="hint">One goal per exercise variation and workout. This unit only applies to goal entry. Pace estimates use separate training dates on one setup.</p>
    ${submit('Save goal')}${id?btn('delete-goal','Remove goal','danger wide'):''}`,data=>{
      if(!current())return $('#error').textContent='Workout changed. Reopen your goal.';
      const lift=id||data.get('lift'),before=structuredClone(state);
      setGoal(lift,goalFieldKg(lift,data.get('kg'),data.get('goalUnit')));save('Goal saved',before);
    });
  bindGoalFields(id);
  if(id) $('[data-action="delete-goal"]').onclick=event=>{
    // Do not let the global button handler immediately clear the Undo toast.
    event.stopPropagation();
    if(!current())return $('#error').textContent='Workout changed. Reopen your goal.';
    const before=structuredClone(state);setGoal(id,'');save('Goal removed',before);
  };
}
function heatPanel() {
  const date=new Date();date.setDate(1);date.setMonth(date.getMonth()+heatOffset);
  const offset=(date.getDay()+6)%7;
  const count=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
  const active=new Map();
  for(const r of state.history) {
    const key=dateKey(new Date(r.time));
    active.set(key,(active.get(key)||0)+r.reps.filter(Boolean).length);
  }
  return `<section class="panel"><div class="weeknav"><h2>Training days</h2><div>${btn('heat-prev',icon('chevron-left'),'icon','Previous month')}${btn('heat-next',icon('chevron-right'),'icon','Next month',!heatOffset)}</div></div>
    <p>${date.toLocaleDateString('en-GB',{month:'long',year:'numeric'})} · both splits</p>
    <div class="heat">${days.map(d=>'<small>'+d+'</small>').join('')}${'<span></span>'.repeat(offset)}${Array.from({length:count},(_,i)=>{
      const key=shiftDate(dateKey(date),i),n=active.get(key)||0;
      return btn('heat-day:'+localDay(key).getTime(),i+1,(n>=12?'hot':n?'warm':'')+(key===dateKey()?' today':''),key+' · '+n+' sets',!n);
    }).join('')}</div><p class="hint">Tap a training day for details. Bright orange marks 12+ completed sets.</p></section>`;
}
function musclePanel(focus=-1) {
  const today=dateKey();
  const last=muscles.map((_,i)=>state.history.reduce((a,r)=>r.muscle===i&&r.reps.some(Boolean)?Math.max(a,r.time):a,0));
  const age=last.map(t=>t?Math.round((localDay(today)-localDay(dateKey(new Date(t))))/86400000):Infinity);
  const hue=i=>focus>=0?(i===focus?'#ff7847':'#464a53'):age[i]===0?'#ff713b':age[i]<=2?'#ffbf73':age[i]<=6?'#77cfb5':'#484b54';
  const person=back=>{
    const segments=back?[
      [3,'M0 21L16 25 14 44 9 58 0 65Z'],[2,'M17 34Q26 30 25 40L28 51 22 53 17 43Z'],
      [6,'M2 77L16 75Q20 93 13 106L6 104Z'],[7,'M6 111L14 109Q20 119 13 134L9 134Z']
    ]:[
      [0,'M1 28Q8 23 15 29L14 39Q6 43 1 40Z'],[4,'M17 36L23 34Q27 40 26 49L21 50Z'],
      [8,'M1 43L10 42 8 61 1 67Z'],[5,'M2 72L15 66Q20 81 14 103L7 104Z']
    ];
    segments.push([1,'M12 25Q24 21 25 34L17 36Z']);
    const half=`<path fill="#33363e" d="M0 16L5 16 6 21 20 25Q26 27 26 41L29 53 32 72 35 79 29 84 27 76 26 69 20 54 16 46 13 58 17 74 18 89 15 106Q19 119 14 133L14 140 18 145 7 145 7 135 5 116 5 106 1 81 0 79Z"/>${segments.map(([i,d])=>`<path data-muscle="${i}" fill="url(#shade-${i})" d="${d}"><title>${muscles[i]}</title></path>`).join('')}`;
    return `<g transform="translate(${back?124:39} 2)" stroke="#191a1e" stroke-width=".85"><ellipse cy="11" rx="8.5" ry="10" fill="#484b54"/>${half}<g transform="scale(-1 1)">${half}</g></g>`;
  };
  if(focus>=0)return `<div class="exercise-focus"><svg viewBox="0 0 164 152" role="img" aria-label="${muscles[focus]}">${(person(false)+person(true)).replace(/data-muscle="(\d+)" fill="url\(#shade-\d+\)"/g,(_,n)=>'fill="'+hue(+n)+'"')}</svg><span>Primary muscle<b>${muscles[focus]}</b></span></div>`;
  return `<section class="panel"><h2>Muscle recovery</h2><p>Time since last training · both splits</p>
    <div class="anatomy-stage"><svg class="anatomy" viewBox="0 0 164 152" role="img" aria-label="Front and back muscle activity">
      <defs>${muscles.map((_,i)=>`<radialGradient id="shade-${i}" cx=".4" cy=".36" r=".8"><stop stop-color="${hue(i)}"/><stop offset=".64" stop-color="${hue(i)}" stop-opacity=".82"/><stop offset="1" stop-color="#28232a"/></radialGradient>`).join('')}</defs>
      ${person(false)}${person(true)}</svg></div>
    <p class="hint">Tap a muscle to see its training graph. Slide to turn the diagram.</p><input type="range" min="-55" max="55" value="0" aria-label="Rotate diagram" id="turn-map">
    <div class="legend">${muscles.map((m,i)=>`<button data-action="muscle:${i}"><i style="background:${hue(i)}"></i>${m}<strong>${last[i]?age[i]===0?'Today':age[i]+'d':'—'}</strong></button>`).join('')}</div>
    <p class="hint">Shows recent work for primary muscles only. Colour reflects time since training, not readiness to lift.</p></section>`;
}
function insightsPage() {
  viewedWeek=viewedWeek||latestWeek()||week();
  const report=weeklyData(viewedWeek);
  return `<div class="sectiontitle"><h1>Insights</h1>${switches()}</div>
    <div class="analysis-links">${btn("weekly-coach",icon("zap",16)+"Weekly review","toolbtn")}${btn("muscle:0",icon("activity",16)+"Training analysis","toolbtn")}${btn("year",icon("calendar-days",16)+"Year view","toolbtn")}${btn("transformation",icon("chart-no-axes-combined",16)+"Transformation","toolbtn")}</div>
    <div class="analysis-links">${btn("performance","Performance report","toolbtn")}${btn("patterns","Recovery patterns","toolbtn")}${btn("growth","Muscle dashboard","toolbtn")}${btn("journey","My journey","toolbtn")}${btn("history-search","Search & notebook","toolbtn")}</div>${analysisLinks()}<div class="insight-grid"><div>${reportPanel(viewedWeek,report)}${goalPanel()}${comparePanel()}</div>
    <div>${volumePanel(report.volume)}${musclePanel()}</div>
    <div><section class="panel journal"><h2>Body journal</h2><p>Measurements and progress photos stay on this device.</p>${btn('journal',icon('book-open',16)+'Open journal','secondary wide')}</section>${heatPanel()}</div></div>`;
}
function insightsAction(action,i) {
  if(action==='insights'||action==='weekly') {viewedWeek=latestWeek()||week();heatOffset=0;return changePage('insights');}
  if(action==='goal') return goalEditor(i);
  if(action==='heat-day') {
    const key=dateKey(new Date(i));
    return modal(dayLabel(key),state.history.filter(r=>dateKey(new Date(r.time))===key).map(r=>`<h3>${esc(r.name)}</h3><p>${summary(r)}</p>`).join(''));
  }
  if(action==='report-prev') viewedWeek=Math.max(1,viewedWeek-1);
  if(action==='report-next') viewedWeek++;
  if(action==='heat-prev') heatOffset--;
  if(action==='heat-next') heatOffset=Math.min(0,heatOffset+1);
  render();
}
