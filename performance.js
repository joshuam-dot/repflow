'use strict';
function stampResult(r,old){
  recordSetup(r,old);
  // Combined input is normalized before logging. Keep that meaning even
  // after a settings change, without inferring it for older records.
  if(old?old.perHand:[1,2].includes(prefs.pairEntry?.[r.id])&&loadRule(r,r.week).mode!=='assisted')r.perHand=true;
  if(old){if(old.gymId)r.gymId=old.gymId;return;}
  if(gymProfile())r.gymId=prefs.gym;
  const date=prefs.logDates?.[clockId()];
  if(date&&date<=dateKey())r.time=+localDay(date);
}
const sameMachine=(e,r)=>machineMatches(e,r);
function profileResult(e,r,w){
  if(!r||sameMachine(e,r))return r;
  return records({...state,history:state.history.filter(x=>sameMachine(e,x))},e.id,w).previous;
}
function smartFields(e,saved){
  const history=state.history.filter(r=>r.id===e.id),keys=[...new Set(history.map(r=>r.gymId||''))];
  return `<div id="bank-field"><label>Rep bank target across ${e.sets} working sets${number('bank',Math.min(e.high*e.sets,Math.max(e.low*e.sets,Number(saved.bank)||e.high*e.sets-1)),e.low*e.sets,e.high*e.sets)}</label><p>Complete all sets at the same load and stay above the minimum on each.</p></div>
    <label class="checkbox"><input name="protect" type="checkbox" ${saved.protect?'checked':''}>Review one unusual miss before reducing the handbook target</label>
    <label class="checkbox"><input name="learnLift" type="checkbox" ${prefs.learnLift?.[e.id]?'checked':''}>Learn a step from successful increases for this lift</label>
    <label class="checkbox"><input name="isolate" type="checkbox" ${prefs.gymSpecific?.[e.id]?'checked':''}>Separate targets by gym</label>
    <p>Current gym · ${esc(gymProfile()?.name||'Default')}. Equipment increments take priority. Older untagged results stay under Default.</p>
    ${keys.map(k=>{
      const list=history.filter(r=>(r.gymId||'')===k&&!r.loadMode),best=trainingStats(list).best;
      return best?'<p>'+esc(k?prefs.profiles.find(g=>g.key===k)?.name||'Former gym':'Default')+' · best '+weightText(best.kg)+' × '+best.reps+'</p>':'';
    }).join('')}`;
}
function bankTarget(e,r,step,custom,base,rule){
  const kg=r.weights[0],sum=r.reps.reduce((s,n)=>s+n,0);
  const goal=Math.min(e.high*e.sets,Math.max(e.low*e.sets,rule.bank||e.high*e.sets));
  if(r.reps.length!==e.sets||r.weights.some(x=>x!==kg)||Math.min(...r.reps)<e.low||base.manual||gearWeight(gearFor(e),kg)!==kg)return base;
  if(sum>=goal){
    if(kg&&step>kg*.1+.00001)return custom(kg,e.high,'Rep bank full · choose a smaller step');
    return custom(kg+step,e.low,'Rep bank · '+sum+' / '+goal+' · add one step');
  }
  const parts=r.reps.map(reps=>({kg,reps:Math.min(reps,e.high)}));
  const bottom=Math.min(...parts.map(x=>x.reps));
  parts.find(x=>x.reps===bottom).reps++;
  return {...parts[0],parts,why:'Rep bank · '+sum+' / '+goal+' · add one rep'};
}
function oneOffMiss(e,r){
  const prior=recentLoads(e.id,r.week).filter(x=>sameMachine(e,x)).slice(-2);
  return !r.loadMode&&r.weights.every(n=>n===r.weights[0])&&Math.min(...r.reps)<e.low&&prior.length===2&&prior.every(x=>!x.loadMode&&Math.min(...x.weights)>=r.weights[0]&&Math.min(...x.reps)>=e.low);
}
function simulator(e,span=8){
  const first=week()+Number(!!records(state,e.id,week()).current);
  let prior=records(state,e.id,first).previous;
  const rows=[];
  for(let w=first;w<first+span;w++){
    const lift=session(day(),w).find(x=>x.id===e.id);
    if(!lift){rows.push('<p>W'+w+' · off schedule</p>');continue;}
    const actual=records(state,e.id,w).current;
    if(actual){rows.push('<p>W'+w+' · '+summary(actual)+' logged</p>');prior=actual;continue;}
    const t=targetFor(lift,prior,w);
    rows.push('<div class="plan-item"><b>W'+w+' · '+targetText(lift,t)+'</b><p>'+esc(t?.why||'Log a starting weight first.')+'</p></div>');
    if(!t||t.manual)break;
    prior={id:e.id,week:w,day:day(),time:Date.now(),gymId:prefs.gym,loadMode:t.assisted?'assisted':undefined,weights:t.parts?.map(x=>x.kg)||Array(lift.sets).fill(t.kg),reps:t.parts?.map(x=>x.reps)||Array(lift.sets).fill(t.reps)};
  }
  modal('Progression preview','<h3>'+esc(e.name)+'</h3><p>Assumes you hit each target with today’s equipment and measurements. Stops when manual input is needed. No logs are created.</p><div class="analysis-links">'+[4,8,12].map(n=>btn('span-preview:'+n,n+' weeks','toolbtn','',span===n)).join('')+'</div>'+rows.join(''));
  dialog.querySelectorAll('[data-action^="span-preview:"]').forEach(b=>b.onclick=()=>simulator(e,+b.dataset.action.split(':')[1]));
}
function performanceReport(w=week()){
  const history=state.history.filter(r=>r.split===split()&&r.week<=w);
  const now=history.filter(r=>r.week===w),volume=new Map(),changes=[],seen=new Map();
  for(const r of history){
    const id=r.week+'-'+r.day;volume.set(id,(volume.get(id)||0)+tonnage(r));
    if(!seen.has(r.id))seen.set(r.id,[]);seen.get(r.id).push(r);
  }
  const ranked=[],skips=[];
  for(const [id,logs] of seen){
    const good=logs.filter(r=>sameMachine({id},r)&&estimate(r)).sort((a,b)=>a.time-b.time);
    const first=good[0],last=good.at(-1);
    if(good.length>1){
      const gain=estimate(last)/estimate(first)-1,months=(last.time-first.time)/2629800000;
      ranked.push({name:last.name,gain,monthly:months>=1?round((estimate(last)-estimate(first))/months):null});
    }
    const count=logs.filter(r=>r.methods?.some(m=>m?.kind==='skip')||r.reps.some(n=>n===0)).length;
    if(count)skips.push({name:logs[0].name,count});
  }
  const workouts=new Map(history.map(r=>[r.week+'-'+r.day,r]));
  for(const r of workouts.values())if(state.short?.[split()+'-'+r.day+'@'+r.week]){
    for(const ex of session(r.day,r.week))if(!records(state,ex.id,r.week).current){
      const x=skips.find(x=>x.name===ex.name);if(x)x.count++;else skips.push({name:ex.name,count:1});
    }
  }
  ranked.sort((a,b)=>b.gain-a.gain);skips.sort((a,b)=>b.count-a.count);
  const peak=[...volume].sort((a,b)=>b[1]-a[1])[0];
  for(const r of now){
    const prev=records(state,r.id,w).previous;
    const a=prev&&trainingStats([prev]).best,b=trainingStats([r]).best;
    const comparable=a&&b&&!r.loadMode&&!prev.loadMode&&(!prefs.gymSpecific?.[r.id]||r.gymId===prev.gymId);
    const delta=comparable?round(b.kg-a.kg)||b.reps-a.reps:0;
    const label=comparable?(delta?(delta>0?'+':'')+delta+(a.kg===b.kg?' reps':' kg'):'Maintained'):'—';
    changes.push('<div class="plan-item"><div class="line"><b>'+esc(r.name)+'</b><strong class="'+(delta>0?'positive':delta<0?'negative':'')+'">'+label+'</strong></div><p>'+(prev?summary(prev)+' → ':'')+summary(r)+'</p></div>');
  }
  const block=prefs.blocks?.[split()],size=block?.span||4,base=block?.start||1,start=base+Math.floor((w-base)/size)*size;
  const period=n=>{const list=history.filter(r=>r.week>=n&&r.week<n+size);return list.reduce((s,r)=>s+successfulSets(r),0)+' working sets · '+fmtKg(list.reduce((s,r)=>s+tonnage(r),0));};
  modal('Performance report',`<div class="line">${btn('report-earlier','‹','toolbtn','',w<=1)}<b>${split()}-day · Week ${w}</b>${btn('report-later','›','toolbtn')}</div>
    <p>Best successful set compared with the previous result. A weight change takes priority over a rep change.</p>
    ${changes.join('')||'<p>No results for this week.</p>'}
    <h3>Session volume record</h3><p>${peak?'W'+peak[0].split('-')[0]+' · '+nameOfDay(+peak[0].split('-')[1])+' · '+fmtKg(peak[1]):'No sessions.'}</p>
    <h3>Block comparison</h3><p>${size} weeks per block · current through W${w}<br>${start>=base?'W'+start+' · '+period(start):'Block not started'}<br>${start-size>=base?'W'+(start-size)+' · '+period(start-size):'No prior block.'}</p>
    <h3>Since starting · estimated max</h3><p>Comparable sets of 1–10 reps. Average gain per month appears after a month of data.</p>
    ${ranked.map(x=>'<p>'+esc(x.name)+' · '+percent(x.gain)+(x.monthly!=null?' · '+x.monthly+' kg/month':'')+'</p>').join('')||'<p>Log comparable sessions to start ranking.</p>'}
    <h3>Skipped or missed</h3>${skips.map(x=>'<p>'+esc(x.name)+' · '+x.count+' sessions</p>').join('')||'<p>No recorded misses.</p>'}
    <h3>Goal estimates</h3>${Object.entries(state.goals||{}).filter(([id])=>+id[0]===split()).map(([id,g])=>{
      const history=goalHistory(id);
      return '<b class="goal-title">'+esc(goalName(id))+' · '+loggedLoad(history,g)+'</b><p>'+esc(goalForecast(id,g,history))+'</p>'+paceRange(id,g,history);
    }).join('')||'<p>Save a goal from the exercise menu.</p>'}
    ${btn('patterns','Sleep, food & recovery','secondary wide')}`);
  $('[data-action=report-earlier]').onclick=()=>performanceReport(w-1);
  $('[data-action=report-later]').onclick=()=>performanceReport(w+1);
}
function checkInExtras(d){
  const select=(k,name,value)=>'<label>'+name+'<select name="'+k+'"><option value="">Skip</option>'+[0,1,2,3,4].map(n=>'<option value="'+n+'" '+(value===n?'selected':'')+'>'+n+(n===0?' · Low':n===4?' · High':'')+'</option>').join('')+'</select></label>';
  return '<div class="fields">'+select('stress','Stress',d.stress)+select('motivation','Motivation',d.motivation)+'</div><details class="checklist"><summary>Muscle soreness</summary><div class="fields">'+muscles.map((name,i)=>select('sore'+i,name,d.areas?.[i])).join('')+'</div></details>';
}
function patterns(){
  const rows=Object.entries(food.days).sort(([a],[b])=>a.localeCompare(b)).slice(-60);
  const sleep=rows.filter(([,x])=>x.sleep!=null).map(([date,x])=>({date,v:x.sleep}));
  const changes=sleep.slice(1).flatMap((x,i)=>shiftDate(sleep[i].date,1)===x.date?[Math.abs(x.v-sleep[i].v)]:[]);
  const sore=muscles.map((name,i)=>{
    const list=rows.filter(([,d])=>d.areas?.[i]!=null);
    if(!list.length)return '';
    const after=list.filter(([date])=>state.history.some(r=>r.muscle===i&&dayOf(r)===shiftDate(date,-1)));
    return '<p>'+name+' · latest '+list.at(-1)[1].areas[i]+'/4'+(after.length?' · day after training '+round(after.reduce((sum,[date,d])=>sum+d.areas[i],0)/after.length)+'/4 ('+after.length+' entries)':'')+'</p>';
  });
  modal('Recovery patterns',`<h3>Sleep hours</h3><div id="sleep-chart"></div>
    <p>${changes.length?'Average consecutive-night difference · '+round(changes.reduce((a,b)=>a+b,0)/changes.length)+' hours':'Log consecutive nights to compare.'}</p>
    ${btn('health-import','Samsung Health','secondary wide')}
    <h3 class="spaced">Training results by sleep and food</h3><p>Change in estimated strength grouped by your median. Associations only. Incomplete diaries can skew results.</p>${correlations()}
    <h3>Muscle soreness</h3>${sore.join('')||'<p>Add muscle ratings at check-in.</p>'}
    ${btn('readiness','Check in','secondary wide')}${btn('return-plan','Return after a break','secondary wide')}`);
  plot($('#sleep-chart'),sleep,'h');
}
function gapDays(){
  const last=state.history.filter(r=>r.reps.some(Boolean)).map(dayOf).sort().at(-1);
  return last?Math.round((localDay(dateKey())-localDay(last))/86400000):0;
}
function comeback(){
  const gap=gapDays();
  modal('Return after a break',`<p>${gap?gap+' days since the last logged lift. ':''}Choose your own percentages of each lift’s previous load for two program weeks. The second week uses the same baseline. Only regular weighted lifts with an existing result are eligible. Check every load.</p>
    <div class="fields"><label>W${week()} (%)${number('one',85,1,100)}</label><label>W${week()+1} (%)${number('two',95,1,100)}</label></div>
    ${submit('Preview plan')}${prefs.returnPlan?.[split()]?btn('cancel-return','Remove return plan','secondary wide'):''}`,data=>{
    const fractions=[+data.get('one'),+data.get('two')];if(fractions[1]<fractions[0])return $('#error').textContent='Choose a gradual increase.';
    const loads={},preview=[];
    for(let d=0;d<split();d++)for(const e of session(d)){
      const r=workingResult(profileResult(e,records(state,e.id,week()).previous,week()));
      if(!r||r.loadMode||loadRule(e,week()).mode!=='regular'||!Math.min(...r.weights))continue;
      const gear=gearFor(e),step=gear?.step||e.step;
      const targets=fractions.map(p=>Math.floor((Math.min(...r.weights)*p/100+.000001)/step)*step).map(n=>gearWeight(gear,round(n)));
      if(targets.some(n=>!n||n>Math.min(...r.weights)))continue;
      loads[e.id]=targets;preview.push('<p>'+esc(e.name)+' · '+targets.map(weightText).join(' → ')+'</p>');
    }
    if(!preview.length)return $('#error').textContent='Choose a training week after a recorded weighted workout.';
    modal('Review return loads',preview.join('')+'<p>Only unstarted lifts change. Lower deload targets still apply.</p>'+submit('Approve return plan'),()=>{
      (prefs.returnPlan??={})[split()]={w:week(),gym:prefs.gym,loads};storePrefs();dialog.close();render();
    });
  });
  const off=$('[data-action=cancel-return]');if(off)off.onclick=()=>{delete prefs.returnPlan[split()];storePrefs();dialog.close();render();};
}
