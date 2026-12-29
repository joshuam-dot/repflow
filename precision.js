'use strict';
function targetFor(e,previous,w=week()){
  const config=prefs.fine?.[e.id]||{},override=prefs.overrides?.[detailId(e,w)];
  const last=profileResult(e,previous,w),rule=loadRule(e,w),gear=gearFor(e);
  let t=standardTarget(e,last,w);
  const allowed=Array.isArray(config.loads)?config.loads.filter(n=>typeof n==='number'&&n>=0&&n<=2000&&n<=(config.max??2000)):[];
  if(!override&&!config.mode&&!allowed.length&&config.max==null)return t;
  const eligible=rule.mode==='regular'&&!prefs.rules?.[detailId(e,w)]&&!returnWorkout(e,w)&&!prefs.returnPlan?.[split()]?.loads?.[e.id]?.[w-prefs.returnPlan[split()].w];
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
function validLoadLabel(lb,kg){
  return Number.isFinite(lb)&&lb>=.02&&lb<=loadInUnit(2000,'lb')&&round(lb)===lb&&loadInKg(lb,'lb')===kg;
}
// null uses the ordinary step. An empty array means that none of this
// lift's listed weights are usable at this gym.
function listedLoads(e){
  const config=prefs.fine?.[e.id],gear=gearFor(e);
  if(!Array.isArray(config?.loads)||!config.loads.length)return null;
  const low=gear?.min??0,high=Math.min(2000,gear?.max??2000,config.max??2000);
  return [...new Set(config.loads.filter(n=>Number.isFinite(n)&&n>=low&&n<=high))].sort((a,b)=>a-b);
}
function bindListedLoads(e,input,loads,factor,keys=null){
  const values=loads.map(kg=>entryLoad(e,kg,factor));
  const [minus,plus]=input.parentElement.querySelectorAll('button');
  const titles=[minus,plus].map(b=>b.title);
  const form=input.form;
  function choose(v){
    if(input.disabled||v==null)return;
    input.value=v;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  const buttons=[];
  if(keys){
    keys.setAttribute('role','group');keys.setAttribute('aria-label','Nearby weights from your list');
    const note=document.createElement('small');
    note.textContent=values.length?'Your list · tap a weight or type your own':'No listed weight fits your limits. Enter the actual weight.';
    keys.append(note);
    for(let j=0;j<Math.min(values.length,3);j++){
      const b=document.createElement('button');
      b.type='button';b.className='toolbtn';
      keys.append(b);buttons.push(b);
    }
  }
  function refresh(){
    if(!input.isConnected)return;
    const blank=input.value==='',v=blank?-Infinity:+input.value;
    const lower=values.findLast(n=>n<v),higher=values.find(n=>n>v);
    [minus,plus].forEach((button,i)=>{
      const value=i?higher:lower;
      button.disabled=value==null||input.validity.badInput||input.disabled;
      button.title=titles[i]+(value==null?' · end of list':' to '+value+' '+unit());
      button.setAttribute('aria-label',button.title);
      button.onclick=()=>choose(value);
    });
    const j=values.findIndex(n=>n>=v);
    const start=Math.max(0,Math.min(values.length-buttons.length,j<0?values.length:j-1));
    buttons.forEach((b,i)=>{
      const value=values[start+i];
      b.textContent=value+' '+unit();b.setAttribute('aria-pressed',String(value===v));
      b.onclick=()=>choose(value);
    });
  }
  form.addEventListener('input',refresh);
  form.addEventListener('change',refresh);
  form.addEventListener('reset',()=>queueMicrotask(refresh));
  refresh();
}
function preciseLift(i){
  const e=session()[i],c=prefs.fine?.[e.id]||{},nextWeek=week()+1,id=detailId(e,nextWeek),o=prefs.overrides?.[id],report=setupRecords(e);
  const when=clockId(),gym=prefs.gym,gear=gearFor(e),initial=JSON.stringify([c,o,gear]);
  const assisted=loadRule(e,nextWeek).mode==='assisted',paired=[1,2].includes(prefs.pairEntry?.[e.id]);
  const tracked=draftSets(state,e,week()).length;
  const opt=name=>`<input type="number" step="0.01" name="${name}" min="0" inputmode="decimal">`;
  const label=(kg,lb)=>({kg,lb:validLoadLabel(lb,kg)?lb:undefined});
  // Keep the original pin labels across unit switches. Two different
  // pound values can round to the same hundredth of a kilogram.
  let loads=(c.loads||[]).map(kg=>label(kg,c.loadLabels?.[kg]));
  let max=c.max==null?null:label(c.max,c.maxLb),override=o?label(o.kg,o.lb):null;
  let u=loads.some(x=>x.lb)||max?.lb||override?.lb?'lb':unit();
  const show=(x,v=u)=>!x?'':v==='lb'?(x.lb??loadInUnit(x.kg,v)):x.kg;
  modal('Load options',`<p class="kicker">${esc(e.name)}</p>
    <label>Set pattern<select name="mode">${[['','Use current progression'],['top','Top set + lighter back-offs'],['sides','Independent left and right']].map(([v,t])=>'<option value="'+v+'" '+(c.mode===v?'selected':'')+'>'+t+'</option>').join('')}</select></label>
    <p class="hint">Special patterns use handbook progression. Review and return weeks take priority. Log each side with Track.</p>
    <div class="fields load-pair"><label>Back-off %${number('cut',+c.cut||10,1,60)}</label><label>Load unit<select name="precisionUnit"><option>kg</option><option>lb</option></select></label></div>
    ${assisted?'<p class="hint">Enter the assistance provided by the machine.</p>':paired?'<p class="hint">Enter one dumbbell per hand, even when logging the combined pair.</p>':''}
    <label>Ceiling <span data-load-unit></span> · optional${opt('max')}</label>
    <label>Available weights <span data-load-unit></span><input name="loads" autocomplete="off" maxlength="1500"></label>
    <p class="hint">Separate weights with commas or spaces. This list replaces regular steps within gym limits. Leave blank to use normal increments.</p>
    <p class="tip" id="load-preview" role="status"></p>
    <label>Machine, grip or stance for new records<input name="setup" maxlength="50" value="${esc(c.setup||'')}" placeholder="Cable 2 · wide grip" ${tracked?'disabled':''}></label>
    ${tracked?'<p class="hint">Change setup before starting your next session.</p>':''}
    ${report?'<details><summary>Best lifts by setup</summary>'+report+'</details>':''}
    <h3 class="spaced">Week ${nextWeek} only</h3><p>Optional override for all sets. Clear the load to resume normal progression.</p>
    <div class="fields load-pair"><label>${assisted?'Assistance':paired?'Per hand':'Load'} <span data-load-unit></span>${opt('kg')}</label><label>Reps${number('reps',o?.reps||e.low,1,999)}</label></div>
    <p class="hint" id="override-preview" role="status"></p>${submit('Save load options')}`,f=>{
      const fail=message=>$('#error').textContent=message;
      if(when!==clockId()||gym!==prefs.gym||session()[i]?.id!==e.id||tracked!==draftSets(state,e,week()).length||
        JSON.stringify([prefs.fine?.[e.id]||{},prefs.overrides?.[id],gearFor(e)])!==initial||
        $('#rf-conflict')||!currentStorage([key,coachKey]))return fail('Training or settings changed. Reopen this lift before saving.');
      const error=preview();
      if(error)return fail(error);
      const mode=f.get('mode');
      if(mode&&loadRule(e,week()).mode!=='regular'&&mode!==c.mode)return fail('Select Handbook in progression settings before choosing a special pattern.');
      const config={...c,loads:loads.map(x=>x.kg),max:max?.kg??null,cut:+f.get('cut'),mode,setup:tracked?c.setup||'':f.get('setup').trim()};
      const labels=loads.filter(x=>x.lb);
      if(labels.length)config.loadLabels=Object.fromEntries(labels.map(x=>[x.kg,x.lb]));
      else delete config.loadLabels;
      if(max?.lb)config.maxLb=max.lb;else delete config.maxLb;
      const old={fine:prefs.fine,overrides:prefs.overrides};
      prefs.fine={...old.fine,[e.id]:config};
      prefs.overrides={...old.overrides};
      if(override)prefs.overrides[id]={...override,reps:+f.get('reps')};
      else delete prefs.overrides[id];
      if(!storePrefs()){
        for(const k of Object.keys(old))if(old[k]===undefined)delete prefs[k];else prefs[k]=old[k];
        return fail('Load options could not be saved. Check storage and try again.');
      }
      dialog.close();render();toast('Load options saved');
  });
  const fields=$('#dialog form').elements,picker=fields.precisionUnit;
  function read(raw,previous){
    if(raw==='')return null;
    const n=Number(raw);
    if(!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(raw)||n>loadInUnit(2000,u)||u==='lb'&&n>0&&n<.02)return false;
    if(previous&&show(previous)===n)return previous;
    return label(loadInKg(n,u),u==='lb'?n:null);
  }
  function preview(){
    const hint=$('#load-preview'),note=$('#override-preview'),alt=u==='lb'?'kg':'lb';
    note.textContent='';
    const items=fields.loads.value.trim().split(/[,\s]+/).filter(Boolean);
    const prior=new Map(loads.map(x=>[show(x),x])),values=[...new Set(items)].map(s=>read(s,prior.get(+s)));
    const limit=read(fields.max.value,max),target=read(fields.kg.value,override);
    if(!fields.max.validity.valid||!fields.kg.validity.valid||limit===false||target===false||values.includes(false)||!items.length&&fields.loads.value.trim())
      return hint.textContent='Use 0 to '+loadInUnit(2000,u)+' '+u+' with up to two decimals.'+(u==='lb'?' Smallest positive load is 0.02 lb.':'');
    const unique=new Map(values.map(x=>[x.kg,x]));
    if(values.some(x=>show(unique.get(x.kg))!==show(x)))return hint.textContent='Two weights round to the same kg. Leave just one of them.';
    loads=[...unique.values()].sort((a,b)=>a.kg-b.kg);max=limit;override=target;
    const cap=Math.min(max?.kg??2000,gear?.max??2000),min=gear?.min??0;
    const within=x=>x.kg<=cap&&x.kg>=min,usable=loads.filter(within);
    if(loads.length&&!usable.length)return hint.textContent='No listed weights fit the ceiling and current gym limits.';
    hint.textContent=(loads.length?'Available · '+usable.map(x=>show(x,alt)).join(' · ')+' '+alt+
      (usable.length<loads.length?' · '+(loads.length-usable.length)+' outside limits':''):'Using normal increments.')+
      (max?' Ceiling · '+show(max,alt)+' '+alt+'.':'');
    if(override){
      const mismatch=!within(override)||loads.length&&!usable.some(x=>x.kg===override.kg)||!loads.length&&gearWeight(gear,override.kg)!==override.kg;
      note.textContent='Week '+nextWeek+' · '+show(override,alt)+' '+alt+(mismatch?' · Outside available weights. The target may be adjusted or need review.':'');
    }
    return '';
  }
  function refresh(){
    picker.value=u;
    dialog.querySelectorAll('[data-load-unit]').forEach(x=>x.textContent=u);
    fields.max.max=fields.kg.max=loadInUnit(2000,u);
    fields.max.value=show(max);fields.kg.value=show(override);
    fields.loads.value=loads.map(x=>show(x)).join(', ');
    fields.loads.placeholder=u==='lb'?'20, 25, 35, 40':'10, 12, 15, 17.5';
    preview();
  }
  for(const field of [fields.loads,fields.max,fields.kg])field.oninput=()=>{$('#error').textContent='';preview();};
  picker.onchange=()=>{
    if(preview()){picker.value=u;return;}
    u=picker.value;refresh();
  };
  refresh();
}
function setComparison(e,last,t,current,draft,w=week(),d=day()){
  const key=detailId(e,w),perHand=[1,2].includes(prefs.pairEntry?.[e.id]);
  const saved=current||(draft.length?{
    weights:draft.map(s=>s[0]),reps:draft.map(s=>s[1]),
    methods:state.pendingMethods?.[key],restBefore:state.draftRest?.[key],
    perHand,loadMode:loadRule(e,w).mode==='assisted'?'assisted':undefined
  }:null);
  const sub=text=>'<small>'+esc(text)+'</small>';
  const show=(r,j)=>{
    if(r?.weights[j]==null)return '—';
    const rest=r.restBefore?.[j];
    return esc(loggedSetText(r,j))+(rest?sub('Rest '+clockFormat(rest*1000)):'');
  };
  const target=j=>{
    if(saved?.methods?.[j]?.kind==='extra')return '—';
    const adjusted=draft.length&&prefs.liveAdjust&&prefs.strongSets?.[key]?.[j];
    const p=adjusted||t?.parts?.[j]||t;
    if(!p)return range(e)+' reps';
    if(p.manual||t?.manual)return 'Review load';
    if(p.side)return esc(methodLabel(p.side,e));
    const assisted=p.assisted||t?.assisted;
    const load=loggedLoad({perHand,loadMode:assisted?'assisted':''},p.kg);
    const pair=!assisted&&p.kg>0&&prefs.pairEntry?.[e.id]===2;
    return esc(load+' × '+p.reps)+(pair?sub(displayLoad(p.kg*2)+' '+unit()+' combined'):'')+(adjusted?sub('Adjusted'):'');
  };
  const change=j=>{
    if(!current||!last||!earlierAttempts([last],current,j).length)return '';
    const delta=current.reps[j]-last.reps[j];
    return delta?sub((delta>0?'+':'')+delta+' rep'+(Math.abs(delta)===1?'':'s')+' vs last'):'';
  };
  const result=current?'Logged':w===week()&&d===day()?'Today':'Saved';
  const cell=(label,value)=>'<td><span aria-hidden="true">'+label+'</span><div>'+value+'</div></td>';
  const when=(w,d)=>'W'+w+' D'+(d+1);
  const context=(last?'Last '+when(last.week,last.day)+' · ':'')+'Workout '+when(w,d);
  return '<table class="set-comparison"><caption>'+context+'</caption>'+
    '<thead><tr><th scope="col">Set</th><th scope="col">Last</th><th scope="col">Target</th><th scope="col">'+result+'</th></tr></thead><tbody>'+
    Array.from({length:e.sets},(_,j)=>{
      const next=!current&&j===draft.length&&(w===week()||draft.length>0);
      return '<tr'+(next?' class="next-row"':'')+'><th scope="row">'+(j+1)+'</th>'+
        cell('Last',show(last,j))+cell('Target',target(j))+
        cell(result,next?'<b>Up next</b>':show(saved,j)+change(j))+'</tr>';
    }).join('')+'</tbody></table>';
}
function liftGrid(e,i,last,t,current,draft){
  const prev=last&&prefs.lastNotes?.[detailId(last,last.week)];
  const history=targetHistory(e,t,week(),current),plateau=liftMilestones(state.history,e.id,week()).plateau;
  const available=!current&&!draft.length;
  return `<details class="set-grid"><summary>Sets &amp; targets${plateau?' · review plateau':''}</summary>
    <div class="station-box"></div>${setComparison(e,last,t,current,draft)}
    ${current?'<p>Targets reflect current settings.</p>':''}
    ${history?btn('rep-history:'+i,'<span>'+esc(history.label)+'</span>'+icon('chevron-right',16),'rep-history-link','Rep target history for '+e.name+' · '+history.label):''}
    ${last&&prefs.misses?.[detailId(last,last.week)]?'<p>Last miss · '+esc(prefs.misses[detailId(last,last.week)])+'</p>':''}${prev?'<p>Last note · '+esc(prev)+'</p>':''}
    ${plateau?'<p>Three flat sessions. Review a variation before changing your plan.</p>'+(e.choices?.length>1?btn('rotate-lift:'+i,'Plan a short rotation','textbutton'):btn('more:'+i,'Review alternatives','textbutton')):''}
    <div class="feature-grid">${available&&t&&!t.manual?btn('hit:'+i,'Hit all','primary')+(t.parts?.[0]?.side?'':btn('last-miss:'+i,'Missed last set','secondary')+btn('beat:'+i,'Exceeded','secondary')):''}
    ${draft.length?'':btn('log:'+i,'Custom entry','secondary')}${current?'':btn('train:'+i,draft.length?'Resume set '+(draft.length+1):'Track sets','secondary')}
    ${last||current?btn('compare-sets:'+i,'Compare sets','secondary'):''}
    ${btn('precise:'+i,'Load options','secondary')}${e.from&&available?btn('exchange:'+i,'Swap today','secondary'):''}${btn('lift-log:'+i,'Lift history','secondary')+btn('station:'+i,'Setup photo','secondary')}</div></details>`;
}
function quickActual(i,miss){
  const e=session()[i];
  if(e&&!draftSets(state,e,week()).length&&!records(state,e.id,week()).current)logDialog(e,miss?'miss':'beat');
}
function actualSetPlan(e,t){
  if(!t||t.manual)return null;
  const plan=t.parts||Array(e.sets).fill(t);
  if(plan.length!==e.sets||plan.some(p=>!p||p.manual||p.side||!Number.isFinite(p.kg)||p.kg<0||p.kg>2000||!Number.isInteger(p.reps)||p.reps<1||p.reps>999))return null;
  return plan;
}
function bindActualSets(e,plan,toggle,shortcut){
  const form=dialog.querySelector('form'),fields=form.elements,vary=$('#vary');
  const different=plan.some(p=>p.kg!==plan[0].kg);
  const loads=plan.map(p=>entryLoad(e,p.kg));
  const buttons=plan.map((p,i)=>btn('actual-set:'+i,'<b>Set '+(i+1)+'</b><span></span>','toolbtn','Enter actual reps for set '+(i+1)));
  const anchor=$('#copy-lift')||$('#same');
  anchor.insertAdjacentHTML('beforebegin',`<div id="actual-sets">
    <b>Missed reps?</b><p>Tap a set to enter your reps. Blank weights will use the targets.</p>
    <div class="actual-picks">${buttons.join('')}</div>
    ${btn('fill-targets','Fill blank weights','textbutton')}
  </div>`);
  const box=$('#actual-sets'),picks=[...box.querySelectorAll('.actual-picks button')];
  const fill=box.querySelector('[data-action=fill-targets]');
  const missing=input=>input.value===''&&!input.validity.badInput;
  function preview(){
    const needsWeights=vary.checked?plan.some((_,i)=>missing(fields['kg'+i])):missing(fields.kg);
    fill.hidden=!needsWeights;
    plan.forEach((p,i)=>{
      const input=fields['rep'+i],button=picks[i];
      const delta=input.value===''?null:+input.value-p.reps;
      button.querySelector('span').textContent=delta==null?'Enter reps':delta===0?p.reps+' reps':+input.value+' / '+p.reps;
      button.classList.toggle('changed',delta!==0);
      button.setAttribute('aria-label','Set '+(i+1)+' · '+(input.value||'No')+' reps entered · target '+p.reps+' · edit reps');
    });
  }
  function choose(index,beat=false){
    const rep=index==null?null:fields['rep'+index];
    copyInputs(box,'#same input,#vary,.setlist input',()=>{
      // Only populate missing loads. Keep any weights the lifter has entered.
      if(!vary.checked&&missing(fields.kg)&&different){vary.checked=true;toggle(false);}
      if(vary.checked){
        loads.forEach((value,i)=>{const field=fields['kg'+i];if(missing(field))field.value=value;});
      }else if(missing(fields.kg))fields.kg.value=loads[0];
      if(rep&&+rep.value===plan[index].reps)rep.value=beat?Math.min(999,plan[index].reps+1):'';
    },()=>toggle(false),rep?'Set '+(index+1)+' · check actual reps':'Target weights filled');
    if(rep){rep.focus();rep.select();}
  }
  picks.forEach((button,i)=>{
    const rep=fields['rep'+i];
    rep.dataset.goal=plan[i].reps;
    rep.placeholder=plan[i].reps;
    button.onclick=()=>choose(i);
  });
  fill.onclick=()=>choose(null);
  form.addEventListener('input',preview);
  form.addEventListener('change',preview);
  form.addEventListener('reset',()=>queueMicrotask(preview));
  preview();
  if(shortcut&&!form.querySelector('.resume-note'))choose(e.sets-1,shortcut==='beat');
}
// The whole-lift form handles ordinary work sets only. Keep any extra
// sets out of the new prescription and never coerce special sets to ordinary.
function quickRepeat(r,count){
  if(r.weights.length<count||r.weights.some((kg,i)=>i<count?
    r.methods?.[i]||!r.reps[i]:r.methods?.[i]?.kind!=='extra'))return null;
  return {...r,methods:null,weights:r.weights.slice(0,count),reps:r.reps.slice(0,count)};
}
function copyInputs(host,selector,apply,refresh,message='Copied · review before saving'){
  const form=dialog.querySelector('form'),hadDraft=!!localList(entryKey,{})[form.dataset.unsent];
  const inputs=[...dialog.querySelectorAll(selector)],field=inputs[0];
  const before=inputs.map(el=>el.type==='checkbox'?el.checked:el.value);
  const changed=()=>field.dispatchEvent(new Event('input',{bubbles:true}));
  apply();changed();
  const note=document.createElement('div');note.className='copy-feedback';
  note.innerHTML='<span role="status"></span><button class="textbutton" type="button">Undo copy</button>';
  note.querySelector('span').textContent=message;
  host.querySelector('.copy-feedback')?.remove();host.append(note);
  const clear=()=>{note.remove();form.removeEventListener('input',clear);form.removeEventListener('reset',clear);};
  form.addEventListener('input',clear);
  form.addEventListener('reset',clear);
  note.scrollIntoView({block:'nearest'});
  note.querySelector('button').onclick=()=>{
    inputs.forEach((el,i)=>{if(el.type==='checkbox')el.checked=before[i];else el.value=before[i];});
    refresh();changed();
    if(!hadDraft)forgetForm();
  };
}
function bindQuickRepeat(e,source,toggle){
  $('#same').insertAdjacentHTML('beforebegin','<div id="copy-lift">'+btn('reuse','Use W'+source.week+' result · '+summary(source),'reuse')+'</div>');
  const box=$('#copy-lift');
  box.querySelector('button').onclick=()=>copyInputs(box,'#same input,#vary,.setlist input',()=>{
    $('#vary').checked=new Set(source.weights).size>1;
    $('#same input').value=entryLoad(e,source.weights[0]);
    toggle();
    source.weights.forEach((kg,i)=>{
      $('#dialog [name=kg'+i+']').value=entryLoad(e,kg);
      $('#dialog [name=rep'+i+']').value=source.reps[i];
    });
  },()=>toggle(false));
}
function fillSides(e,m){
  const select=$('#dialog [name=method]');select.value=m?.kind||'';select.onchange();
  if(m?.kind==='sides'){
    $('.set-extra').open=true;
    for(const name of ['left','right','lr','rr'])$('#dialog [name='+name+']').value=name.length>2?entryLoad(e,m[name],1):m[name];
  }
}
function liveShortcuts(e,n,saved,target,previous){
  if(!$('#dialog .resume-note')&&target?.side&&!target.manual)fillSides(e,target.side);
  const box=$('#copy-sets'),details=$('#dialog details.set-extra'),method=$('#dialog [name=method]');
  const focus=active=>{
    dialog.classList.toggle('focused',active);
    $('#dialog [data-action=minimal]').textContent=active?'Full view':'Focus';
  };
  method.form.addEventListener('reset',()=>queueMicrotask(()=>{
    if(!method.isConnected)return;
    details.open=false;
    if(target?.side&&!target.manual)fillSides(e,target.side);
    focus(!!prefs.focusMode&&!method.value);
  }));
  function offer(id,title,kg,reps,m){
    if(!reps||['extra','skip','fail'].includes(m?.kind)||m?.kind==='sides'&&(!m.lr||!m.rr))return;
    const button=document.createElement('button');
    button.type='button';button.className='textbutton';button.id=id;button.textContent=title;
    box.append(button);
    button.onclick=()=>{
      const wasOpen=details.open,focused=dialog.classList.contains('focused');
      copyInputs(box,'#live-kg,#live-reps,#dialog [name=method],#side-entry input',()=>{
        $('#live-kg').value=entryLoad(e,kg);$('#live-reps').value=reps;
        fillSides(e,m);
        if(m){focus(false);details.open=true;}
      },()=>{method.onchange();details.open=wasOpen;focus(focused);});
    };
  }
  if(previous&&!!previous.loadMode===assistanceEntry(e))
    offer('repeat-week','Copy W'+previous.week+' set '+(n+1),previous.weights[n],previous.reps[n],previous.methods?.[n]);
  if(n)offer('repeat-set','Copy today’s set '+n,saved[n-1][0],saved[n-1][1],state.pendingMethods?.[detailId(e)]?.[n-1]);
}
function shortRotation(i){
  const e=session()[i],w=week()+1,where=clockId();
  function checkRotation(f){
    const j=+f.get('variation'),count=+f.get('duration');
    if(!e.choices[j]||!Number.isInteger(count)||count<1||count>6)return 'Choose a variation and 1 to 6 whole weeks.';
    for(let n=w;n<w+count;n++){
      const k=e.slot+'@'+n,lift=session(day(),n).find(x=>x.slot===e.slot&&!x.from);
      if(!lift||variationPaused(e,j,n))return 'Week '+n+' · '+(!lift?'The scheduled exercise':e.choices[j])+' is paused. Review pauses or shorten the rotation.';
      if(state.swaps?.[k]!=null||state.choices[k]!=null||draftSets(state,lift,n).length||records(state,lift.id,n).current)
        return 'Week '+n+' already has a choice or saved sets. Review that week first.';
    }
    return '';
  }
  modal('Review rotation','<p>Use a variation from week '+w+' and automatically return to your usual exercise. Each variation keeps its own history.</p><label>Variation<select name="variation">'+e.choices.map((x,j)=>x===e.name?'':'<option value="'+j+'">'+esc(x)+'</option>').join('')+'</select></label><label>Weeks'+number('duration',2,1,6)+'</label><p id="rotation-preview" role="status"></p>'+submit('Approve rotation')+pausedLifts(),f=>{
    if(where!==clockId()||$('#rf-conflict')||!currentStorage([key,coachKey]))return $('#error').textContent='Workout changed. Reopen the rotation.';
    const issue=checkRotation(f);
    if(issue)return $('#rotation-preview').textContent=issue;
    const keys=Array.from({length:+f.get('duration')},(_,n)=>e.slot+'@'+(w+n));
    const before=structuredClone(state);
    for(const k of keys)(state.swaps??={})[k]=+f.get('variation');
    save('Rotation scheduled from week '+w,before);
  });
  const form=dialog.querySelector('form');
  form.oninput=()=>{
    const f=new FormData(form),issue=checkRotation(f),end=w+Number(f.get('duration'));
    const after=session(day(),end).find(x=>x.slot===e.slot&&!x.from);
    $('#rotation-preview').textContent=issue||'Through week '+(end-1)+' · Week '+end+': '+(after?.name||'Paused');
    form.querySelector('[type=submit]').disabled=!!issue;
  };
  form.oninput();
}
// Use the original set positions. Removing skips or drops would shift later
// sets and turn an unrelated effort into a match.
const recordedMachine=r=>prefs.configByResult?.[detailId(r,r.week)]||'';
function comparisonRows(e){
  const link=state.links?.[e.id];
  return state.history.filter(r=>r.id===e.id||(link&&r.split===split()&&r.name===e.name&&state.links[r.id]===link))
    .sort((a,b)=>b.week-a.week||b.day-a.day);
}
function comparableAttempt(r,n){
  return n<r.reps.length&&(!r.methods?.[n]||r.methods[n].kind==='fail');
}
function earlierAttempts(rows,selected,n){
  if(!comparableAttempt(selected,n))return [];
  return rows.filter(r=>(r.week<selected.week||r.week===selected.week&&r.day<selected.day)&&r.name===selected.name&&
    (r.gymId||'')===(selected.gymId||'')&&recordedMachine(r)===recordedMachine(selected)&&
    r.loadMode===selected.loadMode&&!!r.perHand===!!selected.perHand&&comparableAttempt(r,n)&&r.weights[n]===selected.weights[n]);
}
function attemptReport(e,rows,r,n){
  const shared=rows.some(x=>x.id!==e.id);
  const when=x=>'W'+x.week+(shared?' D'+(x.day+1):'');
  const gym=r.gymId?(prefs.profiles.find(g=>g.key===r.gymId)?.name||'Saved gym'):'No gym label';
  const machine=recordedMachine(r)||'No machine label';
  const pair=r.perHand&&r.weights[n]>0&&!r.loadMode&&!['skip','sides'].includes(r.methods?.[n]?.kind);
  const label=loggedSetText(r,n)+(pair?' · '+displayLoad(r.weights[n]*2)+' '+unit()+' combined':'');
  const title='<h3>'+esc(label)+'</h3><p class="hint">'+esc(gym)+' · '+esc(machine)+'</p>';
  if(!comparableAttempt(r,n))return title+'<p>Choose a standard set to compare. Skips, drop sets, extra sets, AMRAP and separate sides stay in lift history.</p>';
  const earlier=earlierAttempts(rows,r,n),matches=[r,...earlier];
  const best=earlier.reduce((top,x)=>!top||x.reps[n]>top.reps[n]?x:top,null);
  const delta=earlier.length?r.reps[n]-earlier[0].reps[n]:0;
  const change=!delta?'Same reps':(delta>0?'+':'')+delta+' rep'+(Math.abs(delta)===1?'':'s');
  const overview=best?'<p class="rep-change"><b>'+change+' vs '+when(earlier[0])+'</b><br>Previous best · '+best.reps[n]+' reps in '+when(best)+'</p>':
    '<p>No earlier match for this set and load. Try another week or set.</p>';
  const max=Math.max(1,r.reps[n],best?.reps[n]||0);
  const table=list=>'<table aria-label="Set '+(n+1)+' attempts"><thead><tr><th>Week</th><th>Reps</th><th>Rest</th></tr></thead><tbody>'+
    list.map(x=>'<tr'+(x===r?' class="chosen"':'')+'><th scope="row">'+when(x)+'<small>'+esc(dayOf(x))+'</small></th>'+
      '<td><div><progress aria-hidden="true" max="'+max+'" value="'+x.reps[n]+'"></progress>'+x.reps[n]+'</div></td>'+
      '<td>'+(x.restBefore?.[n]?clockFormat(x.restBefore[n]*1000):'—')+'</td></tr>').join('')+'</tbody></table>';
  return title+(shared?'<p class="hint">Includes linked accessory days. D is the program day.</p>':'')+overview+table(matches.slice(0,8))+
    (matches.length>8?'<details class="checklist"><summary>'+ (matches.length-8)+' older matches</summary>'+table(matches.slice(8))+'</details>':'')+
    '<p class="hint">Same set number, recorded load, gym and machine labels. Assistance and per-hand loads are separate. Misses count as zero. Rest before each set is shown in minutes and seconds when recorded.</p>';
}
function compareSets(i,fromSaved=false){
  const available=session().map((e,j)=>({e,j,rows:comparisonRows(e)})).filter(x=>x.rows.length);
  if(!available.length)return modal('Compare sets','<p>Log a lift on this training day to compare the same weight and set number across weeks.</p>'+btn('close','Back to workout','secondary wide'));
  modal('Compare sets',`<label>${esc(nameOfDay(day()))} · Logged lifts<select id="match-lift">${available.map(({e,j})=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+esc(e.name)+'</option>').join('')}</select></label>
    <div class="fields match-select"><label>Week<select id="match-week"></select></label><label>Set<select id="match-set"></select></label></div>
    <div id="match-report" aria-live="polite"></div>
    ${fromSaved?btn('back-to-saved','Back to saved lift','primary wide'):''}
    <div id="match-history"></div>`);
  const lift=$('#match-lift'),w=$('#match-week'),set=$('#match-set');
  let current,selected;
  set.onchange=()=>{$('#match-report').innerHTML=attemptReport(current.e,current.rows,selected,+set.value);};
  w.onchange=()=>{
    const previous=set.value;
    selected=current.rows[w.selectedIndex];
    set.innerHTML=selected.reps.map((_,j)=>'<option value="'+j+'">Set '+(j+1)+'</option>').join('');
    if(previous!==''&&+previous<selected.reps.length)set.value=previous;
    else set.selectedIndex=Math.max(0,selected.reps.findIndex((_,j)=>comparableAttempt(selected,j)));
    set.onchange();
  };
  lift.onchange=()=>{
    current=available.find(x=>x.j===+lift.value);
    const shared=current.rows.some(x=>x.id!==current.e.id);
    w.innerHTML=current.rows.map(x=>'<option value="'+x.week+(shared?'-'+x.day:'')+'">W'+x.week+(shared?' D'+(x.day+1):'')+'</option>').join('');
    w.selectedIndex=Math.max(0,current.rows.findIndex(x=>x.week<week()||x.week===week()&&x.day<=day()));
    set.replaceChildren();w.onchange();
    $('#match-history').innerHTML=btn('lift-log:'+current.j,'Lift history','secondary wide');
  };
  if(fromSaved)$('[data-action=back-to-saved]').onclick=()=>liftComplete(i);
  lift.onchange();
}
function liftLog(i){
  const e=session()[i],list=state.history.filter(x=>x.id===e.id).sort((a,b)=>b.week-a.week);
  modal(e.name,(comparisonRows(e).length?btn('compare-sets:'+i,'Compare sets at the same weight','secondary wide'):'')+setupRecords(e)+(list.map(r=>'<div class="plan-item"><b>Week '+r.week+'</b> · '+summary(r)+measuredRestLines(r)+'<p>'+esc(prefs.lastNotes?.[detailId(r,r.week)]||'')+'</p>'+r.weights.map((_,j)=>r.methods?.[j]?.kind==='skip'?'<p>Skipped · '+esc(prefs.skipWhy?.[detailId(r,r.week)+'-'+j]||'Unspecified')+'</p>':'').join('')+'</div>').join('')||'<p>No logged sets yet.</p>')+btn('precise:'+i,'Load options','secondary wide'));
}
