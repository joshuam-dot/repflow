'use strict';

const dayOf=r=>dateKey(new Date(r.time));
const topWeight=r=>r.loadMode?0:Math.max(0,...r.weights.map((v,i)=>r.reps[i]?v:0));
const monthKey=(offset=0)=>{const d=new Date();return dateKey(new Date(d.getFullYear(),d.getMonth()+offset,1)).slice(0,7);};
function monday(key) {return shiftDate(key,-((localDay(key).getDay()+6)%7));}
function liftAdvice(e,review=recentComparison(e)) {
  const {latest,falling,flat,reason}=review;
  if(!falling&&!flat||latest.week<week()-1)return '';
  if(['Equipment unavailable','Technique','Short on time'].includes(reason))return missedAdvice(reason);
  if(falling)return 'Two declines in a row. Review the matched sets and your setup.';
  if(latest.rating==='Difficult'||latest.rir===0)return 'Three flat sessions. Review your rest between sets.';
  const complete=Array.from({length:e.sets},(_,i)=>ordinaryScore(latest,i)>0).every(Boolean);
  if(!complete)return 'Three flat sessions. Check which sets were comparable.';
  if(latest.reps.slice(0,e.sets).every(n=>n>=e.high))return 'Three flat sessions at the top. Check whether your gym offers a smaller weight step.';
  return 'Three flat sessions. Compare the reps for each working set.';
}
function goalHistory(id){
  const today=dateKey(),perHand=goalPerHand(id);
  const rows=state.history.filter(r=>r.id===id&&Number.isFinite(new Date(r.time).getTime())&&dayOf(r)<=today&&topWeight(r)>0)
    .sort((a,b)=>a.time-b.time);
  // The milestone covers all setups. Only estimate pace from comparable
  // training dates using the most recent setup for this entry type.
  const best=rows.reduce((a,b)=>!a||topWeight(b)>=topWeight(a)?b:a,null);
  const last=rows.filter(r=>!!r.perHand===perHand).at(-1),dates=new Map();
  for(const r of rows){
    if(!last||!!r.perHand!==perHand||r.name!==last.name||r.gymId!==last.gymId||recordedMachine(r)!==recordedMachine(last))continue;
    const d=dayOf(r),prior=dates.get(d);
    if(!prior||topWeight(r)>topWeight(prior))dates.set(d,r);
  }
  return {best,kg:best?topWeight(best):0,perHand,recent:[...dates.values()].slice(-8)};
}
function goalForecast(id,target,history=goalHistory(id)) {
  const {best,kg,perHand,recent}=history;
  if(kg>=target)return 'Goal reached · '+loggedLoad(best,kg);
  const gap=loggedLoad({perHand},target-kg)+' to go';
  if(recent.length<3)return gap+' · log three dates on the same setup to estimate a date.';
  const first=recent[0],last=recent.at(-1);
  const span=msDays(dayOf(first),dayOf(last)),delta=topWeight(last)-topWeight(first);
  if(span<7||delta<=0) return gap+' · waiting for a rising trend across a week or more.';
  const days=Math.ceil(span*(target-topWeight(last))/delta);
  if(days>730) return gap+' · too far out to project.';
  const when=shiftDate(dayOf(last),days);
  return gap+(when<dateKey()?' · refresh with a new log.':' · around '+localDay(when).toLocaleDateString('en-GB',{month:'short',day:'numeric',year:'numeric'})+' if your recent pace holds.');
}
function activityStats(offset=0) {
  const rows=state.history.filter(r=>r.split===split()&&r.reps.some(Boolean)).sort((a,b)=>a.week-b.week);
  const month=monthKey(offset),bySession=new Map(),bests=new Map(),prs=[];
  for(const r of rows) {
    const id=r.day+'@'+r.week;
    if(!bySession.has(id)) bySession.set(id,[]);
    bySession.get(id).push(r);
    if(r.loadMode)continue;
    const bestKey=prefs.gymSpecific?.[r.id]?r.id+'-'+(r.gymId||''):r.id;
    const best=trainingStats([r]).best,prior=bests.get(bestKey);
    if(!prior||best.kg>prior.kg||best.kg===prior.kg&&best.reps>prior.reps) {
      if(prior) prs.push({r,best});
      bests.set(bestKey,best);
    }
  }
  const sessions=[],weeks={};
  for(const [k,rs] of bySession) {
    const r=rs[0];
    if(!state.short?.[split()+'-'+k]&&session(r.day,r.week).some(e=>!rs.some(x=>x.id===e.id)&&!records(state,e.id,r.week).current)) continue;
    const key=dateKey(new Date(Math.max(...rs.map(x=>x.time))));
    sessions.push({key,k});const start=monday(key);weeks[start]=(weeks[start]||0)+1;
  }
  const target=prefs.consistency?.[split()]||split(),start=monday(dateKey());
  let streak=0,cursor=start;
  if((weeks[cursor]||0)<target) cursor=shiftDate(cursor,-7);
  while(weeks[cursor]>=target){streak++;cursor=shiftDate(cursor,-7);}
  const recent=Array.from({length:4},(_,i)=>Math.min(target,weeks[shiftDate(start,-7*(i+1))]||0));
  const score=Math.round(100*recent.reduce((a,b)=>a+b,0)/(4*target));
  return {rows,prs,sessions,streak,target,score,done:weeks[start]||0,records:prs.filter(p=>dayOf(p.r).startsWith(month)).length,
    month,monthly:rows.filter(r=>dayOf(r).startsWith(month)),count:sessions.filter(x=>x.key.startsWith(month)).length};
}
function shareWorkout() {
  const rows=session().map(e=>records(state,e.id,week()).current).filter(Boolean);
  const stats=trainingStats(rows);
  const recordsHit=rows.filter(r=>liftMilestones(state.history,r.id,r.week).record).length;
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1080;
  const c=canvas.getContext('2d');
  c.fillStyle='#111216';c.fillRect(0,0,1080,1080);
  const gradient=c.createLinearGradient(0,0,980,740);
  gradient.addColorStop(0,'#121215');gradient.addColorStop(1,'#48241b');
  c.fillStyle=gradient;c.fillRect(0,0,1080,610);
  c.fillStyle='#ff6c34';c.fillRect(0,0,1080,14);
  function draw(label,x,y,font,color='#f6f6f6',limit=930) {
    c.font=font;c.fillStyle=color;c.fillText(label,x,y,limit);
  }
  draw('REPFLOW    /    WEEK '+week(),74,122,'bold 40px Inter','#ff8752');
  draw(nameOfDay(day()).toUpperCase(),70,385,'italic 202px Anton');
  draw(rows.length+' EXERCISES     /     '+stats.sets+' SETS     /     '+stats.reps+' REPS',76,516,'bold 38px Inter');
  draw(fmtKg(rows.reduce((sum,r)=>sum+tonnage(r),0)),72,787,'bold 105px Inter');
  draw('LOGGED VOLUME',76,857,'bold 32px Inter','#aaaab4');
  draw(recordsHit+' personal records',76,998,'bold 44px Inter','#ff8752');
  modal('Workout card','<div id="card-preview"></div><p class="hint">Only the details shown appear in the image. Choose where to share it.</p>'+btn('save-card','Download PNG','secondary wide'));
  $('#card-preview').append(canvas);
  canvas.toBlob(blob=>{
    if(!canvas.isConnected||!blob)return;
    const file=new File([blob],'repflow-week-'+week()+'.png',{type:'image/png'});
    $('[data-action="save-card"]').onclick=()=>downloadBlob(file,file.name);
    if(navigator.canShare?.({files:[file]})){
      $('#card-preview').insertAdjacentHTML('afterend',btn('share-image','Share image','primary wide'));
      $('[data-action="share-image"]').onclick=()=>navigator.share({files:[file]}).catch(err=>{if(err.name!=='AbortError')$('#error').textContent='Sharing unavailable. Download the PNG instead.';});
    }
  });
}
function analysisLinks() {
  return `<div class="analysis-links">${[['trends','trending-up','Strength trends'],['month','calendar-days','Monthly report'],['awards','trophy','Milestones'],['records','history','PR history']].map(([a,i,n])=>btn(a,icon(i,16)+n,'toolbtn')).join('')}</div>`;
}
function awards() {
  const s=activityStats(),life=state.history.reduce((n,r)=>n+tonnage(r),0),challenge=prefs.challenge?.[split()+'-'+s.month]||s.target*4;
  const best=Math.max(...s.rows.map(topWeight),0);
  const badges=[['First workout',s.sessions.length>=1],['First PR',s.prs.length>=1],['Ten workouts',s.sessions.length>=10],['Monthly challenge',s.count>=challenge],['10,000 kg club',life>=10000],...[50,75,100,150,200].map(v=>[v+' kg lift',best>=v])];
  modal('Milestones',`<div class="metrics"><div><strong>${s.streak} weeks</strong>Current streak</div><div><strong>${s.score}%</strong>Consistency</div></div>
    <p>${s.done} / ${s.target} workouts this week · ${s.count} / ${challenge} in ${s.month}</p>
    <progress class="long-bar" max="${challenge}" value="${Math.min(challenge,s.count)}"></progress>
    <p class="hint">Consistency covers the last four complete Monday–Sunday weeks, including any before you started. Streaks count weeks meeting your target, so rest days are fine. A short session counts when marked finished.</p>
    <h3>${fmtKg(life)} lifted across both programs</h3>
    <div class="badges">${badges.map(([name,earned])=>`<div class="${earned?'earned':''}">${icon(earned?'trophy':'target',20)}${name}<small>${earned?'Earned':'In progress'}</small></div>`).join('')}</div>
    <label>Weekly workout target${number('weekly',s.target,1,7)}</label>
    <label>This month’s workout challenge${number('challenge',challenge,1,62)}</label>${submit('Save targets')}`,data=>{
      (prefs.consistency??={})[split()]=+data.get('weekly');
      (prefs.challenge??={})[split()+'-'+s.month]=+data.get('challenge');storePrefs();render();awards();
    });
}
function prHistory() {
  const s=activityStats();
  modal('Personal records',`<p>${s.prs.length} records · ${split()}-day program. The first result sets your baseline.</p>`+
    s.prs.sort((a,b)=>b.r.time-a.r.time).map(({r,best})=>`<div class="plan-item"><b>${esc(r.name)} · W${r.week}</b><p>${dayOf(r)} · ${weightText(best.kg)} × ${best.reps}</p></div>`).join(''));
}
function monthReport(offset=0) {
  const s=activityStats(offset),prev=activityStats(offset-1),rows=s.monthly,kg=rows.reduce((n,r)=>n+tonnage(r),0),before=prev.monthly.reduce((n,r)=>n+tonnage(r),0);
  const sets=muscles.map((_,i)=>trainingStats(rows.filter(r=>r.muscle===i)).sets);
  const duration=s.sessions.filter(x=>x.key.startsWith(s.month)).reduce((n,x)=>n+(state.times?.[split()+'-'+x.k]||0),0);
  const names=new Map(rows.filter(estimate).map(r=>[r.id,r.name]));
  const lifts=[...names].map(([id,name])=>({name,value:Math.max(...rows.filter(r=>r.id===id).map(estimate)),day:+id[2]}));
  const group=d=>lifts.filter(x=>x.day%3===d);
  const choose=(name,d)=>`<label>${name}<select id="compare-${d}">${group(d).map((x,i)=>`<option value="${i}">${esc(x.name)} · D${x.day+1}</option>`).join('')}</select></label>`;
  modal('Monthly report',`<div class="weeknav"><h2>${localDay(s.month+'-01').toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h2><div>${btn('back-month',icon('chevron-left'),'icon','Earlier month')}${btn('next-month',icon('chevron-right'),'icon','Later month',offset===0)}</div></div>
    <div class="metrics">${[[s.count,'Workouts'],[s.records,'Records'],[fmtKg(kg),'Volume'],[duration?clockFormat(duration):'—','Time tracked']].map(([v,l])=>'<div><strong>'+v+'</strong>'+l+'</div>').join('')}</div>
    <p>${before?'Volume change · '+percent(kg/before-1):'No volume logged in the prior month.'} · ${trainingStats(rows).sets} sets</p>
    ${yearActivity(s.month)}<h3>Muscle balance · share of sets</h3>
    <div class="balance">${muscles.map((m,i)=>`<div class="line"><b>${m}</b><progress max="${Math.max(1,trainingStats(rows).sets)}" value="${sets[i]}"></progress>${Math.round(100*sets[i]/Math.max(1,trainingStats(rows).sets))}%</div>`).join('')}</div>
    <h3>Push / pull strength</h3>
    ${group(0).length&&group(1).length?choose('Push',0)+choose('Pull',1)+'<p class="tip" id="ratio"></p><p class="hint">Compares peak estimates. Choose similar equipment and loading conventions. This ratio has no universal target.</p>':'<p>Log weighted sets of 1–10 reps on both Push and Pull days for this comparison.</p>'}`);
  $('[data-action="back-month"]').onclick=()=>monthReport(offset-1);
  $('[data-action="next-month"]').onclick=()=>monthReport(offset+1);
  if($('#ratio')) {
    const draw=()=>{
      const a=group(0)[$('#compare-0').value].value,b=group(1)[$('#compare-1').value].value;
      $('#ratio').textContent=fmtKg(a)+' / '+fmtKg(b)+' · '+round(a/b)+'×';
    };
    $('#compare-0').onchange=$('#compare-1').onchange=draw;draw();
  }
}
function lineChart(points,unit) {
  if(!points.length) return '<p>No entries in this period.</p>';
  const values=points.map(p=>p.v),min=Math.min(...values),max=Math.max(...values);
  // Give each entry its own point, including multiple sessions on the same day.
  const coords=points.map((p,i)=>[points.length===1?150:10+280*i/(points.length-1),min===max?58:100-84*(p.v-min)/(max-min)]);
  return `<div class="line-chart"><div class="line"><b>${round(min)} – ${round(max)} ${unit}</b><span>${points.length} logs</span></div>
    <svg viewBox="0 0 300 115" role="img" aria-label="Trend in ${unit}"><path stroke="#39393f" d="M10 16H290M10 58H290M10 100H290"/><polyline points="${coords.map(x=>x.join(',')).join(' ')}" fill="none" stroke="#ff713b" stroke-width="2.5" stroke-linejoin="round"/>${coords.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="#ffb192"/>`).join('')}</svg>
    <div class="line"><small>${points[0].date}</small><small>${points.at(-1).date}</small></div>
    <input type="range" aria-label="Inspect entry" value="${points.length-1}" min="0" max="${points.length-1}" ${points.length===1?'disabled':''}>
    <p class="reading"></p></div>`;
}
function plot(box,points,unit) {
  box.innerHTML=lineChart(points,unit);
  const slider=box.querySelector('input');
  if(!slider)return;
  slider.oninput=()=>{
    const p=points[+slider.value];
    box.querySelector('.reading').textContent=p.date+' · '+round(p.v)+' '+unit+(p.detail?' · '+p.detail:'');
  };
  slider.oninput();
}
function trends() {
  const rows=activityStats().rows.sort((a,b)=>a.time-b.time);
  const lifts=[...new Map(rows.map(r=>[r.id,r.name]))];
  if(!lifts.length) return modal('Strength trends','<p>Log a lift to start your graph.</p>');
  modal('Strength trends',`<label>Exercise<select id="trend-lift">${lifts.map(([id,n])=>`<option value="${id}" ${filter===id?'selected':''}>${esc(n)} · D${+id[2]+1}</option>`).join('')}</select></label>
    <label>Metric<select id="trend-metric"><option>Heaviest successful set</option><option>Estimated max</option><option>Best reps</option><option>Load / body weight</option></select></label>
    <div class="period">${[1,3,6,12].map(n=>btn('range:'+n,n+' mo','toolbtn')).join('')}</div>
    <div id="trend-plot"></div><p class="hint">Each point is one log. Move the slider to inspect a result. Relative load uses the most recent weigh-in on or before each training date. Only added load counts on bodyweight exercises.</p>`);
  let span=3,weights=[];
  function draw() {
    if(!$('#trend-lift')) return;
    const metric=$('#trend-metric').selectedIndex;
    const today=new Date(),since=new Date(today.getFullYear(),today.getMonth()-span,1);
    since.setDate(Math.min(today.getDate(),new Date(since.getFullYear(),since.getMonth()+1,0).getDate()));
    const points=rows.filter(r=>r.id===$('#trend-lift').value&&dayOf(r)>=dateKey(since)).map(r=>{
      const bw=weights.find(w=>w.date<=dayOf(r))?.values[0];
      return {date:dayOf(r),v:[topWeight(r),estimate(r),Math.max(...r.reps),bw?topWeight(r)/bw:0][metric],detail:'W'+r.week};
    }).filter(x=>x.v>0);
    plot($('#trend-plot'),points,['kg','kg','reps','× BW'][metric]);
    document.querySelectorAll('.period button').forEach(b=>b.classList.toggle('chosen',b.dataset.action==='range:'+span));
  }
  $('.period').onclick=ev=>{if(ev.target.dataset.action){span=+ev.target.dataset.action.split(':')[1];draw();}};
  $('#trend-lift').onchange=$('#trend-metric').onchange=draw;
  draw();journalStore('measurements','getAll').then(data=>{weights=data.filter(w=>w.values[0]).reverse();draw();}).catch(()=>{});
}
