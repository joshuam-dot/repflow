'use strict';
const regions=['Upper chest','Mid chest','Lower chest','Front delts','Side delts','Rear delts','Glutes','Forearms',...muscles.slice(2)];
function credits(e){
  const custom=prefs.credits?.[e.id];
  if(Array.isArray(custom))return custom;
  const v=regions.map(()=>0),name=e.name;
  const index=e.muscle===0?(/incline/i.test(name)?0:/decline|dip/i.test(name)?2:1):e.muscle===1?(/rear|reverse|face pull/i.test(name)?5:/lateral|side/i.test(name)?4:3):e.muscle+6;
  v[index]=100;
  for(const j of secondaryGroups(e))if(j!==e.muscle)v[j===1?(/row|pull/i.test(name)?5:3):j+6]=50;
  if(/squat|lunge|deadlift|thrust|glute/i.test(name))v[6]=/thrust|glute/i.test(name)?100:50;
  if(/curl|row|carry|pull|deadlift/i.test(name))v[7]=/wrist|forearm/i.test(name)?100:25;
  return v;
}
function futureLifts(w){
  return Array.from({length:split()},(_,d)=>session(d,w)).flat();
}
function musclePlan(){
  const start=monday(dateKey()),rows=allTraining(),future=futureLifts(week()+1);
  const groups=Array.from({length:4},(_,i)=>rows.filter(r=>dayOf(r)>=shiftDate(start,(i-3)*7)&&dayOf(r)<shiftDate(start,(i-2)*7)));
  const list=Array.from(new Map([...future,...futureLifts(week())].map(e=>[e.id,e])).values());
  const total=(rs,j,planned)=>round(rs.reduce((s,r)=>s+(planned?r.sets:successfulSets(r))*(+credits(r)[j]||0)/100,0));
  modal('Muscle planner',`<p>Four calendar weeks, oldest first. The last bar includes this week so far. Week ${week()+1} uses all scheduled sets including accessories.</p>
    <label>Adjust compound contributions<select name="lift">${list.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+' · day '+(+x.slot[2]+1)+'</option>').join('')}</select></label>${btn('alloc','Edit set percentages','secondary wide')}
    ${regions.map((n,j)=>{
      const v=groups.map(g=>total(g,j)),plan=total(future,j,true),goal=Number(prefs.regionGoals?.[j]||0),peak=Math.max(1,...v,goal);
      const gap=round(goal-plan),candidate=list.find(x=>credits(x)[j]===100);
      return `<div class="plan-item"><b>${n}</b><div class="line" style="flex-wrap:nowrap"><div class="micro">${v.map(x=>'<span style="--h:'+Math.round(x*100/peak)+'%">'+x+'</span>').join('')}</div><label>Goal${number('g'+j,goal,0,300,.25)}</label></div>
      <p>Next · ${plan} sets ${goal?(gap>0?' · '+gap+' below goal. Review '+esc(candidate?.name||'an accessory for this area'):gap<0?' · '+(-gap)+' above goal':' · on target'):''}</p></div>`;
    }).join('')}
    <p class="hint">Estimates from exercise names. Each muscle can receive 0–100% of a set. Zero target turns suggestions off.</p>${submit('Save weekly targets')}`,f=>{
      prefs.regionGoals=regions.map((n,j)=>+f.get('g'+j));storePrefs();musclePlan();
  });
  $('[data-action=alloc]').onclick=()=>{
    const e=list[+$('#dialog [name=lift]').value],v=credits(e);
    modal('Set percentages','<h3>'+esc(e.name)+'</h3><p>Applies to logged and future sets for this lift.</p>'+regions.map((n,j)=>'<label>'+n+' %'+number('c'+j,+v[j]||0,0,100)+'</label>').join('')+submit('Apply percentages'),f=>{
      (prefs.credits??={})[e.id]=regions.map((n,j)=>+f.get('c'+j));storePrefs();musclePlan();
    });
  };
}
function plannedAdvice(e){
  const w=week()+1,view=forecastLift(e,w);
  const text=['Week '+w,view.status,view.label].filter(Boolean).join(' · ');
  return {...view,text,why:view.current?'':view.target?.why||''};
}
function coachDesk(){
  const rows=futureLifts(week()).map(e=>{
    const review=recentComparison(e),{points,flat}=review;
    const logs=review.logs.filter(r=>r.reps.some((_,i)=>comparableAttempt(r,i))),last=logs.at(-1);
    const change=points.length>1?round(points.at(-1).peak-points.at(-2).peak):null;
    const misses=logs.slice(-4).filter(r=>r.reps.some((n,i)=>comparableAttempt(r,i)&&n<e.low)||r.rating==='Failed').length;
    const cut=review.logs.filter(r=>foodDay(dayOf(r)).mode==='Cutting')
      .map(r=>Math.max(0,...r.weights.filter((_,i)=>ordinaryScore(r,i)>0))).filter(Boolean);
    return {e,last,logs,change,misses,cut,flat,review};
  });
  const sorted=rows.filter(x=>x.change!=null).sort((a,b)=>b.change-a.change);
  const options=['Why am I stuck?','Biggest improvements','Where am I struggling?','Priorities for next week','Which accessories could I rotate?','How did my cut go?','How close are my goals?'];
  const line=(x,t,w=week(),details=false)=>'<div class="plan-item"><small>'+esc(liftPlace(x.e,w))+'</small><h3>'+esc(x.e.name)+'</h3><p>'+esc(t)+'</p>'+(details?trendDetails(x.review):'')+'</div>';
  const next=futureLifts(week()+1);
  const priorities=()=>{
    const previous=new Map(rows.map(x=>[x.e.id,x]));
    return next.map(e=>{
      const prior=previous.get(e.id),view=plannedAdvice(e);
      return {e,view,misses:prior?.misses||0,flat:!!prior?.flat};
    }).filter(({view})=>!view.current&&(view.target||view.last||view.scheduled||view.draft.length))
      .sort((a,b)=>b.misses-a.misses||Number(b.flat)-Number(a.flat)).slice(0,4)
      .map(x=>line(x,[x.view.text,x.view.why].filter(Boolean).join(' · '),week()+1));
  };
  function answer(i){
    const results=[
      ()=>rows.filter(x=>x.flat||x.last?.hold).map(x=>line(x,x.last?.hold?'You chose to repeat the latest effort.':'Three similar scores. Check the smallest available step or review a variation in lift options.',week(),true)),
      ()=>sorted.filter(x=>x.change>0).slice(0,5).map(x=>line(x,'+'+displayLoad(x.change)+' '+unit()+(x.review.latest.perHand?' per hand':'')+' on your heaviest standard set versus the previous matched log.')),
      ()=>rows.filter(x=>x.misses).sort((a,b)=>b.misses-a.misses).map(x=>line(x,x.misses+' of the last '+Math.min(x.logs.length,4)+' logs included a miss or reps below '+x.e.low+'. Check your actual set totals.')),
      priorities,
      ()=>rows.filter(x=>x.e.from&&(x.flat||x.misses)&&next.some(e=>e.id===x.e.id)).map(x=>line(x,'Review a one-day swap with '+(rows.find(y=>accessoryKey(y.e.name)!==accessoryKey(x.e.name)&&y.e.muscle===x.e.muscle)?.e.name||'another '+muscles[x.e.muscle]+' exercise')+'. Your regular accessory returns next week.')),
      ()=>rows.filter(x=>x.cut.length>1).map(x=>line(x,'Cutting · '+loggedLoad(x.review.latest,x.cut[0])+' → '+loggedLoad(x.review.latest,x.cut.at(-1))+' across '+x.cut.length+' matched logs.')),
      ()=>rows.filter(x=>state.goals?.[x.e.id]).map(x=>line(x,goalForecast(x.e.id,state.goals[x.e.id])))
    ][i]();
    $('#coach-output').innerHTML='<h3>'+options[i]+'</h3>'+(results.join('')||'<p>'+['No plateau across three matched logs or held lift recorded.','Log the same lift twice to compare increases.','No recorded misses in recent logs.','No outstanding targets yet. Preview the full plan or log your first working sets.','No recurring accessory shows a recent miss or plateau.','Tag at least two training dates as Cutting in Nutrition.','Add a strength goal from the lift menu.'][i]+'</p>')+(i===3?btn('week-preview','Preview next week','secondary wide'):'');
  }
  const movements=rows.map(({e})=>({e,w:week()}));
  for(const e of next)if(!rows.some(x=>x.e.id===e.id))movements.push({e,w:week()+1});
  function respond(){
    const value=input.value.trim();
    if(!value){
      prompts.after(output);
      return answer(3);
    }
    if(prompts.previousElementSibling!==output)prompts.before(output);
    if(localQuestion(value,movements))return;
    const i=topic();
    if(i>=0)return answer(i);
    output.innerHTML='<p>Try a lift name from this week or next week, or choose a question below.</p>';
  }
  modal('Repflow Coach','<p>Using your local logs and schedule. Try a lift name with a day number, sleep, splits, pantry, protein for R100 or a time in minutes. Suggestions never change the plan.</p><label>Ask about your training<input id="coach-input" placeholder="What fits in 35 minutes?"></label><div class="pin-strip">'+options.map((t,i)=>btn('ask:'+i,t,'toolbtn')).join('')+'</div><div id="coach-output"></div>'+btn('muscle-plan','Review weekly muscle targets','secondary wide'),respond);
  const input=$('#coach-input'),output=$('#coach-output'),prompts=output.previousElementSibling;
  const topic=()=>[/stall|stuck|plateau/,/improv|gain|strong/,/miss|strug|weak/,/next|priorit/,/access|replac|rotat/,/cut/,/goal/].findIndex(r=>r.test(input.value.toLowerCase()));
  input.oninput=respond;
  prompts.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
    input.value='';prompts.before(output);answer(i);output.scrollIntoView({block:'start'});
  });
  answer(3);
}
async function bodyPlus(){
  const measurements=await journalStore('measurements','getAll');
  await refreshMass();
  const readings=measureNames.map((_,i)=>(i?measurements:weighIns).filter(x=>x.values[i]>0));
  const last=readings.map((list,i)=>list.at(-1)?.values[i]);
  const label=i=>last[i]??'—',history=allTraining().filter(r=>topWeight(r)>0&&massOn(dayOf(r)));
  const ratios=history.map(r=>({name:r.name,value:round(topWeight(r)/massOn(dayOf(r)))})).sort((a,b)=>b.value-a.value);
  const seen=new Set(),best=ratios.filter(x=>!seen.has(x.name)&&seen.add(x.name)).slice(0,5);
  const recent=readings[0].filter(x=>x.date>=shiftDate(dateKey(),-29)),days=recent.length>1?(localDay(recent.at(-1).date)-localDay(recent[0].date))/86400000:0;
  const predicted=days>=7&&recent.length>=3?round(last[0]+30*(last[0]-recent[0].values[0])/days):0;
  modal('Body progress',`<div class="body-readings"><svg viewBox="0 0 260 165" role="img" aria-label="Latest chest, arm and waist measurements"><g fill="currentColor"><circle cx="125" cy="18" r="14"/><path d="M103 36Q125 31 147 36L169 88L160 93L143 60L144 92L139 156L126 156L124 103L119 156L106 156L104 92L106 60L90 93L81 88Z"/></g><path stroke="var(--orange)" d="M54 48H142M111 82H50M154 59H204"/><g fill="var(--white)" font-size="11"><text x="0" y="44">Chest ${label(2)}</text><text y="78">Waist ${label(1)}</text><text x="187" y="53">Arm ${label(3)}</text></g></svg><b>${label(0)} kg · measurements in cm</b></div>
    <p>${predicted>0?'30-day projection · '+predicted+' kg if your recent pace continues.':'For a 30-day projection, log three weights spanning at least a week in the last month.'}</p>
    ${measureNames.map((n,i)=>'<div class="plan-item"><b>'+n+'</b><p>'+[30,60,90].map(d=>{
      const list=readings[i].filter(x=>x.date>=shiftDate(dateKey(),1-d));
      return d+'d '+(list.length>1?round(last[i]-list[0].values[i]):'—');
    }).join(' · ')+'</p><label>Goal · 0 clears'+number('m'+i,+prefs.bodyTargets?.[i]||0,0,1000,.1)+'</label></div>').join('')}
    ${submit('Save measurement goals')}<h3 class="spaced">Best load ÷ body weight</h3>${best.map(x=>'<p>'+esc(x.name)+' · '+x.value+'×</p>').join('')||'<p>Weigh in before logging a lift.</p>'}
    ${btn('measure','Log measurements','secondary wide')+btn('photo-story','Private timeline','secondary wide')+btn('gallery','Photos & monthly reminders','secondary wide')+btn('transformation','Trends & PDF report','secondary wide')}`,f=>{
      prefs.bodyTargets=measureNames.map((_,i)=>+f.get('m'+i));storePrefs();dialog.close();toast('Goals saved');
  });
}
async function photoStory(){
  const files=(await journalStore('photos','getAll')).sort((a,b)=>a.date.localeCompare(b.date));
  hidePhotos();
  modal('Private timeline','<p>Photos remain on this device.</p><div class="fields"><label>Phase<select id="phase-filter"><option>All</option><option>Bulking</option><option>Cutting</option><option>Maintenance</option></select></label><label>View<select id="pose-filter"><option>All</option><option>Front</option><option>Side</option><option>Back</option></select></label></div><div id="photo-reel"></div>'+btn('play-reel','Play slideshow','primary wide')+btn('gallery','Manage photos','secondary wide'));
  const reel=$('#photo-reel'),play=$('[data-action=play-reel]');
  let timer,list;
  const draw=()=>{
    clearInterval(timer);hidePhotos();play.textContent='Play slideshow';
    const phase=$('#phase-filter').value,pose=$('#pose-filter').value;
    list=files.filter(x=>(phase==='All'||phase===(x.phase||foodDay(x.date).mode))&&(pose==='All'||x.view===pose));
    play.disabled=list.length<2;
    reel.innerHTML=list.length?'':'<p>No matching photos yet.</p>';
    [...new Set([0,list.length-2,list.length-1])].filter(i=>list[i]).forEach(i=>{
      const x=list[i],url=URL.createObjectURL(x.file);photoURLs.push(url);
      reel.insertAdjacentHTML('beforeend','<figure><img alt="Progress photo" src="'+url+'"><figcaption>'+(i===0?'Start':i===list.length-1?'Current':'Previous')+' · '+esc(x.date)+'</figcaption></figure>');
    });
  };
  $('#phase-filter').onchange=$('#pose-filter').onchange=draw;draw();
  play.onclick=()=>{
    if(play.textContent==='Stop')return draw();
    let i=0;play.textContent='Stop';const tick=()=>{
      if(!dialog.open||!reel.isConnected||document.hidden||$('#privacy-screen')){clearInterval(timer);return;}
      hidePhotos();const x=list[i++%list.length],url=URL.createObjectURL(x.file);photoURLs.push(url);
      reel.innerHTML='<figure class="reel-single"><img alt="Progress photo" src="'+url+'"><figcaption>'+esc(x.date)+'</figcaption></figure>';
    };tick();timer=setInterval(tick,2600);
  };
  dialog.addEventListener('close',()=>{clearInterval(timer);hidePhotos();},{once:true});
}
function prChain(){
  let streak=0;
  const s=activityStats();
  for(const x of s.sessions.slice().reverse()){
    if(!s.prs.some(({r})=>r.day+'@'+r.week===x.k))break;
    streak++;
  }
  return streak;
}
function awardsPlus(){
  const s=activityStats(),rows=allTraining(),volume=list=>round(list.reduce((a,r)=>a+tonnage(r),0));
  const tier=['Bronze','Silver','Gold','Platinum'],thresholds=[1,12,50,100],count=s.sessions.length;
  const perfect=s.sessions.filter(x=>{
    const [d,w]=x.k.split('@').map(Number);
    return session(d,w).every(e=>{
      const r=records(state,e.id,w).current;
      return r&&r.reps.every(n=>n>=e.low)&&successfulSets(r)===e.sets&&r.rating!=='Failed';
    });
  }).length;
  const goal=prefs.contests?.[s.month]||{kind:0,target:12},totals=[s.count,s.monthly.reduce((a,r)=>a+successfulSets(r),0),volume(s.monthly),s.records];
  modal('Awards & recap',`<div class="badge-card"><p class="kicker">${count?tier[thresholds.filter(n=>count>=n).length-1]:'First session ahead'}</p><h3>${count} workouts · ${perfect} perfect</h3><p>${prChain()} consecutive PR workouts · ${s.streak} weeks on schedule</p><p>${volume(rows).toLocaleString()} kg lifetime volume · all programs</p></div>
    <p>Rest days keep your weekly streak. Perfect means every working set reached its minimum with no failed rating. Ranks use completed sessions on this split.</p>
    <div class="feature-grid">${tier.map((t,i)=>btn('rank:'+i,t+' · '+thresholds[i],'secondary','Apply '+t+' accent',count<thresholds[i])).join('')}</div>
    <h3 class="spaced">${s.month} challenge</h3>
    <p>${totals[goal.kind]} / ${Number(goal.target)} ${totals[goal.kind]>=goal.target?'★ achieved':''}</p>
    <label>Track<select name="kind">${['Sessions','Working sets','Kilograms lifted','Personal records'].map((n,i)=>'<option value="'+i+'" '+(+goal.kind===i?'selected':'')+'>'+n+'</option>').join('')}</select></label>
    <label>Target${number('target',Number(goal.target),1,100000000)}</label>${submit('Save challenge')}
    ${btn('year-play','Play year in review','secondary wide')+btn('journey','Journey & unlocked colours','secondary wide')}`,f=>{
      (prefs.contests??={})[s.month]={kind:+f.get('kind'),target:+f.get('target')};storePrefs();awardsPlus();
  });
  dialog.querySelectorAll('[data-action^="rank:"]').forEach((b,i)=>b.onclick=()=>{prefs.accent=['#ff916d','#85e0e7','#f5d05a','#70e1dd'][i];storePrefs();applyLook();});
  $('[data-action=year-play]').onclick=()=>{
    const year=dateKey().slice(0,4),yr=rows.filter(r=>dayOf(r).startsWith(year));
    const frames=[[year,'Your training year'],[new Set(yr.map(dayOf)).size,'days in the gym'],[yr.reduce((a,r)=>a+successfulSets(r),0),'working sets'],[volume(yr).toLocaleString(),'kilograms lifted'],[s.prs.filter(x=>dayOf(x.r).startsWith(year)).length,'personal records on this split']];
    modal('Year in review','<section id="year-frame"></section>'+btn('awards-plus','Back to awards','secondary wide'));
    const el=$('#year-frame');let n=0;
    function frame(){
      if(!dialog.open||!el.isConnected||$('#privacy-screen'))return;
      const [value,title]=frames[n++];el.innerHTML='<div><strong>'+value+'</strong><p>'+title+'</p></div>';
      if(n<frames.length)setTimeout(frame,2300);
    }frame();
  };
}
