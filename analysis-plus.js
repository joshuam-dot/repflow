'use strict';
const averageOf=xs=>xs.length?round(xs.reduce((a,b)=>a+b,0)/xs.length):null;
const msDays=(a,b)=>Math.round((localDay(b)-localDay(a))/86400000);
const workingScore=(kg,reps)=>kg*(1+Math.min(reps,15)/30);
function percentChange(a,b){return a>0?round((b/a-1)*100):null;}
// Work from the original positions. Progression removes drop sets and skips,
// which would move later weights away from their saved method and set number.
function recentComparison(e){
  const today=dateKey(),gym=gymProfile(),machine=prefs.fine?.[e.id]?.setup||'';
  const assisted=loadRule(e,week()).mode==='assisted',perHand=!assisted&&[1,2].includes(prefs.pairEntry?.[e.id]);
  const setup=[gym?.name||'No gym label',machine||'No machine label',assisted?'Assisted':perHand?'Per hand':'Standard load'].join(' · ');
  const excluded={},logs=[],points=[];
  const omit=reason=>{excluded[reason]=(excluded[reason]||0)+1;};
  for(const r of state.history){
    if(r.id!==e.id||r.split!==split()||r.week>week()||!Number.isFinite(new Date(r.time).getTime())||dayOf(r)>today)continue;
    if(r.name!==e.name||r.muscle!==e.muscle){omit('Different exercise');continue;}
    if((r.gymId||'')!==(gym?.key||'')||recordedMachine(r)!==machine){omit('Different gym or machine');continue;}
    if(assisted||r.loadMode||!!r.perHand!==perHand){omit('Assisted or different load type');continue;}
    logs.push(r);
    const indices=r.weights.map((_,i)=>i).filter(i=>ordinaryScore(r,i)>0);
    if(!indices.length){omit('No standard weighted set with reps');continue;}
    const i=indices.reduce((best,j)=>ordinaryScore(r,j)>ordinaryScore(r,best)?j:best);
    const weights=indices.map(j=>r.weights[j]),reps=indices.map(j=>r.reps[j]);
    points.push({r,i,score:ordinaryScore(r,i),peak:Math.max(...weights),max:estimate({weights,reps}),positions:indices.join(',')});
  }
  logs.sort((a,b)=>a.week-b.week);points.sort((a,b)=>a.r.week-b.r.week);
  const recent=points.slice(-12),rows=recent.map(x=>x.r),latest=rows.at(-1),last=logs.at(-1);
  const change=recent.length>1?percentChange(recent[0].score,recent.at(-1).score):null;
  const tail=recent.slice(-3),last3=tail.map(x=>x.score);
  const comparable=tail.length===3&&tail.every(({r,positions},j)=>r===logs.at(j-3)&&!r.hold&&positions===tail[0].positions&&
    (!j||dayOf(r)>dayOf(tail[j-1].r)));
  const flat=comparable&&Math.max(...last3)<=Math.min(...last3)*1.015;
  const falling=comparable&&last3[1]<last3[0]*.99&&last3[2]<last3[1]*.99;
  const reason=last&&prefs.misses?.[detailId(last,last.week)];
  return {e,rows,points:recent,logs,change,latest,flat,falling,reason,setup,excluded,comparable,older:points.length-recent.length};
}
function trendDetails({points,setup,excluded,comparable,flat,falling,older}){
  const skipped=Object.entries(excluded).map(([reason,n])=>reason+' · '+n);
  if(older)skipped.push('Earlier than the latest 12 · '+older);
  if(!points.length&&!skipped.length)return '';
  const signal=falling?'Each of the last two scores fell by more than 1%.':flat?'The last three scores are within 1.5%.':
    comparable?'No repeated decline or flat trend.':'A trend needs three comparable logs on increasing dates, with the same scored set positions and no holds.';
  const lines=points.map(({r,i,score},j)=>{
    const delta=j?scoreChange(percentChange(points[j-1].score,score))+' vs previous':'Baseline';
    return `<div class="split-point"><b>${esc(dayOf(r))} · W${r.week} D${r.day+1}</b>
      <span>Set ${i+1} · ${esc(loggedSetText(r,i))}${r.hold?' · Held':''}</span>
      <small>Score ${displayLoad(score)} · ${delta}</small></div>`;
  }).reverse().join('');
  return `<details class="checklist lift-trend"><summary>Sets behind the trend · ${points.length}</summary>
    <p class="split-label">${esc(setup)}</p><p>${signal}</p>${lines}
    ${skipped.length?'<p>Excluded logs<br>'+skipped.join('<br>')+'</p>':''}
    <p>Best standard set each week. Score = weight × (1 + reps ÷ 30), capped at 15 reps. Overall change compares the baseline with the most recent score.</p></details>`;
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
function fatigueSummary(list=rankLifts()){
  const down=list.filter(x=>x.falling&&x.latest.week>=week()-1&&x.latest.week-x.rows.at(-3).week<=4&&
    x.rows.slice(-3).every(r=>!['Equipment unavailable','Technique','Short on time'].includes(prefs.misses?.[detailId(r,r.week)])));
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
  const rows=item.points.filter(x=>x.max>0);
  if(rows.length<4)return 'Need four logs with 1–10 reps.';
  if(rows.some((x,i)=>i&&dayOf(x.r)<=dayOf(rows[i-1].r)))return 'Need distinct dates in training order.';
  const first=rows[0],last=rows.at(-1),span=msDays(dayOf(first.r),dayOf(last.r));
  if(span<21)return 'Need at least three weeks of comparable history.';
  const rate=(last.max-first.max)/span;
  return [3,6,12].map(m=>{const kg=round(last.max+rate*30.44*m);return m+'m · '+(kg>0&&kg<=2000?loggedLoad(last.r,kg):'outside range');}).join(' / ');
}
// Compare the recorded setup even if a variation was replaced or retired.
function reviewSetup(r,gyms){
  const machine=recordedMachine(r),gym=r.gymId||'';
  const key=JSON.stringify([r.name,r.muscle,gym,machine,!!r.perHand,r.loadMode||'']);
  if(gym&&!gyms.has(gym))gyms.set(gym,prefs.profiles.find(g=>g.key===gym)?.name||'Saved gym '+(gyms.size+1));
  const load=r.loadMode?'Assisted':r.perHand?'Per hand':'Standard load';
  const label=[r.name,muscles[r.muscle],gyms.get(gym)||'No gym label',machine||'No machine label',load].join(' · ');
  return {key,label};
}
const ordinaryScore=(r,i)=>!r.loadMode&&r.weights[i]>0&&r.reps[i]>0&&!r.methods?.[i]?workingScore(r.weights[i],r.reps[i]):0;
// The same lift can appear more than once on a date, including via linked
// accessories. Count one best ordinary set per setup, program and date.
function splitSetups(position=0){
  const groups=new Map(),today=dateKey(),gyms=new Map(),positions=new Set();
  for(const r of state.history){
    if(![3,6].includes(r.split)||r.loadMode||!Number.isFinite(new Date(r.time).getTime()))continue;
    const date=dayOf(r);
    if(date>today)continue;
    const {key,label}=reviewSetup(r,gyms);
    r.weights.forEach((kg,i)=>{
      const score=ordinaryScore(r,i);
      if(!score)return;
      positions.add(i+1);
      if(position&&position!==i+1)return;
      if(!groups.has(key))groups.set(key,{key,label,3:new Map(),6:new Map()});
      const dates=groups.get(key)[r.split];
      const best=dates.get(date);
      if(!best||score>best.score)dates.set(date,{date,r,i,score});
    });
  }
  const setups=[...groups.values()].map(group=>{
    const series=[3,6].map(n=>{
      const rows=[...group[n].values()].sort((a,b)=>a.date.localeCompare(b.date));
      const first=rows[0],last=rows.at(-1),days=first?msDays(first.date,last.date):0;
      const rate=rows.length>=3&&days>=14?(last.score/first.score-1)*100*28/days:null;
      return {n,rows,days,rate};
    });
    return {key:group.key,label:group.label,series,matched:series.every(x=>x.rate!=null)};
  }).sort((a,b)=>Number(b.matched)-Number(a.matched)||a.label.localeCompare(b.label));
  return {setups,positions:[...positions].sort((a,b)=>a-b)};
}
function splitComparison({setups}=splitSetups()){
  const common=setups.filter(x=>x.matched);
  if(!common.length)return 'Each split needs three logs on separate dates spanning at least 14 days for the same exercise and setup.';
  return [3,6].map((n,i)=>n+' days · '+scoreChange(averageOf(common.map(x=>x.series[i].rate)))).join(' / ')+
    ' per four weeks across '+common.length+' matched setup'+(common.length===1?'':'s')+'.';
}
function splitSeries({n,rows,days,rate},matched){
  const top='<h3>'+n+'-day program</h3>';
  if(!rows.length)return '<section class="day-metric">'+top+'<p>No eligible sets in this program.</p></section>';
  const line=({date,r,i,score})=>`<div class="split-point"><b>${esc(date)} · W${r.week} D${r.day+1}</b>
    <span>Set ${i+1} · ${esc(loggedSetText(r,i))}</span><small>Score ${displayLoad(score)}</small></div>`;
  const note=rate==null?[rows.length<3?'Need '+(3-rows.length)+' more date'+(rows.length===2?'':'s'):'',days<14?'Need a 14-day span':''].filter(Boolean).join(' · '):
    matched?scoreChange(round(rate))+' per four weeks':'Ready · waiting for the other split';
  return `<section class="day-metric">${top}<p>${rows.length} training date${rows.length===1?'':'s'}${days?' · '+days+' day'+(days===1?'':'s')+' apart':''}<br><b>${note}</b></p>
    ${line(rows[0])}
    ${rows.length>2?'<details class="checklist"><summary>Between these dates · '+(rows.length-2)+'</summary>'+rows.slice(1,-1).map(line).join('')+'</details>':''}
    ${rows.length>1?line(rows.at(-1)):''}</section>`;
}
function reviewPicker(id){
  return `<div id="${id}-filter-row" hidden><input type="search" id="${id}-filter" aria-label="Filter exercise list" maxlength="64" placeholder="Find a lift, gym or machine">
    <p class="hint" id="${id}-count" role="status" hidden></p></div>
    <label id="${id}-picker">Exercise and setup<select id="${id}-setup"></select></label>
    <div id="${id}-details"></div>`;
}
function bindReviewPicker(id,prefix,show){
  const input=$('#'+id+'-filter'),picker=$('#'+id+'-setup'),count=$('#'+id+'-count');
  let items=[],selected;
  function select(){
    const item=picker.value===''?null:items[+picker.value];
    if(item)selected=item.key;
    if(!item&&items.length)$('#'+id+'-details').replaceChildren();
    else show(item);
  }
  function filter(){
    const words=input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const options=[];
    items.forEach((x,i)=>{
      const text=prefix(x)+x.label;
      if(words.every(w=>text.toLowerCase().includes(w)))options.push(new Option(text,String(i),false,x.key===selected));
    });
    picker.replaceChildren(...options);
    $('#'+id+'-picker').hidden=!options.length;
    count.hidden=!words.length;
    count.textContent=options.length?options.length+' of '+items.length+' setups · summary unchanged':'No matching setups. Clear the search to see all lifts.';
    select();
  }
  input.oninput=filter;picker.onchange=select;
  return setups=>{
    items=setups;
    input.value='';
    $('#'+id+'-filter-row').hidden=items.length<4;
    filter();
  };
}
function compareSplits(){
  let data=splitSetups();
  modal('Compare splits',`<p>Three vs six training days · all logged weeks through today.</p>
    <label>Working set<select id="split-position"><option value="0">Best set each day</option>${data.positions.map(n=>'<option value="'+n+'">Set '+n+' only</option>').join('')}</select></label>
    <p id="split-result" class="tip" role="status"></p>
    ${reviewPicker('split')}
    <details class="checklist"><summary>How this comparison works</summary>
      <p>Each split needs at least three distinct dates spanning 14 days or more. Exercise name, muscle, gym, machine and per-hand setting must match. Unlabelled records can only match other unlabelled records.</p>
      <p>Each date uses its highest score for the chosen set number or all positions. Score = weight × (1 + reps ÷ 30), capped at 15 reps. Assisted, zero-load, missed and special sets are excluded.</p>
      <p>First-to-last percentage change × 28 ÷ elapsed days gives the four-week rate. Matched setups count equally. Different training periods can affect results. This doesn’t change your program or targets.</p></details>
    ${btn('training-review','Training review','secondary wide')}`);
  const position=$('#split-position');
  const update=bindReviewPicker('split',x=>(x.matched?'Matched':'Pending')+' · ',item=>{
    $('#split-details').innerHTML=item?'<p class="split-label">'+esc(item.label)+'</p>'+item.series.map(x=>splitSeries(x,item.matched)).join(''):
      '<p>No weighted working sets yet. Log a standard set with weight and reps to get started.</p>';
  });
  function draw(){
    $('#split-result').textContent=splitComparison(data);
    update(data.setups);
  }
  position.onchange=()=>{
    data=splitSetups(+position.value);
    draw();
  };
  draw();
}
const reviewWeeks=()=>[4,5,6,7,8].includes(+prefs.reviewSpan)?+prefs.reviewSpan:4;
const reviewStart=(w,span)=>1+Math.floor((w-1)/span)*span;
const blockRange=(start,end)=>'W'+start+(end>start?'–'+end:'');
function reviewBlocks(through=week(),sameLength=false){
  const span=reviewWeeks(),start=reviewStart(through,span),end=start+span-1;
  const previousEnd=sameLength?through-span:start-1;
  const today=dateKey(),groups=new Map(),gyms=new Map();
  const empty=()=>({logs:0,sets:0,volume:0,scored:0,best:null});
  const totals=[empty(),empty()];
  const ranges=[start>1?blockRange(start-span,previousEnd):'',blockRange(start,through)];
  for(const r of state.history){
    if(r.split!==split()||r.week<start-span||r.week>through||!Number.isFinite(new Date(r.time).getTime())||dayOf(r)>today)continue;
    if(r.week<start&&r.week>previousEnd)continue;
    const {key,label}=reviewSetup(r,gyms),j=r.week<start?0:1;
    if(!groups.has(key))groups.set(key,{key,label,parts:[empty(),empty()]});
    const part=groups.get(key).parts[j],total=totals[j],sets=successfulSets(r),volume=tonnage(r);
    for(const item of [part,total]){item.logs++;item.sets+=sets;item.volume+=volume;}
    r.weights.forEach((_,i)=>{
      const score=ordinaryScore(r,i);
      if(!score)return;
      part.scored++;total.scored++;
      if(!part.best||score>part.best.score)part.best={score,r,i};
    });
  }
  const setups=[...groups.values()].map(group=>{
    const [a,b]=group.parts.map(x=>x.best?.score);
    return {...group,change:a&&b?percentChange(a,b):null};
  }).sort((a,b)=>Number(a.change==null)-Number(b.change==null)||a.label.localeCompare(b.label));
  const changes=setups.filter(x=>x.change!=null).map(x=>x.change);
  return {through,end,ranges,totals,setups,changes};
}
function blockTotals(x){
  return x.logs?x.sets+' working set'+(x.sets===1?'':'s')+' · '+displayLoad(x.volume).toLocaleString('en-GB')+' '+unit()+' volume · '+x.scored+' scored':'No saved lifts';
}
function blockSummary({through,end,ranges,totals,changes}){
  const line=j=>'<p><b>'+ranges[j]+'</b> · '+blockTotals(totals[j])+'</p>';
  const result=changes.length?scoreChange(averageOf(changes))+' average change in best score across '+changes.length+' matched setup'+(changes.length===1?'':'s')+'.':
    ranges[0]?'No setup has a scored set in both blocks yet.':'First block · no earlier block to compare.';
  return line(1)+(ranges[0]?line(0):'')+'<p>'+result+' '+(through<end?'Partial block through W'+through+' · ends W'+end+'.':'Saved lifts through W'+through+'.')+'</p>';
}
function blockReview(){
  return blockSummary(reviewBlocks())+btn('compare-blocks','Compare blocks by exercise','secondary wide');
}
function compareBlocks(){
  const span=reviewWeeks(),current=reviewStart(week(),span),starts=new Set([current]),today=dateKey();
  for(const r of state.history)if(r.split===split()&&r.week<=week()&&Number.isFinite(new Date(r.time).getTime())&&dayOf(r)<=today)starts.add(reviewStart(r.week,span));
  const choices=[...starts].sort((a,b)=>b-a).map(s=>{
    const end=Math.min(week(),s+span-1);
    return '<option value="'+end+'">'+blockRange(s,end)+(s===current?' · Current':'')+'</option>';
  }).join('');
  modal('Compare blocks',`<label>${split()}-day · ${span} weeks per block<select id="block-period">${choices}</select></label>
    <div id="block-limit"><label class="checkbox"><input id="block-equal" type="checkbox">Use the same number of weeks from the start of the previous block</label></div>
    <div id="block-summary" role="status"></div>
    ${reviewPicker('block')}
    <details class="checklist"><summary>Which sets count?</summary>
      <p>Choose the current block or an earlier block with saved lifts. Each compares with the immediately preceding block. Totals include saved weeks through the selected week, including retired accessories and previous variations.</p>
      <p>Working sets have reps and exclude skips and drop sets. Volume adds recorded weight × reps, including drops and separate sides. Per-hand loads count once. Assistance adds no volume.</p>
      <p>Only standard sets with weight and reps are scored. Score = weight × (1 + reps ÷ 30), capped at 15 reps. The best score in each block is compared for the same exercise, muscle, recorded gym, machine and load type. Each matched setup counts equally. A partial block has fewer opportunities for a best set.</p>
    </details>${btn('training-review','Training review','secondary wide')}`);
  const period=$('#block-period'),equal=$('#block-equal');
  let data;
  const update=bindReviewPicker('block',x=>x.change==null?'':scoreChange(x.change)+' · ',item=>{
    const section=j=>{
      const x=item.parts[j],best=x.best;
      let detail='';
      if(best){
        const {r,i,score}=best;
        detail='<div class="split-point"><b>'+esc(dayOf(r))+' · W'+r.week+' D'+(r.day+1)+'</b><span>Set '+(i+1)+' · '+esc(loggedSetText(r,i))+'</span><small>Best score '+displayLoad(score)+'</small></div>';
      }else if(x.logs)detail='<p>No standard weighted set with reps.</p>';
      return '<section class="day-metric"><h3>'+data.ranges[j]+'</h3><p>'+blockTotals(x)+'</p>'+detail+'</section>';
    };
    $('#block-details').innerHTML=item?'<p class="split-label">'+esc(item.label)+'</p>'+
      (item.change==null?'':'<b>Best score · '+scoreChange(item.change)+'</b>')+section(1)+(data.ranges[0]?section(0):''):
      '<p>Save a lift to see an exercise breakdown.</p>';
  });
  function draw(){
    const through=+period.value;
    $('#block-limit').hidden=through<=span||through%span===0;
    data=reviewBlocks(through,equal.checked);
    $('#block-summary').innerHTML=blockSummary(data);
    update(data.setups);
  }
  period.onchange=()=>{equal.checked=false;draw();};
  equal.onchange=draw;draw();
}
function trainingReview(){
  const list=rankLifts(),gaps=deficitList(),alert=fatigueSummary(list),w=week()+1;
  const ratios=list.filter(x=>x.latest&&massOn(dayOf(x.latest))).map(x=>({e:x.e,r:round(x.points.at(-1).peak/massOn(dayOf(x.latest))),perHand:x.latest.perHand})).sort((a,b)=>b.r-a.r);
  const pairs=[[0,3],[4,2],[5,6]];
  const scores=muscles.map((_,i)=>averageOf(list.filter(x=>x.e.muscle===i&&x.change!=null).map(x=>x.change)));
  modal('Training review',`<div class="plan-item"><b>${alert||'No repeated decline across multiple lifts'}</b>
    <p>${gaps.length?'Next week below your weekly targets · '+gaps.map(x=>x.n+' −'+(x.goal-x.sets)+' sets').join(' · '):'Set personal weekly targets in the muscle dashboard to check gaps.'}</p>
    ${btn('deload:'+w,'Preview a lighter week','secondary wide')+btn('accessory-lab','Review accessory plan','secondary wide')}</div>
    <h3>Block comparison</h3>${blockReview()}<label>Weeks per review${number('span',reviewWeeks(),4,8)}</label>${submit('Update review interval')}
    <h3 class="spaced">Three vs six days</h3><p>${splitComparison()}</p>${btn('compare-splits','Compare splits by exercise','secondary wide')}
    <h3>Progress by movement</h3><p>Up to 12 standard weighted results for each lift on its current day, gym, machine and load type. Expand a lift to see its sets and exclusions.</p>
    ${list.filter(x=>x.latest||Object.keys(x.excluded).length).map(x=>`<details class="checklist movement-review"><summary>${esc(x.e.name)} · D${+x.e.slot[2]+1} · ${!x.latest?'No match':x.change==null?'First entry':scoreChange(x.change)}${x.falling?' ↓':x.flat?' · flat':''}</summary>
    <p>${esc(liftPlace(x.e))}</p>
    ${x.reason?'<p>Latest reason · '+esc(x.reason)+'. '+missedAdvice(x.reason)+'</p>':x.falling?'<p>Compare missed sets, machine and check-ins.</p>':x.flat?'<p>Review equipment steps or rotate a variation.</p>':''}
    ${x.latest?barSeries(x.points.map(p=>displayLoad(p.score))):''}${trendDetails(x)}
    ${x.latest?'<p>Estimated max if recent pace continued<br>'+trendProjection(x)+'</p>':''}
    ${state.goals?.[x.e.id]?'<p>Goal across all setups · '+esc(goalForecast(x.e.id,state.goals[x.e.id]))+'</p>':''}</details>`).join('')||'<p>Log a weighted exercise to start.</p>'}
    <p class="hint">Projections extend your observed trend. Longer horizons are increasingly uncertain. These are not set prescriptions.</p>
    <h3>Balance · change by group</h3>${pairs.map(([a,b])=>'<p>'+muscles[a]+' '+(scores[a]??'—')+'% / '+muscles[b]+' '+(scores[b]??'—')+'%</p>').join('')}
    <h3>Load relative to body mass</h3>${ratios.map(x=>'<p>'+esc(x.e.name)+' · '+x.r+'×'+(x.perHand?' per hand':'')+'</p>').join('')||'<p>Save a weigh-in and a matching weighted set.</p>'}
    ${btn('scorecard','Monthly scorecard','secondary wide')+btn('sleep-report','Recovery comparisons','secondary wide')}`,f=>{prefs.reviewSpan=+f.get('span');storePrefs();trainingReview();});
}
const suggestions=['Cable fly','Lateral raise','Rope pushdown','Cable row','Hammer curl','Leg extension','Seated leg curl','Standing calf raise','Cable crunch'];
function liftPlace(e,w=week()){
  const d=+e.slot[2],where='Day '+(d+1)+' · '+nameOfDay(d);
  if(!e.from)return where;
  const parent=x=>!x.from&&x.slot===e.slot;
  const active=session(d,w).find(parent);
  const name=active?.name||workout({...state,revisions:[]},d,w).find(parent)?.name;
  return [where,name?name+(active?'':' (paused)'):'',state.links?.[e.id]?'Linked':''].filter(Boolean).join(' · ');
}
function accessoryLab(){
  const list=futureLifts(week()).filter(e=>e.from&&e.until!==e.from+1).map(e=>({
    ...recentComparison(e),place:liftPlace(e),next:followingWeek(e)
  })),gaps=deficitList();
  const upcoming=upcomingAdditions().length;
  const mins=finishTime()?Math.max(0,(finishTime()-Date.now())/60000):prefs.limits[clockId()]||30;
  const spare=minutePlan(mins).left;
  const candidates=muscles.map((name,i)=>{
    const gap=gaps.find(x=>x.i===i),sets=Math.min(3,gap?gap.goal-gap.sets:2);
    return {name,i,sets,gap,cost:Math.ceil(1+sets*1.75)};
  }).filter(x=>session().some(y=>!y.from&&y.muscle===x.i)||x.gap).sort((a,b)=>Number(!!b.gap)-Number(!!a.gap));
  modal('Accessory planner',`<p>${Math.floor(Math.max(0,spare))} min after planned lifts · ${Math.floor(mins)} min budget. Estimates use 45 seconds per set and a minute of rest.</p>
      ${btn('upcoming-accessories','Upcoming accessories'+(upcoming?' · '+upcoming:''),'secondary wide')}
      ${pausedLifts()}
      ${btn('accessory-groups','Reusable accessory groups','secondary wide')}
      ${btn('past-accessories','Bring back a past accessory','secondary wide')}
    <h3 class="spaced">Recurring accessories · Week ${week()}</h3>
    ${list.length>1?'<input id="recurring-filter" type="search" maxlength="80" placeholder="Lift, day or main exercise" aria-label="Filter recurring accessories"><p id="recurring-count" role="status" class="hint"></p>':''}
    <div id="recurring-list">${list.map(({e,place,next,flat,falling,change,reason},j)=>{
      const gap=gaps.find(x=>x.i===e.muscle);
      const advice=next.lift?.id!==e.id?'':falling||flat?'Try '+(accessoryKey(e.name)===accessoryKey(suggestions[e.muscle])?'another '+muscles[e.muscle]+' variation':suggestions[e.muscle]):gap&&change>0&&next.lift.sets<10?'Consider one more set toward your target.':'';
      const history=[change!=null?change+'% score change':'',reason,advice].filter(Boolean).join(' · ');
      return '<div class="plan-item"><small>'+esc(place)+'</small><h3>'+esc(e.name)+'</h3>'+
        '<strong>'+esc(next.text)+'</strong>'+(next.why?'<p>'+esc(next.why)+'</p>':'')+(history?'<p class="hint">'+esc(history)+'</p>':'')+
        trendDetails(list[j])+'<div class="feature-grid">'+btn('cycle:'+j,'Progression & cycle','toolbtn')+btn('sets-plan:'+j,'Review sets or pause','toolbtn')+'</div></div>';
    }).join('')||'<p>No recurring accessories on this week’s schedule.</p>'}</div>
    ${btn('week-preview','Preview next week','secondary wide')}
    <h3 class="spaced">Ideas for ${esc(nameOfDay(day()))}</h3>
    ${candidates.map((x,i)=>'<div class="plan-item"><b>'+suggestions[x.i]+'</b><p>'+x.name+' · '+(x.gap?x.gap.goal-x.gap.sets+' sets below goal':'Optional')+' · '+x.sets+' sets · '+x.cost+' min · '+(x.cost<=spare?'fits today':'plan for later')+'</p>'+btn('suggest:'+i,'Review addition','secondary wide')+'</div>').join('')}
    ${btn('growth','Personal muscle targets','secondary wide')}`);
  const filter=$('#recurring-filter');
  if(filter){
    const cards=[...dialog.querySelectorAll('#recurring-list .plan-item')];
    const labels=list.map(({e,place})=>toolWords(e.name+' '+place).join(' '));
    filter.oninput=()=>{
      const words=toolWords(filter.value);
      let count=0;
      cards.forEach((card,i)=>{
        card.hidden=!words.every(word=>labels[i].includes(word));
        if(!card.hidden)count++;
      });
      $('#recurring-count').textContent=count?count+' of '+list.length+' accessories':'No matches. Try a lift name or day.';
    };
    filter.oninput();
  }
  candidates.forEach((x,i)=>$('[data-action="suggest:'+i+'"]').onclick=()=>{
    const parent=session().find(e=>!e.from&&e.muscle===x.i)||session().find(e=>!e.from);
    accessory(parent,false,null,{name:suggestions[x.i],muscle:x.i,sets:x.sets});
  });
  list.forEach(({e},i)=>{
    $('[data-action="cycle:'+i+'"]').onclick=()=>progressionPanel(e);
    $('[data-action="sets-plan:'+i+'"]').onclick=()=>reviseLift(e);
  });
}
// Use recorded setups and local training dates, independent of today's gym.
// Retain set positions so that a skip or drop never shifts the next comparison.
function recoveryRows(end=dateKey()){
  const setups=new Map(),dates=new Map();
  for(const r of state.history){
    if(r.split!==split()||r.week>week()||r.loadMode||!Number.isFinite(new Date(r.time).getTime()))continue;
    const d=dayOf(r);
    if(d>end)continue;
    const sets=new Map();
    r.weights.forEach((kg,i)=>{
      if(kg>0&&r.reps[i]>0&&!r.methods?.[i])sets.set(i,workingScore(kg,r.reps[i]));
    });
    if(!sets.size)continue;
    const link=state.links?.[r.id];
    const key=JSON.stringify([link?'group':'lift',link||r.id,r.name,r.gymId||'',recordedMachine(r),!!r.perHand]);
    if(!setups.has(key))setups.set(key,new Map());
    const logs=setups.get(key),old=logs.get(d)?.r;
    if(!old||r.time>old.time||r.time===old.time&&(r.week>old.week||r.week===old.week&&r.day>old.day))
      logs.set(d,{d,r,sets});
  }
  for(const logs of setups.values()){
    const last=new Map();
    for(const now of [...logs.values()].sort((a,b)=>a.d.localeCompare(b.d))){
      let prior;
      for(const i of now.sets.keys()){
        const match=last.get(i);
        if(match&&(!prior||match.d>prior.d))prior=match;
        last.set(i,now);
      }
      if(!prior)continue;
      const sets=[];
      for(const [i,score] of now.sets)if(prior.sets.has(i))sets.push({i,change:percentChange(prior.sets.get(i),score)});
      const d=now.d;
      if(!dates.has(d)){
        const sleep=foodDay(d).sleep;
        dates.set(d,{d,sleep:Number.isFinite(sleep)&&sleep>=0&&sleep<=24?Math.round(sleep*60):null,lifts:[]});
      }
      dates.get(d).lifts.push({r:now.r,previous:prior.r,sets,change:averageOf(sets.map(x=>x.change))});
    }
  }
  return [...dates.values()].map(x=>({...x,change:averageOf(x.lifts.map(a=>a.change))})).sort((a,b)=>b.d.localeCompare(a.d));
}
const scoreChange=n=>(n>0?'+':'')+n+'%';
function sleepComparison(days=recoveryRows(),period=''){
  const recorded=days.filter(x=>x.sleep!=null);
  const summary=['Under 6 h','6 to under 8 h','8 h or more'].map((label,i)=>{
    const nights=recorded.filter(x=>(x.sleep<360?0:x.sleep<480?1:2)===i);
    const count=nights.reduce((n,x)=>n+x.lifts.length,0);
    const mean=nights.length?scoreChange(averageOf(nights.map(x=>x.change))):'—';
    return '<div class="plan-item"><div class="line"><b>'+label+'</b><b>'+mean+'</b></div><p>'+
      (count?nights.length+' night'+(nights.length===1?'':'s')+' · '+count+' lift comparison'+(count===1?'':'s')+(nights.length<3?' · limited data':''):'No matched logs')+'</p></div>';
  }).join('');
  return '<p>'+split()+'-day plan through week '+week()+esc(period)+'<br>Average change in working set scores by sleep the night before training.</p>'+
    summary+'<p class="hint">Each training date counts once. Dates without sleep are left out of these groups. These patterns cannot show what caused a change.</p>';
}
function sleepMatches(days){
  if(!days.length)return '<p class="hint">Log the same weighted lift on two dates with a completed standard set in the same position to see a comparison.</p>';
  return `<details class="checklist" id="sleep-matches"><summary>Review matched sets · ${days.length} training date${days.length===1?'':'s'}</summary>
    <label>Training date and prior sleep<select id="sleep-match-date">${days.map(x=>'<option value="'+esc(x.d)+'">'+esc(x.d)+' · '+(x.sleep==null?'No sleep entry':dayMetricText('sleep',x.sleep))+'</option>').join('')}</select></label>
    <div id="sleep-match-log" aria-live="polite"></div>
    <p class="hint">Scores use weight × (1 + reps ÷ 30), with reps capped at 15. Changes are averaged across matched sets, then lifts, then dates. The four weekly averages include dates without sleep entries.</p>
    <p class="hint">Each lift uses its last eligible log that day and the latest earlier date with a shared set number, even before the selected period. Gym, machine and per-hand labels must match. Linked days share a history. Only completed standard sets with positive weight count.</p></details>`;
}
function sleepMatchLog(x){
  const lines=x.lifts.map(({r,previous,sets,change})=>{
    const gym=r.gymId?prefs.profiles.find(g=>g.key===r.gymId)?.name||'Saved gym':'No gym label';
    const setup=gym+' · '+(recordedMachine(r)||'No machine label');
    const attempts=sets.map(({i,change})=>'<p>Set '+(i+1)+' · '+esc(loggedSetText(previous,i))+' → '+esc(loggedSetText(r,i))+' · '+scoreChange(change)+'</p>').join('');
    return '<div class="plan-item"><b>'+esc(r.name)+' · '+scoreChange(change)+'</b><p class="hint">'+esc(setup)+'<br>'+esc(dayOf(previous))+' → '+esc(x.d)+'</p>'+attempts+'</div>';
  }).join('');
  return '<h3>Day average · '+scoreChange(x.change)+'</h3>'+lines;
}
function readingDates(today){
  const readings=[
    ['Sleep',food.days,x=>x?.sleep],
    ['Steps',prefs.walkSteps,x=>x],
    ['Resting heart rate',prefs.healthDays,x=>x?.resting]
  ];
  return readings.map(([label,data,read])=>{
    const d=Object.keys(data||{}).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&d<=today&&Number.isFinite(read(data[d]))).sort().at(-1);
    const age=d?msDays(d,today):null;
    return '<span>'+label+'</span><b>'+(age===null?'No entry':age===0?'Today':age===1?'Yesterday':age+' days ago')+'</b>';
  }).join('');
}
function recoveryCalendar(selected=dateKey()){
  const today=dateKey(),month=selected.slice(0,7),start=month+'-01';
  const end=new Date(localDay(start));end.setMonth(end.getMonth()+1,0);
  const last=dateKey(end),title=end.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
  const rows=new Map();
  const days=Array.from({length:end.getDate()},(_,i)=>{
    const d=shiftDate(start,i),diary=foodDay(d);
    const day={d,sleep:diary.sleep,steps:prefs.walkSteps?.[d],sets:0,lifts:[],timed:[]};
    rows.set(d,day);
    return day;
  });
  for(const r of allTraining()){
    const day=rows.get(dayOf(r));
    if(day){
      day.lifts.push(r);
      day.sets+=successfulSets(r);
    }
  }
  for(const x of state.timedExercises||[])for(const r of x.log){
    rows.get(dayOf(r))?.timed.push({name:x.name,seconds:r.seconds,kg:r.kg});
  }
  const recorded=days.filter(x=>x.d<=today);
  const mean=k=>averageOf(recorded.map(x=>x[k]).filter(Number.isFinite));
  const cells=days.map(({d,sleep,steps,sets,timed},i)=>{
    const future=d>today;
    const blank=future||!Number.isFinite(sleep)&&!Number.isFinite(steps);
    const hours=blank?'':Number.isFinite(sleep)?Math.round(sleep*10)/10+'h':'—';
    const walk=blank?'':Number.isFinite(steps)?(steps<1000?steps:steps>=100000?Math.round(steps/1000)+'k':Math.round(steps/100)/10+'k'):'—';
    const label=future?d:[d,Number.isFinite(sleep)?sleep+' hours sleep':'No sleep entry',Number.isFinite(steps)?steps+' steps':'No steps entry',sets+' sets',timed.length+' timed'].join(' · ');
    return btn('read-day:'+d,'<b>'+ (i+1)+'</b><span>'+hours+'</span><small>'+walk+'</small>',
      'recovery-cell'+((sets||timed.length)&&!future?' lifted':''),label,future);
  });
  modal('Recovery calendar',`
    <div class="row recovery-nav">${btn('recovery-prev',icon('chevron-left',18),'toolbtn','Previous month')}
      <b>${esc(title)}</b>${btn('recovery-next',icon('chevron-right',18),'toolbtn','Next month',month===today.slice(0,7))}</div>
    <div class="row recovery-key"><span>Sleep (h) · steps (k = 1,000)<br>● Lift or timed set · — missing</span>${btn('recovery-today','Today','toolbtn')}</div>
    <div class="recovery-grid">${['Mo','Tu','We','Th','Fr','Sa','Su'].map(x=>'<span>'+x+'</span>').join('')}
      ${'<i></i>'.repeat(msDays(monday(start),start))}${cells.join('')}</div>
    <section id="recovery-info" aria-live="polite"></section>
    <div class="plan-item"><h3>${month===today.slice(0,7)?'Month so far':'Month summary'}</h3>
      <p>${recorded.filter(x=>x.sets>0).length} lifting days · ${recorded.reduce((s,x)=>s+x.sets,0)} sets${recorded.some(x=>x.timed.length)?' · '+recorded.reduce((n,x)=>n+x.timed.length,0)+' timed sets':''}</p>
      <p>${mean('sleep')??'—'} h average across ${recorded.filter(x=>Number.isFinite(x.sleep)).length} nights<br>
      ${mean('steps')==null?'—':Math.round(mean('steps')).toLocaleString('en-GB')} steps per recorded day · ${recorded.filter(x=>Number.isFinite(x.steps)).length} days</p>
      <p class="hint">Includes saved lifts from all plans. Skipped, failed and drop sets don’t count. Today’s readings may be partial.</p></div>
    ${btn('compare-days','Compare training days','secondary wide')}
    ${btn('sleep-report','Weekly recovery','secondary wide')}${btn('health-import','Update Samsung readings','secondary wide')}`);
  const controls=[...dialog.querySelectorAll('.recovery-cell')];
  function pick(d,scroll){
    const {sleep,steps,sets,lifts}=rows.get(d),readings=prefs.healthDays?.[d]||{};
    const energy=foodDay(d).energy,rest=readings.resting;
    const prior=Array.from({length:28},(_,i)=>prefs.healthDays?.[shiftDate(d,-i-1)]?.resting).filter(Number.isFinite);
    const avg=averageOf(prior),diff=Number.isFinite(rest)&&prior.length>=7?round(rest-avg):null;
    const activities=(prefs.activities||[]).filter(x=>x.date===d&&!x.planned);
    const timed=rows.get(d).timed.map(r=>'<p>'+esc(r.name)+' · '+r.seconds+'s · '+weightText(r.kg)+'</p>');
    const more=Object.keys(healthMetrics).filter(k=>k!=='resting'&&Number.isFinite(readings[k]));
    const sleepText=Number.isFinite(sleep)?Math.floor(Math.round(sleep*60)/60)+'h '+Math.round(sleep*60)%60+'m':'—';
    const heart=Number.isFinite(rest)?rest+' bpm':'—';
    controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(days[i].d===d)));
    const panel=$('#recovery-info');
    panel.innerHTML=`<div class="row"><h3>${esc(dayLabel(d))}</h3><b>${sets} sets${timed.length?' · '+timed.length+' timed':''}</b></div>
      <div class="reading-list"><span>Sleep</span><b>${sleepText}</b><span>Steps</span><b>${Number.isFinite(steps)?steps.toLocaleString('en-GB'):'—'}</b>
      <span>Resting heart rate</span><b>${heart}</b>${Number.isFinite(energy)?'<span>Energy</span><b>'+energy+'/4</b>':''}</div>
      <div class="feature-grid">${btn('day-sleep',Number.isFinite(sleep)?'Edit sleep':'Add sleep','secondary')}${btn('day-steps',Number.isFinite(steps)?'Edit steps':'Add steps','secondary')}</div>
      ${diff!=null?'<p>Resting rate · '+(diff>0?'+':'')+diff+' bpm vs '+avg+' bpm average from '+prior.length+' of the previous 28 days.</p>':Number.isFinite(rest)?'<p>Log 7 readings in the previous 28 days to compare resting rates.</p>':''}
      ${more.length?'<details class="checklist"><summary>More health readings</summary><p>'+more.map(k=>metricLabel(k,readings[k])).join(' · ')+'</p><p>Sleep stages and workout pulse are for the longest recorded sessions.</p></details>':''}
      ${lifts.map(r=>'<p><b>'+esc(r.name)+'</b><br>'+esc(summary(r))+'</p>').join('')}
      ${activities.map(x=>'<p>'+esc(x.type)+' · '+Number(x.minutes)+' min</p>').join('')}
      ${timed.join('')}
      ${!lifts.length&&!activities.length&&!timed.length?'<p>No training logged.</p>':''}`;
    panel.querySelector('[data-action=day-steps]').onclick=()=>editSteps(d,true);
    panel.querySelector('[data-action=day-sleep]').onclick=()=>editSleep(d);
    if(scroll)panel.querySelector('.reading-list').scrollIntoView({block:'nearest'});
  }
  controls.forEach((b,i)=>b.onclick=()=>pick(days[i].d,true));
  $('[data-action=recovery-prev]').onclick=()=>recoveryCalendar(shiftDate(start,-1));
  $('[data-action=recovery-next]').onclick=()=>recoveryCalendar(shiftDate(last,1));
  $('[data-action=recovery-today]').onclick=()=>recoveryCalendar(today);
  pick(selected,false);
}
// Check-in sleep is filed by wake date. Use calendar days, including across
// clock changes, and leave today's unfinished workout and steps out.
function recoveryDayPairs(count,end=dateKey()){
  const rows=new Map();
  for(let offset=1;offset<=count;offset++){
    const date=shiftDate(end,-offset),next=shiftDate(date,1),diary=foodDay(next);
    rows.set(date,{date,next,sets:0,timed:0,steps:prefs.walkSteps?.[date],
      sleep:Number.isFinite(diary.sleep)?Math.round(diary.sleep*60):null,energy:diary.energy,sore:diary.sore});
  }
  for(const r of allTraining()){
    const row=rows.get(dayOf(r));
    if(row)row.sets+=successfulSets(r);
  }
  for(const e of state.timedExercises||[])for(const r of e.log){
    const row=rows.get(dayOf(r));
    if(row&&r.seconds>0)row.timed++;
  }
  return [...rows.values()];
}
function dayMetricText(key,n){
  if(!Number.isFinite(n))return '—';
  if(key==='sleep')return Math.floor(n/60)+'h '+n%60+'m';
  if(key==='steps')return n.toLocaleString('en-GB');
  return n+'/4';
}
function dayComparisonCard(key,title,groups){
  const stats=groups.map(days=>{
    const values=days.map(x=>x[key]).filter(Number.isFinite);
    const mean=values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
    const value=mean==null?null:['steps','sleep'].includes(key)?Math.round(mean):round(mean);
    return {count:values.length,total:days.length,value};
  });
  const max=Math.max(1,...stats.map(x=>x.value||0));
  const lines=stats.map(({count,total,value},j)=>`<div class="day-mean">
    <span>${j?'No sets logged':'Sets logged'}</span><b>${dayMetricText(key,value)}</b>
    <progress class="${count?'':'no-reading'}" aria-hidden="true" max="${max}" value="${value??0}"></progress><small>${total?count+' of '+total+' days':'No days'}</small>
  </div>`).join('');
  let change='';
  if(stats.every(s=>s.count>=3)){
    const diff=round(stats[0].value-stats[1].value);
    const amount=Math.abs(diff).toLocaleString('en-GB');
    const plural=Math.abs(diff)===1?'':'s';
    if(!diff)change='Same average in both groups';
    else if(key==='steps')change=amount+(diff>0?' more':' fewer')+' step'+plural+' on days with sets';
    else if(key==='sleep')change=amount+' min '+(diff>0?'more':'less')+' sleep after days with sets';
    else change=amount+' point'+plural+(diff>0?' higher':' lower')+' after days with sets';
  }
  return '<section class="day-metric" data-metric="'+key+'"><h3>'+title+'</h3>'+lines+
    (change?'<p>'+change+'</p>':'')+'</section>';
}
function compareTrainingDays(){
  modal('Compare training days',`
    <div class="compare-span" role="group" aria-label="Days before today">
      ${[14,28,56,90].map(n=>btn('compare-span:'+n,n+'d','toolbtn',n+' days')).join('')}
    </div>
    <p id="day-range" aria-live="polite"></p>
    <label class="checkbox"><input id="count-timed" type="checkbox" checked>Count timed exercises as sets</label>
    <p class="hint">Daily averages across all plans through yesterday. Days without logged sets may include other activity or unlogged training.</p>
    <div id="day-averages"></div>
    <p class="hint">Each average uses recorded days only. Differences appear with at least three readings per group. These patterns cannot tell you what caused a change.</p>
    <details class="checklist" id="day-records"><summary>Review daily entries</summary>
      <label>Training date<select id="review-date"></select></label>
      <div id="day-reading" aria-live="polite"></div>
    </details>
    <p class="hint">One completed strength set counts, including accessories. Skips, misses and drop sets are excluded. Sleep and check-in scores use the following date.</p>
    ${btn('sleep-report','Weekly recovery','secondary wide')+btn('readiness','Daily check-in','secondary wide')+btn('health-import','Samsung Health','secondary wide')}`);
  const timed=$('#count-timed'),date=$('#review-date'),buttons=[...dialog.querySelectorAll('.compare-span button')];
  const rows=recoveryDayPairs(90);
  let span=28;
  const hasSets=x=>x.sets>0||(timed.checked&&x.timed>0);
  date.onchange=()=>{
    const x=rows[date.selectedIndex];
    $('#day-reading').innerHTML=`<h3>${esc(dayLabel(x.date))}</h3>
      <p>${x.sets} strength sets · ${x.timed} timed · ${dayMetricText('steps',x.steps)} steps</p>
      <h3>${esc(dayLabel(x.next))}</h3><p>Sleep ${dayMetricText('sleep',x.sleep)}<br>Energy ${dayMetricText('energy',x.energy)} · Soreness ${dayMetricText('sore',x.sore)}</p>
      ${btn('view-paired-day','Open training date in calendar','secondary wide')}`;
    $('#day-reading button').onclick=()=>recoveryCalendar(x.date);
  };
  function refresh(){
    const days=rows.slice(0,span),groups=[days.filter(hasSets),days.filter(x=>!hasSets(x))];
    for(const b of buttons)b.setAttribute('aria-pressed',String(+b.dataset.action.split(':')[1]===span));
    $('#day-range').textContent=days.at(-1).date+' – '+days[0].date+' · '+groups[0].length+' of '+span+' days with sets';
    const metrics=[['steps','Steps that day'],['sleep','Sleep that night'],['energy','Next-day energy'],['sore','Next-day soreness']];
    $('#day-averages').innerHTML=metrics.map(([key,title])=>days.some(x=>Number.isFinite(x[key]))?dayComparisonCard(key,title,groups):'').join('')||
      '<p class="tip">No readings in this period. Try a longer range, record a daily check-in or import steps and sleep.</p>';
    const selected=date.value;
    date.innerHTML=days.map(x=>'<option value="'+x.date+'" '+(selected===x.date?'selected':'')+'>'+esc(dayLabel(x.date))+' · '+(hasSets(x)?'Sets logged':'No sets logged')+'</option>').join('');
    date.onchange();
  }
  for(const b of buttons)b.onclick=()=>{span=+b.dataset.action.split(':')[1];refresh();};
  timed.onchange=refresh;
  refresh();
}
function sleepReport(){
  const end=dateKey(),aim=+prefs.sleepAim||8,rows=recoveryRows(end),mode=foodDay(end).mode||food.mode;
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
    <p>Today · ${Number.isFinite(prefs.walkSteps?.[end])?prefs.walkSteps[end]+(goal?' / '+Number(goal):'')+' steps':'No step count recorded'}</p>
    ${btn('recovery-calendar','Recovery calendar','primary wide')}
    ${btn('compare-days','Compare training days','secondary wide')}
    <h3 class="spaced">Latest entries</h3><div class="reading-list">${readingDates(end)}</div>
    <p class="hint">Dates include manual entries. ${prefs.healthImported?'Last health import · '+esc(prefs.healthImported)+'. ':''}Samsung readings refresh when you import them.</p>
    ${btn('readiness','Morning check-in','secondary wide')+btn('health-import','Update Samsung readings','secondary wide')}</div>
    <h3>Resting heart rate · 28 days</h3>${barSeries(series.map(x=>x.rest))}<p>Last 7 days · ${avg(recent,'rest')} bpm · previous 7 · ${avg(series.slice(14,21),'rest')} bpm</p>
    <h3>Four weeks of recovery and lifting</h3>
    ${[0,7,14,21].map(i=>{
      const span=series.slice(i,i+7),matches=rows.filter(x=>x.d>=span[0].d&&x.d<=span[6].d);
      return '<div class="plan-item"><b>'+span[0].d+'</b><p>Sleep '+avg(span,'sleep')+' h · energy '+avg(span,'energy')+'/4 · steps '+avg(span,'steps')+' · lifting '+(matches.length?scoreChange(avg(matches,'change'))+' across '+matches.length+' day'+(matches.length===1?'':'s'):'—')+'</p></div>';
    }).join('')}
    <h3>Sleep and performance</h3>
    <div id="sleep-span" class="compare-span" role="group" aria-label="Training dates through today">
      ${[7,28,90,0].map(n=>btn('sleep-span:'+n,n?n+'d':'All','toolbtn',n?'Last '+n+' days':'All dates')).join('')}
    </div>
    <div id="sleep-summary"></div>
    <label>Nightly target in hours${number('aim',aim,1,24,.25)}</label>
    ${['Bulking','Maintenance','Cutting'].map(k=>'<label>'+k+' steps · 0 disables'+number(k,+prefs.stepGoal?.[k]||0,0,200000)+'</label>').join('')}${submit('Save personal targets')}`,f=>{
      prefs.sleepAim=+f.get('aim');prefs.stepGoal=Object.fromEntries(['Bulking','Maintenance','Cutting'].map(k=>[k,+f.get(k)]));storePrefs();sleepReport();
  });
  const buttons=[...dialog.querySelectorAll('#sleep-span button')];
  function showPeriod(span){
    const from=span?shiftDate(end,1-span):'';
    const days=rows.filter(x=>x.d>=from);
    const open=$('#sleep-matches')?.open,priorDate=$('#sleep-match-date')?.value;
    for(const button of buttons)button.setAttribute('aria-pressed',+button.dataset.action.split(':')[1]===span);
    $('#sleep-summary').innerHTML=sleepComparison(days,span?' · '+from+' – '+end:'')+sleepMatches(days);
    const picker=$('#sleep-match-date');
    if(!picker)return;
    $('#sleep-matches').open=!!open;
    picker.selectedIndex=Math.max(0,days.findIndex(x=>x.d===priorDate));
    picker.onchange=()=>$('#sleep-match-log').innerHTML=sleepMatchLog(days[picker.selectedIndex]);
    picker.onchange();
  }
  for(const button of buttons)button.onclick=()=>showPeriod(+button.dataset.action.split(':')[1]);
  showPeriod(0);
}
