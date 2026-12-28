'use strict';
function targetFor(e,previous,w=week()){
  const config=prefs.fine?.[e.id]||{},override=prefs.overrides?.[detailId(e,w)];
  const last=profileResult(e,previous,w),rule=loadRule(e,w),gear=gearFor(e);
  let t=standardTarget(e,last,w);
  const allowed=Array.isArray(config.loads)?config.loads.filter(n=>typeof n==='number'&&n>=0&&n<=2000&&n<=(config.max??2000)):[];
  if(!override&&!config.mode&&!allowed.length&&config.max==null)return t;
  const eligible=rule.mode==='regular'&&!prefs.rules?.[detailId(e,w)]&&!(w===week()&&prefs.returnMode?.[clockId()])&&!prefs.returnPlan?.[split()]?.loads?.[e.id]?.[w-prefs.returnPlan[split()].w];
  function fit(p,old){
    const cap=Math.min(config.max??2000,gear?.max??2000,2000);
    let kg=round(Math.min(cap,p.kg)),reps=p.reps;
    if(allowed.length){
      const list=allowed.filter(n=>n<=cap&&(!gear||n>=gear.min));
      let n=t?.assisted?list.find(n=>n>=p.kg):list.filter(n=>n<=kg).at(-1);
      if(!override&&eligible&&old>0&&kg>old&&n===old){
        const next=list.find(n=>n>old);
        if(next<=old*1.1+.00001)n=next;
      }
      if(n==null||!n&&kg>0)return {...p,manual:true,why:'No available load within limits · check manually'};
      kg=n;
    }else kg=gearWeight(gear,kg);
    if(kg>cap||kg>p.kg&&!(old&&kg<=old*1.1)||t?.assisted&&kg<p.kg)return {...p,manual:true,why:'Check equipment and load limit'};
    if(kg===old&&kg<p.kg)reps=e.high;
    return {...p,kg,reps,manual:!!p.manual||kg>2000||!!(old&&kg>old*1.1+.001),why:kg===p.kg?p.why:'Adjusted to available load or limit'};
  }
  if(override)return fit({...override,assisted:t?.assisted,why:'Your one-week override'},workingResult(last)?.weights[0]);
  if(!t)return t;
  const rows=workingResult(last);
  const single=(kg,reps)=>basicTarget({...e,sets:1},{...last,methods:null,weights:[kg],reps:[reps]},w);
  if(eligible&&config.mode==='top'&&rows){
    const top=fit(single(rows.weights[0],rows.reps[0]),rows.weights[0]);
    const rawBack=top.kg*(100-config.cut)/100;
    const back=allowed.length||gear?round(rawBack):round(Math.floor(rawBack/e.step+.000001)*e.step);
    const parts=Array.from({length:e.sets},(_,i)=>i?fit({...top,kg:back,reps:e.low,manual:top.manual||!back&&top.kg>0},null):top);
    return {...top,parts,manual:parts.some(x=>x.manual),why:'Top set · back-off −'+Number(config.cut)+'%'+(parts.some(x=>x.manual)?' · review load':'')};
  }
  if(eligible&&config.mode==='sides'&&rows&&!last.loadMode){
    const parts=Array.from({length:e.sets},(_,i)=>{
      const m=last.methods?.[i],a=m?.kind==='sides'?m:null;
      const left=a?.left??rows.weights[i]??rows.weights[0],right=a?.right??left;
      const l=fit(single(left,a?.lr??rows.reps[i]??rows.reps[0]),left),r=fit(single(right,a?.rr??rows.reps[i]??rows.reps[0]),right);
      return {kg:Math.min(l.kg,r.kg),reps:Math.min(l.reps,r.reps),side:{kind:'sides',left:l.kg,right:r.kg,lr:l.reps,rr:r.reps},manual:l.manual||r.manual||!a&&!!m};
    });
    return {...parts[0],parts,manual:parts.some(x=>x.manual),why:'Left and right progress separately'};
  }
  if(t.parts){
    const parts=t.parts.map((p,i)=>fit(p,rows?.weights[i]));
    return {...t,kg:parts[0].kg,reps:parts[0].reps,parts,manual:t.manual||parts.some(p=>p.manual)};
  }
  return fit(t,rows&&Math.min(...rows.weights));
}
function recordSetup(r,old){
  if(old)return;
  const label=prefs.fine?.[r.id]?.setup;
  if(label)(prefs.configByResult??={})[detailId(r,r.week)]=label;
  const note=prefs.notes[r.id];
  if(note)(prefs.lastNotes??={})[detailId(r,r.week)]=note;
  if(label||note)storePrefs();
}
function setupRecords(e){
  const groups=new Map();
  for(const r of state.history.filter(x=>x.id===e.id&&!x.loadMode)){
    const name=(prefs.profiles.find(g=>g.key===r.gymId)?.name||'General')+' · '+(prefs.configByResult?.[detailId(r,r.week)]||'Standard');
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(workingResult(r));
  }
  return [...groups].map(([label,list])=>{
    const best=trainingStats(list.filter(Boolean)).best;
    return best?'<p>'+esc(label)+' · '+weightText(best.kg)+' × '+best.reps+'</p>':'';
  }).join('');
}
function preciseLift(i){
  const e=session()[i],c=prefs.fine?.[e.id]||{},key=detailId(e,week()+1),o=prefs.overrides?.[key],report=setupRecords(e);
  const opt=(name,v,max=2000)=>`<input type="number" step="0.01" name="${name}" min="0" max="${max}" value="${esc(v??'')}" inputmode="decimal">`;
  modal('Load options',`<p class="kicker">${esc(e.name)}</p>
    <label>Set pattern<select name="mode">${[['','Use current progression'],['top','Top set + lighter back-offs'],['sides','Independent left and right']].map(([v,t])=>'<option value="'+v+'" '+(c.mode===v?'selected':'')+'>'+t+'</option>').join('')}</select></label>
    <p class="hint">Special patterns use handbook progression. Review and return weeks take priority. Log each side with Track.</p>
    <div class="fields"><label>Back-off %${number('cut',+c.cut||10,1,60)}</label><label>Ceiling kg${opt('max',c.max)}</label></div>
    <label>Available kg · exact list for this lift<input name="loads" placeholder="10, 12, 15, 17.5, 20" maxlength="500" value="${esc(c.loads?.join(', ')||'')}"></label>
    <p class="hint">Leave blank to use your normal increments. The list replaces regular spacing within gym limits. Unavailable targets need manual review.</p>
    <label>Machine, grip or stance for new records<input name="setup" maxlength="50" value="${esc(c.setup||'')}" placeholder="Cable 2 · wide grip"></label>
    ${report?'<details><summary>Best lifts by setup</summary>'+report+'</details>':''}
    <h3 class="spaced">Week ${week()+1} only</h3><p>Optional override for all sets. Clear the load to resume normal progression.</p>
    <div class="fields"><label>Load kg${opt('kg',o?.kg)}</label><label>Reps${number('reps',o?.reps||e.low,1,999)}</label></div>${submit('Save load options')}`,f=>{
      const loads=[...new Set(f.get('loads').split(/[,\s]+/).filter(Boolean).map(Number))].sort((a,b)=>a-b);
      const max=f.get('max')===''?null:+f.get('max'),mode=f.get('mode');
      if(loads.some(x=>!Number.isFinite(x)||x<0||x>2000||round(x)!==x)||loads.length&&loads[0]>(max??2000))return $('#error').textContent='Check the list and ceiling. Use kg with at most two decimals.';
      if(mode&&loadRule(e,week()).mode!=='regular')return $('#error').textContent='Select Handbook in progression settings before choosing a special pattern.';
      (prefs.fine??={})[e.id]={...c,loads,max,cut:+f.get('cut'),mode,setup:f.get('setup').trim()};
      prefs.overrides??={};delete prefs.overrides[key];
      if(f.get('kg')!=='')prefs.overrides[key]={kg:+f.get('kg'),reps:+f.get('reps')};
      storePrefs();dialog.close();render();toast('Load options saved');
  });
}
function liftGrid(e,i,last,t,current,draft){
  const preview=(r,j)=>r?.methods?.[j]?methodLabel(r.methods[j]):r?.weights[j]!=null?displayLoad(r.weights[j])+' × '+r.reps[j]:'—';
  const prev=last&&prefs.lastNotes?.[detailId(last,last.week)];
  const conf=t?.parts?patternRate(e,t):odds(e,t,week()),plateau=liftMilestones(state.history,e.id,week()).plateau;
  const available=!current&&!draft.length;
  return `<details class="set-grid"><summary>Sets &amp; targets${plateau?' · review plateau':''}</summary>
    <div class="station-box"></div><table><thead><tr><th>Set</th><th>Last</th><th>Target</th><th>Today</th></tr></thead><tbody>${Array.from({length:e.sets},(_,j)=>{
      const p=t?.parts?.[j]||t;
      return '<tr><td>'+(j+1)+'</td><td>'+preview(last,j)+'</td><td>'+(p?.side?methodLabel(p.side):p?displayLoad(p.kg)+' × '+p.reps:'—')+'</td><td>'+(draft[j]?displayLoad(draft[j][0])+' × '+draft[j][1]:preview(current,j))+'</td></tr>';
    }).join('')}</tbody></table>
    ${last&&prefs.misses?.[detailId(last,last.week)]?'<p>Last miss · '+esc(prefs.misses[detailId(last,last.week)])+'</p>':''}${prev?'<p>Last note · '+esc(prev)+'</p>':''}${conf?'<p>'+esc(conf)+'</p>':''}
    ${plateau?'<p>Three flat sessions. Review a variation before changing your plan.</p>'+(e.choices?.length>1?btn('rotate-lift:'+i,'Plan a short rotation','textbutton'):btn('more:'+i,'Review alternatives','textbutton')):''}
    <div class="feature-grid">${available&&t&&!t.manual?btn('hit:'+i,'Hit all','primary')+(t.parts?.[0]?.side?'':btn('last-miss:'+i,'Missed last set','secondary')+btn('beat:'+i,'Exceeded','secondary')):''}
    ${draft.length?'':btn('log:'+i,'Custom entry','secondary')}${current?'':btn('train:'+i,'Track sets','secondary')}
    ${btn('precise:'+i,'Load options','secondary')}${e.from&&available?btn('exchange:'+i,'Swap today','secondary'):''}${btn('lift-log:'+i,'Lift history','secondary')+btn('station:'+i,'Setup photo','secondary')}</div></details>`;
}
function quickActual(i,miss){
  const e=session()[i],t=targetFor(e,records(state,e.id,week()).previous);
  logDialog(e);if($('#dialog .resume-note'))return;
  $('#vary').checked=true;$('#vary').onchange();
  for(let j=0;j<e.sets;j++){
    const p=t.parts?.[j]||t;
    $('#dialog [name=kg'+j+']').value=entryLoad(e,p.kg);
    $('#dialog [name=rep'+j+']').value=p.reps;
  }
  const input=$('#dialog [name=rep'+(e.sets-1)+']');
  input.value=miss?'':Math.min(999,+input.value+1);input.focus();input.select();
}
function fillSides(m){
  const select=$('#dialog [name=method]');select.value=m?.kind||'';select.onchange();
  if(m?.kind==='sides'){
    $('.set-extra').open=true;
    for(const name of ['left','right','lr','rr'])$('#dialog [name='+name+']').value=name.length>2?displayLoad(m[name]):m[name];
  }
}
function liveShortcuts(e,n,saved,target){
  if($('#dialog .resume-note'))return;
  if(target?.side&&!target.manual)fillSides(target.side);
  const copy=$('#repeat-set');
  if(copy)copy.onclick=()=>{
    fillSides(state.pendingMethods?.[detailId(e)]?.[n-1]);
    $('#live-kg').value=entryLoad(e,saved[n-1][0]);$('#live-reps').value=saved[n-1][1];
    $('#live-kg').dispatchEvent(new Event('input',{bubbles:true}));
  };
}
function patternRate(e,t){
  if(t.manual)return 'Review the available weights.';
  const comparable=state.history.filter(r=>r.id===e.id&&r.week<week()&&!r.loadMode&&sameMachine(e,r)&&r.weights.length===e.sets&&t.parts.every((p,j)=>{
    const m=r.methods?.[j];
    return p.side?m?.kind==='sides'&&Math.abs(m.left-p.side.left)<=e.step&&Math.abs(m.right-p.side.right)<=e.step:!m&&Math.abs(r.weights[j]-p.kg)<=e.step;
  })).sort((a,b)=>b.week-a.week).slice(0,10);
  const hits=comparable.filter(r=>t.parts.every((p,j)=>p.side?r.methods[j].lr>=p.side.lr&&r.methods[j].rr>=p.side.rr:r.reps[j]>=p.reps)).length;
  return comparable.length>=3?hits+'/'+comparable.length+' comparable sessions met these reps.':'Log three comparable sessions to see a hit rate.';
}
function shortRotation(i){
  const e=session()[i],w=week()+1;
  modal('Review rotation','<p>Use a variation from week '+w+' and automatically return to your usual exercise. Each variation keeps its own history.</p><label>Variation<select name="variation">'+e.choices.map((x,j)=>x===e.name?'':'<option value="'+j+'">'+esc(x)+'</option>').join('')+'</select></label><label>Weeks'+number('duration',2,1,6)+'</label>'+submit('Approve rotation'),f=>{
    const keys=Array.from({length:+f.get('duration')},(_,n)=>e.slot+'@'+(w+n));
    if(keys.some((k,n)=>state.swaps?.[k]!=null||state.choices[k]!=null||session(day(),w+n).some(x=>x.slot===e.slot&&!x.from&&(draftSets(state,x,w+n).length||records(state,x.id,w+n).current))))return $('#error').textContent='An upcoming week already has a choice or log. Review that week first.';
    const before=structuredClone(state);
    for(const k of keys)(state.swaps??={})[k]=+f.get('variation');
    save('Rotation scheduled from week '+w,before);
  });
}
function liftLog(i){
  const e=session()[i],list=state.history.filter(x=>x.id===e.id).sort((a,b)=>b.week-a.week);
  modal(e.name,setupRecords(e)+(list.map(r=>'<div class="plan-item"><b>Week '+r.week+'</b> · '+summary(r)+'<p>'+esc(prefs.lastNotes?.[detailId(r,r.week)]||'')+'</p>'+r.weights.map((_,j)=>r.methods?.[j]?.kind==='skip'?'<p>Skipped · '+esc(prefs.skipWhy?.[detailId(r,r.week)+'-'+j]||'Unspecified')+'</p>':'').join('')+'</div>').join('')||'<p>No logged sets yet.</p>')+btn('precise:'+i,'Load options','secondary wide'));
}
