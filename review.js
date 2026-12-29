'use strict';

function recentLoads(id,before=Infinity) {
  return state.history.filter(r=>r.id===id&&r.week<before).sort((a,b)=>a.week-b.week).map(workingResult).filter(Boolean);
}
function attempts(e,before) {
  const list=recentLoads(e.id,before).filter(r=>sameMachine(e,r)&&!r.loadMode),steps=[];
  for(let i=1;i<list.length;i++){
    const now=list[i],prev=list[i-1],gain=round(Math.min(...now.weights)-Math.min(...prev.weights));
    if(gain>0&&gain<=50)steps.push({gain,hit:Math.min(...now.reps)>=e.low&&now.rating!=='Failed'});
  }
  return steps.slice(-15);
}
function learnedStep(e,w){
  if(!prefs.learned&&!prefs.learnLift?.[e.id])return null;
  const list=attempts(e,w);
  const wins=[...new Set(list.map(x=>x.gain))].map(gain=>{
    const similar=list.filter(x=>x.gain===gain),hits=similar.filter(x=>x.hit).length;
    return {gain,hits,rate:hits/similar.length};
  }).filter(x=>x.hits>=2&&x.rate>=.7).sort((a,b)=>b.rate-a.rate||b.hits-a.hits||a.gain-b.gain);
  return wins[0]?.gain;
}
// Compare complete sets in their original positions. This is descriptive
// only and does not feed into progression or the learned weight increment.
function targetHistory(e,t,w,current=null){
  if(!t||t.manual)return null;
  let count=e.sets;
  while(count&&current?.methods?.[count-1]?.kind==='extra')count--;
  const active=prefs.liveAdjust&&draftSets(state,e,w).length&&prefs.strongSets?.[detailId(e,w)];
  const parts=Array.from({length:count},(_,j)=>active?.[j]||(t.parts?t.parts[j]:t));
  if(!count||parts.some(p=>!p||p.manual))return null;
  const step=gearFor(e)?.step||e.step,gym=gymProfile()?.key||'',machine=prefs.fine?.[e.id]?.setup||'';
  const assisted=!!t.assisted,perHand=!assisted&&[1,2].includes(prefs.pairEntry?.[e.id]);
  const similar=(a,b)=>a===b||a>0&&b>0&&Math.abs(a-b)<=step+1e-7;
  const rows=[],excluded={},d=Number(e.id.split('-')[1]);
  function mismatch(r){
    if(r.name!==e.name)return 'Exercise name';
    if((r.gymId||'')!==gym||recordedMachine(r)!==machine)return 'Gym or machine';
    if(!!r.loadMode!==assisted||!!r.perHand!==perHand)return 'Assistance or per-hand setting';
    if(r.weights.length<count||r.weights.some((_,j)=>j>=count&&r.methods?.[j]?.kind!=='extra'))return 'Set count';
    for(const [j,p] of parts.entries()){
      const m=r.methods?.[j];
      if(p.side){
        if(m?.kind!=='sides')return 'Set type';
        if(!similar(m.left,p.side.left)||!similar(m.right,p.side.right))return 'Weight';
      }else{
        if(!comparableAttempt(r,j))return 'Set type';
        if(!similar(r.weights[j],p.kg))return 'Weight';
      }
    }
    return '';
  }
  for(const r of comparisonRows(e)){
    if(r.split!==split()||r.week>w||r.week===w&&r.day>=d)continue;
    const reason=mismatch(r);
    if(reason){excluded[reason]=(excluded[reason]||0)+1;continue;}
    const misses=[];
    parts.forEach((p,j)=>{
      const m=r.methods?.[j];
      if(p.side?m.lr<p.side.lr||m.rr<p.side.rr:m?.kind==='fail'||r.reps[j]<p.reps)misses.push(j+1);
    });
    rows.push({r,misses});
    if(rows.length===10)break;
  }
  const hits=rows.filter(x=>!x.misses.length).length,n=rows.length;
  const label=n<3?n+' comparable workout'+(n===1?'':'s')+' · need 3 for a rate':
    'Similar workouts · '+hits+'/'+n+' met all rep targets ('+Math.round(hits*100/n)+'%)';
  return {rows,excluded,hits,label,step,parts,assisted,perHand};
}
function odds(e,t,w){
  return targetHistory(e,t,w)?.label||'';
}
function showTargetHistory(i){
  const e=session()[i];if(!e)return;
  const {previous,current}=records(state,e.id,week());
  const stats=targetHistory(e,targetFor(e,previous),week(),current);
  if(!stats)return;
  const {rows,excluded,label,step,parts,assisted,perHand}=stats;
  const basis={loadMode:assisted?'assisted':'',perHand};
  const goals=parts.map(p=>p.side?methodLabel(p.side):loggedLoad(basis,p.kg)+' × '+p.reps);
  const plan=goals.length>1&&new Set(goals).size===1?goals.length+' sets of '+goals[0]:goals.join(' · ');
  const omitted=Object.entries(excluded).map(([reason,n])=>'<li>'+reason+' · '+n+'</li>').join('');
  const matches=rows.map(({r,misses})=>{
    const result=misses.length?'Short on set'+(misses.length===1?' ':'s ')+misses.join(', '):'Met all reps';
    const sets=summary({...r,weights:r.weights.slice(0,parts.length),reps:r.reps.slice(0,parts.length),methods:r.methods?.slice(0,parts.length)});
    return '<li><b>W'+r.week+' D'+(r.day+1)+' · '+result+'</b><small>'+dayOf(r)+'</small><div>'+esc(sets)+'</div></li>';
  }).join('');
  modal('Rep target history','<h3>'+esc(e.name)+'</h3><p>'+esc(label)+'</p>'+
    '<div class="tip"><b>Current target</b><br>'+esc(plan)+'</div>'+
    '<p>Up to 10 recent workouts on the same setup, with each set within '+esc(weightText(step))+' of its target weight.</p>'+
    (matches?'<ol class="rep-matches">'+matches+'</ol>':'')+
    '<details class="checklist match-rules"'+(matches?'':' open')+'><summary>How workouts are matched</summary>'+
    '<p>Checks earlier workouts and linked days for the same gym, machine and load type. Each set must meet the current rep goal in order, including both sides when tracked. Zero load matches only zero.</p>'+
    '<p>Failed sets count as misses. Skips, drop sets and AMRAP are excluded. Extra sets at the end are ignored.</p>'+
    (omitted?'<b>Excluded workouts</b><p>First difference found for each workout checked.</p><ul>'+omitted+'</ul>':'')+'</details>'+
    btn('close','Back to workout','secondary wide'));
}
function applyCoaching(t,e,r,w,kg){
  const rule=prefs.rules?.[detailId(e,w)];
  if(!rule||!kg)return;
  if(rule==='hold')Object.assign(t,{kg:Math.min(kg,t.kg),reps:Math.max(e.low,Math.min(e.high,...r.reps)),why:'Review • repeat load'});
  if(rule==='light'){
    const reduced=round(Math.floor((kg*.9+.00001)/e.step)*e.step);
    if(!reduced||!t.kg){t.manual=true;t.why='Deload • choose lighter equipment';return;}
    Object.assign(t,{kg:Math.min(t.kg,reduced),reps:e.low,why:'Deload • lighter working week'});
  }
}
function reportSuggestions(w,report) {
  const options=[];
  for(let d=0;d<split();d++)for(const e of session(d,w+1)) {
    const {previous:r,current}=records(state,e.id,w+1);
    if(!r||r.week!==w||current||draftSets(state,e,w+1).length)continue;
    const t=targetFor(e,r,w+1);
    if(!t)continue;
    const trend=liftMilestones(state.history,e.id,w);
    const difficult=r.rating==='Difficult'||r.rating==='Failed'||r.rir===0;
    const change=report.down.includes(e.name)?'light':difficult?'hold':trend.plateau?'rest':'default';
    const label={light:'Lighter week · reduce working load',hold:'Repeat load or keep an existing reduction',rest:'Add rest · '+Math.min(180,restSeconds(e)+30)+' seconds',default:'Keep program progression'}[change];
    options.push({e,d,t,change,label});
  }
  return options;
}
function correlations() {
  const points=[];
  for(const r of state.history.filter(x=>x.split===split()&&x.reps.some(Boolean))){
    const prev=records(state,r.id,r.week).previous;if(!prev||!estimate(prev)||!estimate(r))continue;
    const day=dayOf(r),data=foodDay(day),items=data.items;
    points.push({day,gain:estimate(r)/estimate(prev)-1,sleep:data.sleep,
      protein:items.length?items.reduce((s,x)=>s+x.protein*x.qty,0):null,
      kcal:items.length?items.reduce((s,x)=>s+x.kcal*x.qty,0):null});
  }
  return [['sleep','Sleep','h'],['protein','Protein','g'],['kcal','Energy','kcal']].map(([key,title,unit])=>{
    const dates=new Map();
    for(const p of points.filter(x=>x[key]!=null)){
      if(!dates.has(p.day))dates.set(p.day,{value:p[key],changes:[]});
      dates.get(p.day).changes.push(p.gain);
    }
    const rows=[...dates.values()].sort((a,b)=>a.value-b.value);
    if(rows.length<6)return '<p>'+title+' · '+rows.length+'/6 comparable training days</p>';
    const median=rows[Math.floor(rows.length/2)].value;
    const group=high=>rows.filter(x=>(x.value>=median)===high);
    if(Math.min(group(true).length,group(false).length)<2)return '<p>'+title+' · more variation needed.</p>';
    const result=a=>percent(a.reduce((s,x)=>s+x.changes.reduce((s,n)=>s+n,0)/x.changes.length,0)/a.length)+' ('+a.length+' days)';
    return '<p><b>'+title+' · '+round(median)+' '+unit+'</b><br>At or above · '+result(group(true))+'<br>Below · '+result(group(false))+'</p>';
  }).join('');
}
function weeklyReview(w=latestWeek()||week()){
  const report=weeklyData(w),options=reportSuggestions(w,report),start=monday(dateKey());
  const dates=Array.from({length:7},(_,i)=>foodDay(shiftDate(start,i)));
  const sleeps=dates.map(x=>x.sleep).filter(x=>x!=null),nutrition=dates.filter(x=>x.items.length&&food.targets[x.mode||food.mode]?.protein);
  const hits=nutrition.filter(x=>x.items.reduce((n,item)=>n+item.qty*item.protein,0)>=food.targets[x.mode||food.mode].protein).length;
  modal('Weekly coaching review',`<h3>Training week ${w} · ${split()}-day plan</h3>
    <div class="metrics">${[[report.done+'/'+split(),'Sessions'],[report.strength,'Est. strength'],[report.prs,'Records'],[fmtKg(report.total),'Total volume']].map(([v,k])=>'<div><strong>'+v+'</strong>'+k+'</div>').join('')}</div>
    <h3>This calendar week · ${dayLabel(start)} onwards</h3>
    <p>Sleep · ${sleeps.length?round(sleeps.reduce((a,b)=>a+b,0)/sleeps.length)+' h across '+sleeps.length+' nights':'No entries'}<br>
    Protein target · ${nutrition.length?hits+'/'+nutrition.length+' logged days':'No comparable days'}</p>
    <p>${report.progressing} lifts improved. ${report.down.length?'Review declining results on '+esc(report.down.join(', '))+'.':'No repeated declines found.'} ${report.flat.length?'Plateau · '+esc(report.flat.join(', ')):''}</p>
    <details><summary>Recovery patterns · all logged days</summary>${correlations()}<p class="hint">Average change in matched lift estimates grouped by your median. Associations can reflect exercise selection or incomplete food logs. They do not show cause.</p></details>
    <h3 class="spaced">Week ${w+1} suggestions</h3>
    <p class="hint">Only unstarted exercises can change. Rest changes apply for this workout week. Program targets update automatically.</p>
    ${options.map(({e,t,change,label,d},j)=>`<div class="plan-item"><b>${esc(e.name)} · D${d+1}</b><p>Current plan · ${t.manual?'Check load':targetText(e,t)}</p>
    ${change==='default'?'<p>'+label+'</p>':`<label class="checkbox"><input type="checkbox" name="pick" value="${j}">${label}</label>`}
    <p class="hint">${odds(e,t,w+1)}</p></div>`).join('')||'<p>Log a working lift to preview your next week.</p>'}
    ${options.some(o=>o.change!=='default')?submit('Apply selected')+btn('apply-all','Apply all suggestions','secondary wide'):''}
    ${btn('deload:'+(w+1),'Plan a full deload week','secondary wide')}`,data=>apply(data.getAll('pick').map(Number)));
  function apply(indices){
    if(!indices.length)return $('#error').textContent='Select at least one suggestion.';
    for(const index of indices){
      const {e,change}=options[index],k=detailId(e,w+1);
      if(change==='rest')(prefs.weekRest??={})[k]=Math.min(180,restSeconds(e)+30);
      else if(change!=='default')(prefs.rules??={})[k]=change;
    }
    if(storePrefs()){dialog.close();render();toast('Week '+(w+1)+' suggestions saved');}
  }
  if($('[data-action="apply-all"]'))$('[data-action="apply-all"]').onclick=()=>apply(options.map((_,i)=>i));
}
function deload(w) {
  const list=plans[split()].flatMap((_,d)=>session(d,w)).filter(e=>!records(state,e.id,w).current&&!draftSets(state,e,w).length);
  modal('Lighter training week',`<h3>Week ${w} · ${split()}-day program</h3><p>Reduce previous working loads by about 10% and use the low end of the rep range. Equipment rounding may lower them further. Review each weight before lifting. No load is assigned without previous results.</p>
    ${list.map(e=>`<label class="checkbox"><input type="checkbox" name="lift" value="${e.id}" checked>${esc(e.name)} · Day ${+e.id[2]+1} · ${previewLight(e,w)}</label>`).join('')||'<p>No unstarted lifts in this week.</p>'}
    ${list.length?submit('Apply lighter loads'):''}
    ${btn('clear-rules','Clear this week’s coaching overrides','secondary wide')}`,data=>{
      for(const id of data.getAll('lift'))(prefs.rules??={})[id+'@'+w]='light';
      storePrefs();dialog.close();render();toast('Deload set for week '+w);
    });
  $('[data-action="clear-rules"]').onclick=()=>{
    for(const map of [prefs.rules,prefs.weekRest])for(const k of Object.keys(map||{}))if(+k[0]===split()&&k.endsWith('@'+w))delete map[k];
    storePrefs();dialog.close();render();toast('Week '+w+' overrides cleared');
  };
}
function blocks(){
  const plan=prefs.blocks?.[split()];
  modal('Training blocks',`<p>Organise the existing split into blocks. Weeks and saved lifts keep their current numbers.</p>
    <label>First program week${number('start',plan?.start||week(),1,99999)}</label>
    <label>Block length<select name="span">${[4,8,12].map(n=>`<option value="${n}" ${plan?.span===n?'selected':''}>${n} weeks</option>`).join('')}</select></label>
    <label>Focus<input name="focus" maxlength="60" value="${esc(plan?.focus||'')}" placeholder="e.g. build bench volume"></label>
    ${submit('Save block plan')}${plan?btn('block-off','Remove plan','secondary wide'):''}`,data=>{
      (prefs.blocks??={})[split()]={start:+data.get('start'),span:+data.get('span'),focus:data.get('focus')};storePrefs();dialog.close();render();
    });
  if(plan)$('[data-action="block-off"]').onclick=()=>{delete prefs.blocks[split()];storePrefs();dialog.close();render();};
}
function blockStatus(){
  const p=prefs.blocks?.[split()];
  if(!p||p.start>week())return p?'Starts W'+p.start:'Plan blocks';
  return 'Block '+(1+Math.floor((week()-p.start)/p.span))+' · '+(1+(week()-p.start)%p.span)+'/'+p.span+' weeks · '+esc(p.focus);
}
function paceRange(id,goal) {
  const list=recentLoads(id).filter(topWeight).sort((a,b)=>a.time-b.time).slice(-8);
  if(list.length<4||Math.max(...list.map(topWeight))>=goal)return '';
  const last=list.at(-1),pace=list.slice(0,-1).map(r=>({days:(last.time-r.time)/86400000,gain:topWeight(last)-topWeight(r)})).filter(x=>x.days>=7&&x.gain>0).map(x=>Math.ceil(x.days*(goal-topWeight(last))/x.gain)).sort((a,b)=>a-b);
  if(pace.length<3||pace.at(-1)>730)return '';
  const lo=shiftDate(dayOf(last),pace[0]),hi=shiftDate(dayOf(last),pace.at(-1));
  return hi<dateKey()?'':`<p class="hint">Pace range · ${lo} to ${hi}. ${pace.length>=5?'More':'Limited'} history · ${pace.length} rising intervals. Scenario range only.</p>`;
}
function muscleAnalysis(index=0){
  const w=viewedWeek||latestWeek()||week(),report=weeklyData(w);
  const rows=state.history.filter(r=>r.split===split()&&r.week<=w);
  const rank=[...new Set(rows.map(r=>r.id))].map(id=>{
    const logs=rows.filter(r=>r.id===id&&estimate(r)).sort((a,b)=>a.week-b.week).slice(-8);
    if(logs.length<2)return null;
    const a=logs[0],b=logs.at(-1),gain=estimate(b)/estimate(a)-1;
    return {name:b.name,day:b.day,m:b.muscle,gain,potential:round(estimate(b)+(estimate(b)-estimate(a))*Math.min(1,4/(b.week-a.week)))};
  }).filter(Boolean).sort((a,b)=>b.gain-a.gain);
  const groups=muscles.map((m,i)=>{
    const subset=rank.filter(x=>x.m===i);
    return {m,gain:subset.length?subset.reduce((s,x)=>s+x.gain,0)/subset.length:null};
  }).filter(x=>x.gain!=null).sort((a,b)=>a.gain-b.gain);
  modal('Training analysis',`<h3>Program week ${w}</h3><label>Primary muscle<select id="muscle-select">${muscles.map((m,i)=>`<option value="${i}" ${i===index?'selected':''}>${m}</option>`).join('')}</select></label>
    <label>Metric<select id="muscle-metric"><option>Working sets</option><option>Volume in kg</option><option>Intensity · % of previous best load</option></select></label><div id="muscle-plot"></div>
    <h3>Relative progress</h3>
    <p>${groups.length>=2?'Slowest change · '+groups[0].m+' '+percent(groups[0].gain)+' versus '+groups.at(-1).m+' '+percent(groups.at(-1).gain):'Log comparable lifts across two muscle groups to see changes.'}</p>
    <p class="hint">Ranked by estimated max change over up to eight logs. Different training frequencies affect the ranking. A four-week scenario continues recent pace for at most the length of the observed interval.</p>
    ${rank.map(x=>`<div class="plan-item"><b>${esc(x.name)} · D${x.day+1}</b><p>${percent(x.gain)} · projected max ${fmtKg(x.potential)}</p></div>`).join('')}
    <h3 class="spaced">Weekly targets · ${split()}-day split</h3>
    ${muscles.map((m,i)=>`<label class="line">${m} · ${report.volume[i].sets} sets<input name="v${i}" class="small-num" type="number" min="0" max="999" inputmode="numeric" placeholder="Goal" value="${prefs.volumeGoals?.[split()]?.[i]??''}"></label>`).join('')}${submit('Save set targets')}`,data=>{
      (prefs.volumeGoals??={})[split()]=muscles.map((_,i)=>data.get('v'+i)===''?null:+data.get('v'+i));
      storePrefs();dialog.close();render();
    });
  function draw(){
    const g=+$('#muscle-select').value,m=$('#muscle-metric').selectedIndex;
    const logs=rows.filter(r=>r.muscle===g);
    const data=[...new Set(logs.map(r=>r.week))].sort((a,b)=>a-b).slice(-16).map(n=>{
      const set=logs.filter(r=>r.week===n),ratio=[];
      for(const r of set){
        const max=trainingStats(logs.filter(x=>x.id===r.id&&x.week<n)).best?.kg;
        if(max)r.weights.forEach((x,i)=>{if(r.reps[i])ratio.push(x/max*100);});
      }
      return {date:'W'+n,v:m===0?trainingStats(set).sets:m===1?set.reduce((s,r)=>s+tonnage(r),0):ratio.length?ratio.reduce((s,x)=>s+x,0)/ratio.length:null};
    }).filter(p=>p.v!=null);
    plot($('#muscle-plot'),data,['sets','kg','%'][m]);
  }
  $('#muscle-select').onchange=$('#muscle-metric').onchange=draw;draw();
}
