'use strict';
const averageOf=xs=>xs.length?round(xs.reduce((a,b)=>a+b,0)/xs.length):null;
const msDays=(a,b)=>Math.round((localDay(b)-localDay(a))/86400000);
const logScore=r=>Math.max(0,...r.weights.map((kg,i)=>r.reps[i]>0&&!r.loadMode?kg*(1+Math.min(r.reps[i],15)/30):0));
function percentChange(a,b){return a>0?round((b/a-1)*100):null;}
function recentComparison(e){
  const rows=recentLoads(e.id,week()+1).filter(r=>sameMachine(e,r)&&!r.loadMode&&logScore(r)>0).slice(-12);
  const latest=rows.at(-1),prior=rows.at(-2),start=rows[0],last3=rows.slice(-3).map(logScore);
  const change=prior?percentChange(logScore(start),logScore(latest)):null;
  const flat=rows.length>=3&&Math.max(...last3)<=Math.min(...last3)*1.015;
  const falling=last3.length===3&&last3[1]<last3[0]*.99&&last3[2]<last3[1]*.99;
  const reason=latest&&prefs.misses?.[detailId(latest,latest.week)];
  return {e,rows,change,latest,prior,start,flat,falling,reason};
}
function rankLifts(){return futureLifts(week()).map(recentComparison).sort((a,b)=>(b.change??-Infinity)-(a.change??-Infinity));}
function deficitList(){
  const plan=futureLifts(week()+1);
  const items=muscles.map((n,i)=>({n,i,goal:+prefs.muscleGoals?.[i]||0,sets:plan.filter(e=>e.muscle===i).reduce((s,e)=>s+e.sets,0)}));
  return items.filter(x=>x.sets<x.goal).sort((a,b)=>(b.goal-b.sets)-(a.goal-a.sets));
}
function missedAdvice(reason){
  const tips={'Equipment unavailable':'Check your equipment list or choose a different machine.','Technique':'Review your setup and compare sets on the same variation.','Fatigue':'Compare the check-in and rest time with your other sessions.','Short on time':'Use a finish time to prioritise the remaining lifts.','Load too heavy':'Review your last working load and the smallest available step.'};
  return Object.hasOwn(tips,reason)?tips[reason]:'Check the circumstances in your lift history.';
}
function fatigueSummary(){
  const down=rankLifts().filter(x=>x.falling&&!['Equipment unavailable','Technique','Short on time'].includes(x.reason)&&!x.latest.hold&&x.latest.week>=week()-1&&x.latest.week-x.rows.at(-3).week<=4);
  const count=new Set(down.map(x=>x.e.name)).size;
  return count>=2?'Two consecutive declines on '+count+' lifts. Review a lighter week.':'';
}
function previewLight(e,w){
  const k=detailId(e,w),rules=prefs.rules??={},old=rules[k];
  if(prefs.overrides?.[k])return 'Manual override takes priority';
  try{rules[k]='light';const t=targetFor(e,records(state,e.id,w).previous,w);return t?(t.manual?'Review · ':'')+targetText(e,t):'Choose starting weight';}
  finally{if(old==null)delete rules[k];else rules[k]=old;}
}
function trendProjection(item){
  const rows=item.rows.filter(x=>estimate(x)>0);
  if(rows.length<4)return 'Need four logs with 1–10 reps.';
  const first=rows[0],last=rows.at(-1),span=msDays(dayOf(first),dayOf(last));
  if(span<21)return 'Need at least three weeks of comparable history.';
  const rate=(estimate(last)-estimate(first))/span;
  return [3,6,12].map(m=>{const kg=round(estimate(last)+rate*30.44*m);return m+'m · '+(kg>0&&kg<=2000?weightText(kg):'outside range');}).join(' / ');
}
function splitComparison(){
  const data=[3,6].map(n=>{
    const groups=new Map();
    for(const r of state.history.filter(r=>r.split===n&&workingResult(r)&&!r.loadMode).sort((a,b)=>a.time-b.time)){
      const key=JSON.stringify([r.name,r.gymId||'',prefs.configByResult?.[detailId(r,r.week)]||'']);
      const value=logScore(workingResult(r));if(!value)continue;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push({value,d:dayOf(r)});
    }
    const rates=new Map();
    for(const [k,rows] of groups){
      const first=rows[0],last=rows.at(-1),days=msDays(first.d,last.d);
      if(rows.length>=3&&days>=14)rates.set(k,percentChange(first.value,last.value)*28/days);
    }
    return rates;
  });
  const common=[...data[0].keys()].filter(k=>data[1].has(k));
  return common.length?data.map((g,i)=>(i?6:3)+' days · '+averageOf(common.map(k=>g.get(k)))+'% per four weeks').join(' / ')+' · '+common.length+' matched exercise setups.':'Need the same exercise and setup on both splits with three logs over at least two weeks each.';
}
function blockReview(){
  const span=+prefs.reviewSpan||4,start=1+Math.floor((week()-1)/span)*span;
  const range=w=>state.history.filter(x=>x.split===split()&&x.week>=w&&x.week<w+span);
  const sets=rs=>rs.reduce((n,r)=>n+successfulSets(r),0);
  const part=w=>{const list=range(w);return 'Weeks '+w+'–'+(w+span-1)+' · '+sets(list)+' working sets · '+fmtKg(list.reduce((a,x)=>a+tonnage(x),0));};
  const compare=rankLifts().flatMap(({e})=>{
    const scores=w=>range(w).filter(x=>x.id===e.id&&sameMachine(e,x)).map(workingResult).filter(Boolean).map(logScore).filter(Boolean);
    const a=scores(start-span),b=scores(start);
    return a.length&&b.length?[percentChange(Math.max(...a),Math.max(...b))]:[];
  });
  return '<p>'+part(start)+'</p>'+(start>1?'<p>'+part(start-span)+'</p>':'')+'<p>'+(compare.length?averageOf(compare)+'% average change in best score on '+compare.length+' shared lifts. ':'')+'Next review at end of week '+(start+span-1)+'. Partial blocks include only saved sets.</p>';
}
function trainingReview(){
  const list=rankLifts(),gaps=deficitList(),alert=fatigueSummary(),w=week()+1;
  const ratios=list.filter(x=>x.latest&&massOn(dayOf(x.latest))).map(x=>({e:x.e,r:round(topWeight(x.latest)/massOn(dayOf(x.latest)))})).sort((a,b)=>b.r-a.r);
  const pairs=[[0,3],[4,2],[5,6]];
  const scores=muscles.map((_,i)=>averageOf(list.filter(x=>x.e.muscle===i&&x.change!=null).map(x=>x.change)));
  modal('Training review',`<div class="plan-item"><b>${alert||'No repeated decline across multiple lifts'}</b>
    <p>${gaps.length?'Next week below your weekly targets · '+gaps.map(x=>x.n+' −'+(x.goal-x.sets)+' sets').join(' · '):'Set personal weekly targets in the muscle dashboard to check gaps.'}</p>
    ${btn('deload:'+w,'Preview a lighter week','secondary wide')+btn('accessory-lab','Review accessory plan','secondary wide')}</div>
    <h3>Block comparison</h3>${blockReview()}<label>Weeks per review${number('span',+prefs.reviewSpan||4,4,8)}</label>${submit('Update review interval')}
    <h3 class="spaced">Three vs six days</h3><p>${splitComparison()}</p>
    <h3>Progress by movement</h3><p>Heaviest rep-adjusted set over up to 12 logs. Score uses weight × (1 + reps ÷ 30), capped at 15 reps. Comparing progress cannot prove which exercise caused it.</p>
    ${list.filter(x=>x.latest).map(x=>`<details class="checklist"><summary>${esc(x.e.name)} · ${x.change==null?'First entry':x.change+'%'}${x.falling?' ↓':x.flat?' · flat':''}</summary>
    <p>${x.rows.length} entries · ${x.reason?'Latest reason · '+esc(x.reason)+'. '+missedAdvice(x.reason):x.falling?'Compare missed sets, machine and check-ins.':x.flat?'Review equipment steps or rotate a variation.':'Keep the current progression while it works.'}</p>
    ${barSeries(x.rows.map(r=>round(logScore(r))))}<p>Estimated max if recent pace continued<br>${trendProjection(x)}</p>
    ${state.goals?.[x.e.id]?'<p>'+esc(goalForecast(x.e.id,state.goals[x.e.id]))+'</p>':''}</details>`).join('')||'<p>Log a weighted exercise to start.</p>'}
    <p class="hint">Projections extend your observed trend. Longer horizons are increasingly uncertain. These are not set prescriptions.</p>
    <h3>Balance · change by group</h3>${pairs.map(([a,b])=>'<p>'+muscles[a]+' '+(scores[a]??'—')+'% / '+muscles[b]+' '+(scores[b]??'—')+'%</p>').join('')}
    <h3>Load relative to body mass</h3>${ratios.map(x=>'<p>'+esc(x.e.name)+' · '+x.r+'×</p>').join('')||'<p>Save a weigh-in before training.</p>'}
    ${btn('scorecard','Monthly scorecard','secondary wide')+btn('sleep-report','Recovery comparisons','secondary wide')}`,f=>{prefs.reviewSpan=+f.get('span');storePrefs();trainingReview();});
}
const suggestions=['Cable fly','Lateral raise','Rope pushdown','Cable row','Hammer curl','Leg extension','Seated leg curl','Standing calf raise','Cable crunch'];
function accessoryLab(){
  const list=rankLifts().filter(x=>x.e.from&&x.e.until!==x.e.from+1),gaps=deficitList();
  const mins=finishTime()?Math.max(0,(finishTime()-Date.now())/60000):prefs.limits[clockId()]||30;
  const spare=minutePlan(mins).left;
  const candidates=muscles.map((name,i)=>{
    const gap=gaps.find(x=>x.i===i),sets=Math.min(3,gap?gap.goal-gap.sets:2);
    return {name,i,sets,gap,cost:Math.ceil(1+sets*1.75)};
  }).filter(x=>session().some(y=>!y.from&&y.muscle===x.i)||x.gap).sort((a,b)=>Number(!!b.gap)-Number(!!a.gap));
  modal('Accessory planner',`<p>${Math.floor(Math.max(0,spare))} min after planned lifts · ${Math.floor(mins)} min budget. Estimates use 45 seconds per set and a minute of rest.</p>
      ${btn('accessory-groups','Reusable accessory groups','secondary wide')}
    ${candidates.map((x,i)=>'<div class="plan-item"><b>'+suggestions[x.i]+'</b><p>'+x.name+' · '+(x.gap?x.gap.goal-x.gap.sets+' sets below goal':'Optional')+' · '+x.sets+' sets · '+x.cost+' min · '+(x.cost<=spare?'fits today':'plan for later')+'</p>'+btn('suggest:'+i,'Review addition','secondary wide')+'</div>').join('')}
    <h3>Recurring accessories</h3>${list.map(({e,flat,falling,change,latest,reason},j)=>{
      const gap=gaps.find(x=>x.i===e.muscle),t=targetFor(e,latest,week()+1);
      return '<div class="plan-item"><b>'+esc(e.name)+'</b><p>'+(change==null?'Build a baseline':change+'% change')+' · '+(reason?esc(reason)+' · ':'')+(falling||flat?'Try '+(e.name===suggestions[e.muscle]?'another '+muscles[e.muscle]+' variation':suggestions[e.muscle]):gap&&change>0&&e.sets<10?'Consider one more set toward your target.':t?'Next · '+targetText(e,t):'Log your first set.')+'</p>'+btn('cycle:'+j,'Progression & cycle','secondary wide')+btn('sets-plan:'+j,'Review sets or pause','secondary wide')+'</div>';
    }).join('')||'<p>Add your first accessory to start comparing results.</p>'}${btn('growth','Personal muscle targets','secondary wide')}`);
  candidates.forEach((x,i)=>$('[data-action="suggest:'+i+'"]').onclick=()=>{
    accessory(session().find(e=>!e.from&&e.muscle===x.i)||session().find(e=>!e.from));
    if($('#dialog .resume-note'))return;
    for(const [k,v] of Object.entries({name:suggestions[x.i],muscle:x.i,sets:x.sets}))$('#dialog [name='+k+']').value=v;
  });
  list.forEach(({e},i)=>{
    $('[data-action="cycle:'+i+'"]').onclick=()=>progressionPanel(e);
    $('[data-action="sets-plan:'+i+'"]').onclick=()=>reviseLift(e);
  });
}
function recoveryRows(){
  const list=[];
  for(const e of futureLifts(week())){
    const rows=recentLoads(e.id,week()+1).filter(r=>sameMachine(e,r)&&!r.loadMode&&logScore(r)>0);
    rows.slice(1).forEach((r,i)=>{
      const d=dayOf(r),s=foodDay(d);
      list.push({d,sleep:s.sleep,energy:s.energy,rest:prefs.healthDays?.[d]?.resting,change:percentChange(logScore(rows[i]),logScore(r))});
    });
  }
  return list;
}
function sleepComparison(){
  const rows=recoveryRows().filter(x=>x.sleep!=null);
  return ['Under 6 h','6 to under 8 h','8 h or more'].map((label,i)=>{
    const a=rows.filter(x=>(x.sleep<6?0:x.sleep<8?1:2)===i);
    return '<p>'+label+' · '+(a.length?averageOf(a.map(x=>x.change))+'% · '+a.length+' lift comparisons':'No matched logs')+'</p>';
  }).join('');
}
function sleepReport(){
  const end=dateKey(),aim=+prefs.sleepAim||8,rows=recoveryRows(),mode=foodDay(end).mode||food.mode;
  const series=Array.from({length:28},(_,i)=>{
    const d=shiftDate(end,i-27);
    return {d,sleep:foodDay(d).sleep,rest:prefs.healthDays?.[d]?.resting,steps:prefs.walkSteps?.[d],energy:foodDay(d).energy};
  });
  const avg=(list,k)=>averageOf(list.map(x=>x[k]).filter(Number.isFinite))??'—';
  const recent=series.slice(-7),nights=recent.filter(x=>Number.isFinite(x.sleep)),mean=avg(nights,'sleep');
  const goal=prefs.stepGoal?.[mode]||0;
  modal('Weekly recovery',`<p>${recent[0].d} – ${end} · ${esc(mode)}</p>
    <div class="plan-item"><b>${mean} h average · ${nights.length} nights</b><p>${nights.length?'Shortfall vs your goal · '+round(nights.reduce((s,x)=>s+Math.max(0,aim-x.sleep),0))+' h':'Set your own target and log sleep.'}</p>
    <p>${nights.length>1?'Typical variation · '+round(Math.sqrt(nights.reduce((s,x)=>s+(x.sleep-mean)**2,0)/nights.length))+' h':'Two nights needed for consistency.'}</p>
    <p>Today · ${Number(prefs.walkSteps?.[end])||0} ${goal?' / '+Number(goal):''} steps</p>
    ${btn('readiness','Morning check-in','secondary wide')+btn('health-import','Update Samsung readings','secondary wide')}</div>
    <h3>Resting heart rate · 28 days</h3>${barSeries(series.map(x=>x.rest))}<p>Last 7 days · ${avg(recent,'rest')} bpm · previous 7 · ${avg(series.slice(14,21),'rest')} bpm</p>
    <h3>Four weeks of recovery and lifting</h3>
    ${[0,7,14,21].map(i=>{
      const span=series.slice(i,i+7),matches=rows.filter(x=>x.d>=span[0].d&&x.d<=span[6].d);
      return '<div class="plan-item"><b>'+span[0].d+'</b><p>Sleep '+avg(span,'sleep')+' h · energy '+avg(span,'energy')+'/4 · steps '+avg(span,'steps')+' · lifting '+avg(matches,'change')+'%</p></div>';
    }).join('')}
    <h3>Sleep and performance</h3>${sleepComparison()}<p class="hint">Average change from the previous comparable log for each lift. Missing days are excluded. Associations do not establish cause. This is a training diary, not a diagnosis.</p>
    <label>Nightly target in hours${number('aim',aim,1,24,.25)}</label>
    ${['Bulking','Maintenance','Cutting'].map(k=>'<label>'+k+' steps · 0 disables'+number(k,+prefs.stepGoal?.[k]||0,0,200000)+'</label>').join('')}${submit('Save personal targets')}`,f=>{
      prefs.sleepAim=+f.get('aim');prefs.stepGoal=Object.fromEntries(['Bulking','Maintenance','Cutting'].map(k=>[k,+f.get(k)]));storePrefs();sleepReport();
  });
}
