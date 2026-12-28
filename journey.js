'use strict';
// These are optional training classifications. The dashboard counts sets, not tissue growth.
function secondaryGroups(e){
  if(/chest press|bench press|incline dumbbell press/i.test(e.name))return [1,2];
  if(/shoulder press/i.test(e.name))return [2];
  if(/row|chin-up|pull-up|pulldown/i.test(e.name))return [4,1];
  if(/romanian deadlift/i.test(e.name))return [3];
  if(/deadlift/i.test(e.name))return [5,6];
  if(/lunge|squat/i.test(e.name))return [6];
  return [];
}
function allTraining(){
  const rows=state.history.slice();
  (state.routines||[]).forEach((p,i)=>p.days.forEach((d,j)=>d.lifts.forEach((e,k)=>e.logs.forEach(r=>rows.push({...r,name:e.name,muscle:e.muscle,id:'custom-'+i+'-'+j+'-'+k,week:r.cycle})))));
  return rows.sort((a,b)=>a.time-b.time);
}
const successfulSets=r=>r.reps.filter((n,i)=>n>0&&!['skip','drop'].includes(r.methods?.[i]?.kind)).length;
function growthDashboard(focus=0,offset=0){
  const rows=allTraining().filter(successfulSets),start=monday(dateKey()),month=monthKey(offset);
  const now=rows.filter(r=>dayOf(r)>=start&&dayOf(r)<=dateKey()),monthly=rows.filter(r=>dayOf(r).startsWith(month));
  const sets=list=>list.reduce((s,x)=>s+successfulSets(x),0);
  const grouped=muscles.map((name,i)=>{
    const direct=now.filter(r=>r.muscle===i),indirect=now.filter(r=>r.muscle!==i&&secondaryGroups(r).includes(i));
    return {name,i,direct:sets(direct),extra:sets(indirect),freq:new Set(direct.map(dayOf)).size,monthly:sets(monthly.filter(r=>r.muscle===i)),goal:Number(prefs.muscleGoals?.[i]||0),priority:prefs.priorityMuscles?.includes(i)};
  }).sort((a,b)=>Number(!!b.priority)-Number(!!a.priority));
  const related=[...new Set([...Array.from({length:split()},(_,d)=>session(d)).flat(),...rows].filter(e=>e.muscle===focus||secondaryGroups(e).includes(focus)).map(e=>e.name+(e.muscle===focus?'':' (indirect)')))];
  const map=musclePanel().match(/<svg class="anatomy"[^]*?<\/svg>/)[0].replaceAll('data-muscle=','data-region=').replaceAll('shade-','link-shade-');
  modal('Muscle dashboard',`<p>All programs · week of ${dayLabel(start)}</p>
    ${grouped.map(x=>btn('group-lifts:'+x.i,'<strong>'+(x.priority?'★ ':'')+x.name+'</strong><span>'+x.direct+(x.goal?' / '+x.goal:'')+' direct · '+x.extra+' indirect<br>'+x.freq+' training days</span>','growth-row')).join('')}
    ${btn('set-muscles','Targets & priorities','secondary wide')}
    <p class="hint">Counts successful working sets. Indirect work is an estimate from exercise names. These are training records, not measurements of muscle growth.</p>
    <div id="muscle-links">${map}</div><div id="related"><h3>${muscles[focus]}</h3><p>${related.map(esc).join(' · ')||'No matching exercises.'}</p></div>
    ${btn('progress-rank','Strength, rep records & balance','primary wide')}
    <div class="line spaced">${btn('prev-growth','‹','toolbtn')}<b>${month} · direct sets</b>${btn('next-growth','›','toolbtn','',!offset)}</div>
    ${grouped.map(x=>'<div class="line"><p>'+x.name+'</p><strong>'+x.monthly+'</strong></div>').join('')}`);
  const show=i=>{
    const title=$('#related h3'),description=$('#related p');
    title.textContent=muscles[i];
    const exercises=[...Array.from({length:split()},(_,d)=>session(d)).flat(),...rows];
    description.textContent=[...new Set(exercises.filter(e=>e.muscle===i||secondaryGroups(e).includes(i)).map(e=>e.name+(e.muscle===i?'':' (indirect)')))].join(' · ')||'No matching exercises.';
    dialog.querySelectorAll('[data-region]').forEach(el=>el.setAttribute('fill',+el.dataset.region===i?'#ff813f':'#50535c'));
  };
  show(focus);
  dialog.querySelectorAll('[data-region]').forEach(el=>el.onclick=()=>show(+el.dataset.region));
  grouped.forEach(x=>$('[data-action="group-lifts:'+x.i+'"]').onclick=()=>{show(x.i);$('#related').scrollIntoView({block:'center'});});
  $('[data-action=prev-growth]').onclick=()=>growthDashboard(focus,offset-1);
  $('[data-action=next-growth]').onclick=()=>growthDashboard(focus,offset+1);
  $('[data-action=progress-rank]').onclick=()=>strengthRanks(rows);
  $('[data-action=set-muscles]').onclick=()=>modal('Weekly direct sets',`<p>Choose personal targets. Star priority muscles to show them first.</p>${grouped.map(x=>'<div class="line"><label class="checkbox"><input type="checkbox" name="priority" value="'+x.i+'" '+(x.priority?'checked':'')+'>★ '+x.name+'</label><label>Sets'+number('g'+x.i,x.goal,0,300)+'</label></div>').join('')}${submit('Save targets')}`,data=>{
    prefs.muscleGoals=muscles.map((_,i)=>+data.get('g'+i));prefs.priorityMuscles=data.getAll('priority').map(Number);storePrefs();growthDashboard(focus,offset);
  });
}
function strengthRanks(rows){
  const groups=[...new Set(rows.map(x=>x.id))].map(id=>{
    const list=rows.filter(x=>x.id===id),last=list.at(-1),first=list[0];
    const change=list.length>1&&estimate(first)&&estimate(last)?estimate(last)/estimate(first)-1:null;
    const mass=massOn(dayOf(last)),ratio=mass&&topWeight(last)?round(topWeight(last)/mass):null;
    return {list,name:last.name,ratio,change};
  }).sort((a,b)=>(b.change??-Infinity)-(a.change??-Infinity));
  modal('Performance',`<h3>Progress by exercise</h3><p>First to latest estimated max for sets of 1–10 reps. Tap a lift to inspect individual records and volume.</p>
    ${groups.map((g,i)=>btn('perf:'+i,'<strong>'+esc(g.name)+'</strong><span>'+(g.change==null?'—':percent(g.change))+'</span>','growth-row')).join('')||'<p>Log a lift to begin.</p>'}
    <h3 class="spaced">Latest external load ÷ body weight</h3><p>Uses the last available weigh-in on or before the lift. Machine and dumbbell loads are as entered.</p>
    ${groups.filter(g=>g.ratio).sort((a,b)=>b.ratio-a.ratio).map(g=>'<div class="line"><p>'+esc(g.name)+'</p><b>'+g.ratio+'×</b></div>').join('')||'<p>Log body weight and a weighted lift to compare.</p>'}`);
  groups.forEach((g,i)=>$('[data-action="perf:'+i+'"]').onclick=()=>{
    const records=new Map(),sides=[];
    for(const r of g.list)r.reps.forEach((n,k)=>{
      const m=r.methods?.[k];
      if(n>0&&n<=20&&!r.loadMode&&r.weights[k]>(records.get(n)??-1))records.set(n,r.weights[k]);
      if(m?.kind==='sides')sides.push(dayOf(r)+' · '+methodLabel(m)+' · Δ '+round(m.right-m.left)+' kg / '+(m.rr-m.lr)+' reps');
    });
    modal(g.name,`<h3>Personal bests · 1–20 reps</h3><p>${[...records].sort((a,b)=>a[0]-b[0]).map(([n,kg])=>n+' reps · '+weightText(kg)).join('<br>')||'No qualifying sets.'}</p>
      <h3>Volume vs estimated max</h3>${g.list.slice(-12).reverse().map(r=>'<p>'+dayOf(r)+' · '+fmtKg(tonnage(r))+' total · '+(estimate(r)?fmtKg(estimate(r))+' est. max':'—')+'</p>').join('')}
      <h3>Left / right · right minus left</h3><p>${sides.slice(-12).reverse().join('<br>')||'Use left/right set entry to compare.'}</p>${btn('growth','Back to dashboard','secondary wide')}`);
  });
}
let profilePhotoURL='';
async function showAvatar(){
  try{
    const blob=await journalStore('illustrations','get','profile-avatar');
    if(profilePhotoURL)URL.revokeObjectURL(profilePhotoURL);
    profilePhotoURL=blob?URL.createObjectURL(blob):'';
    for(const el of document.querySelectorAll('.avatar,#journey-photo')){
      el.textContent=profilePhotoURL?'':(prefs.firstName||'J').slice(0,1);
      if(profilePhotoURL){const img=new Image();img.src=profilePhotoURL;img.alt='Profile photo';el.appendChild(img);}
    }
  }catch{}
}
const awardColours=['#70e1dd','#ffae59','#c9ef64'];
function journey(offset=0){
  const rows=allTraining().filter(successfulSets),today=dateKey(),first=rows[0]&&dayOf(rows[0]);
  const stats=list=>({days:new Set(list.map(dayOf)).size,sets:list.reduce((s,r)=>s+successfulSets(r),0),kg:round(list.reduce((s,r)=>s+tonnage(r),0))});
  const month=monthKey(offset),year=month.slice(0,4),monthly=rows.filter(r=>dayOf(r).startsWith(month)),annual=rows.filter(r=>dayOf(r).startsWith(year));
  const total=stats(rows),mo=stats(monthly),yr=stats(annual),recent=stats(rows.filter(r=>dayOf(r)>=monday(today)));
  const xp=total.sets*5+total.days*20,level=Math.floor(xp/500)+1;
  const elapsed=first?Math.floor((localDay(today)-localDay(first))/86400000):0;
  const milestone=!total.days?'Your first logged set starts your journey.':elapsed>300&&first.slice(5)===today.slice(5)?'Training anniversary today!':total.sets>=100?'You’ve completed '+total.sets+' working sets.':total.days+' days trained. Your next set counts.';
  const awards=[['First session',total.days>=1],['100 sets',total.sets>=100],['30 training days',total.days>=30]];
  modal('My journey',`<section class="badge-card"><div id="journey-photo"></div><p class="kicker">${esc(prefs.firstName||'Repflow athlete')}</p>
    <h3>Level ${level} · ${xp} XP</h3><progress class="long-bar" value="${xp%500}" max="500"></progress>
    <p>${milestone}</p><small>5 XP per set · 20 per training day</small></section>
    <details class="checklist"><summary>Profile picture · device only</summary><input id="avatar-input" type="file" accept="image/jpeg,image/png,image/webp">${btn('remove-avatar','Remove picture','textbutton wide')}</details>
    <h3>Challenges</h3><p>This week · ${recent.days} / ${split()} training days ${recent.days>=split()?'✓':''}<br>This month · ${stats(rows.filter(r=>dayOf(r).startsWith(monthKey()))).sets} / 100 sets</p>
    <p>${first?'Started '+first+' · '+elapsed+' days since your first lift. Next anniversary · '+(+today.slice(0,4)+Number(today.slice(5)>=first.slice(5)))+first.slice(4):'Log a working set to start your timeline.'}</p>
    <h3>Unlock colours</h3>${awards.map(([n,enabled],i)=>btn('award:'+i,(enabled?'Apply ':'Locked · ')+n,'secondary wide','',!enabled)).join('')}
    <div class="line spaced">${btn('j-prev','‹','toolbtn')}<b>${month}</b>${btn('j-next','›','toolbtn','',!offset)}</div>
    <p>${mo.days} days · ${mo.sets} sets · ${fmtKg(mo.kg)} volume</p>
    ${btn('month-card','Download monthly progress card','primary wide','',!mo.days)}
    <p class="hint">Image includes month, training totals and the largest recorded load increase this month. No photos or body measurements.</p>
    <h3>${year} · Repflow Wrapped</h3><p>${yr.days} training days · ${yr.sets} sets · ${fmtKg(yr.kg)} volume</p>
    ${muscles.map((name,i)=>({name,n:stats(annual.filter(r=>r.muscle===i)).sets})).sort((a,b)=>b.n-a.n).slice(0,3).filter(x=>x.n).map(x=>'<p>'+x.name+' · '+x.n+' sets</p>').join('')}
    <h3>First to latest · all time</h3>${liftJourney(rows).map(g=>'<div class="plan-item"><b>'+esc(g.name)+'</b><p>'+summary(g.first)+' → '+summary(g.last)+'</p><progress class="long-bar" max="'+Math.max(1,g.a,g.b)+'" value="'+g.b+'"></progress></div>').join('')}`);
  showAvatar();
  $('#avatar-input').onchange=async ev=>{
    const file=ev.target.files[0];if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8000000)return $('#error').textContent='Choose a JPEG, PNG or WebP under 8 MB.';
    try{await journalStore('illustrations','put',file,'profile-avatar');await showAvatar();}catch{journalError();}
  };
  $('[data-action=remove-avatar]').onclick=async()=>{await journalStore('illustrations','delete','profile-avatar');await showAvatar();};
  awards.forEach(([n,enabled],i)=>$('[data-action="award:'+i+'"]').onclick=()=>{if(enabled){prefs.accent=awardColours[i];storePrefs();applyLook();}});
  $('[data-action=j-prev]').onclick=()=>journey(offset-1);
  $('[data-action=j-next]').onclick=()=>journey(offset+1);
  $('[data-action=month-card]').onclick=()=>monthlyCard(month,mo,liftJourney(monthly).filter(g=>g.delta>0)[0]);
}
function liftJourney(rows){
  return [...new Set(rows.map(x=>x.id))].map(id=>{
    const list=rows.filter(r=>r.id===id),first=list[0],last=list.at(-1),a=topWeight(first),b=topWeight(last);
    return {name:first.name,first,last,a,b,delta:b-a};
  }).sort((a,b)=>b.delta-a.delta);
}
function monthlyCard(month,stats,gain){
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext('2d'),accent='#ff783c';
  ctx.fillStyle='#101114';ctx.fillRect(0,0,1080,1350);
  const line=(s,y,size,color='#f6f6f7')=>{ctx.fillStyle=color;ctx.font='bold '+size+'px sans-serif';ctx.fillText(s,82,y,910);};
  line('REPFLOW    /    '+month,125,42,accent);line('Month in review',276,92);
  [['Training days',stats.days],['Working sets',stats.sets],['Total volume',fmtKg(stats.kg)]].forEach(([name,v],i)=>{
    line(name,405+i*225,40,'#b2b4bf');line(String(v),530+i*225,110);
  });
  ctx.fillStyle=accent;ctx.fillRect(82,1060,915,6);
  line(gain?gain.name:'Training log',1170,56,accent);line(gain?gain.a+' kg → '+gain.b+' kg':'One session at a time',1260,52);
  canvas.toBlob(blob=>{if(blob)downloadBlob(blob,'repflow-'+month+'.png');});
}
