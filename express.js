'use strict';
const quickSettings=[
 ['instantNext','Advance after a completed lift'],['guardTaps','Guard against double taps and accidental exits'],['liveAdjust','Offer new targets after a stronger set'],['rememberSwaps','Remember preferred swaps per gym'],['bigControls','Large one-handed controls'],['celebrate','Celebrate records and completed workouts']
];
function workoutMenu(){
  const sessionKey=clockId(),saved=prefs.circuits?.[sessionKey]||[],list=session();
  modal('Workout setup',`<p class="kicker">${nameOfDay(day())} · W${week()}</p>
    ${btn('session-clock',icon('clock-3',16)+'Workout timer','secondary wide')}
    <div class="feature-grid">${btn('date-session','Workout date','toolbtn')}${btn('training-prefs','Gym controls','toolbtn')}${btn('group-kit','Group by equipment','toolbtn')}${btn('order','Manual order','toolbtn')}</div>
    <h3>Circuit / giant set</h3><p>Select three or more lifts in this session. Sets alternate in the displayed order. Rest follows each round. Leave empty to clear. Unpair supersets first.</p>
    ${queueIndices().map(i=>'<label class="checkbox"><input type="checkbox" name="rotate" value="'+i+'" '+(saved.includes(list[i].id)?'checked':'')+'>'+esc(list[i].name)+'</label>').join('')}
    ${submit('Save circuit')}${splitReport()}`,data=>{
      const ids=data.getAll('rotate').map(i=>list[i].id);
      if(ids.length&&ids.length<3)return $('#error').textContent='Choose at least three lifts or clear all.';
      if(ids.some(id=>state.pairs?.[id]))return $('#error').textContent='Remove existing supersets on the selected exercises first.';
      (prefs.circuits??={})[sessionKey]=ids;storePrefs();dialog.close();render();
    });
  $('#dialog [data-action=group-kit]').onclick=()=>{
    const type=e=>gymProfile()?.types?.[e.name]||equipmentType(e.name);
    const items=queueIndices().map(i=>list[i]).sort((a,b)=>type(a).localeCompare(type(b)));
    modal('Group by equipment',items.map(x=>'<p>'+esc(type(x))+' · '+esc(x.name)+'</p>').join('')+submit('Use this order today'),()=>{
      (prefs.queue??={})[sessionKey]=items.map(e=>e.id);storePrefs();dialog.close();render();
    });
  };
}
function rotateGroup(i){
  const list=session(),ids=prefs.circuits?.[clockId()]||[];
  if(!ids.includes(list[i]?.id))return [];
  return ids.map(id=>list.findIndex(e=>e.id===id)).filter(j=>j>=0&&!state.pairs?.[list[j].id]&&!prefs.later?.[clockId()]?.includes(list[j].id));
}
function circuitNext(i){
  const group=rotateGroup(i),pending=pendingOrder();
  if(!group.includes(i))return -1;
  const list=session(),open=group.filter(j=>pending.includes(j));
  return open.sort((a,b)=>draftSets(state,list[a],week()).length-draftSets(state,list[b],week()).length)[0]??-1;
}
function sessionDate(){
  const rows=state.history.filter(r=>r.split===split()&&r.week===week()&&r.day===day());
  const initial=prefs.logDates?.[clockId()]||(rows.length?dayOf(rows.at(-1)):dateKey());
  modal('Workout date',`<p>${nameOfDay(day())} · W${week()} · ${rows.length} logged lifts. Applies to existing results and new ones in this workout. The program order stays the same.</p>
    <label>Actual date<input type="date" name="actual" min="2000-01-01" max="${dateKey()}" value="${esc(initial)}" required></label>${submit('Use this date')}`,data=>{
      const before=structuredClone(state),date=data.get('actual');
      if(date===dateKey()){if(prefs.logDates)delete prefs.logDates[clockId()];}
      else (prefs.logDates??={})[clockId()]=date;
      for(const r of rows){const t=new Date(r.time),d=localDay(date);d.setHours(t.getHours(),t.getMinutes(),t.getSeconds(),t.getMilliseconds());r.time=d.getTime();}
      storePrefs();save('Workout date saved',before);
    });
}
function extraSetButton(r,i,wide=false){
  if(!r)return '';
  const full=r.weights.length>=10;
  if(full&&r.methods?.at(-1)?.kind!=='extra')return '';
  return btn('extra-set:'+i,full?'Manage extra sets':wide?'Add extra set':'Extra set',wide?'secondary wide':'toolbtn');
}
function extraSet(e){
  if(!e)return;
  const r=records(state,e.id,week()).current;
  if(!r)return;
  const count=r.weights.length,full=count>=10,removable=count>1&&r.methods?.at(-1)?.kind==='extra';
  if(full&&!removable)return;
  const valid=()=>r===records(state,e.id,week()).current&&r.weights.length===count;
  const paired=r.perHand&&!r.loadMode,combined=paired&&prefs.pairEntry?.[e.id]===2;
  const factor=combined?2:1;
  const label=r.loadMode?'Assistance':combined?'Combined pair':paired?'Per hand':'Weight';
  const extras=r.methods?.filter(m=>m?.kind==='extra').length||0;
  const display=kg=>entryLoad(e,kg,factor);
  const read=v=>readLoad(e,v,factor);
  const step=gearFor(e)?.step||e.step;
  // A split-side result stores the lower values as its working baseline.
  // Never use those minima to fill an actual extra set.
  const last=r.reps.findLastIndex((n,i)=>n>0&&!['skip','fail'].includes(r.methods?.[i]?.kind));
  const sides=r.methods?.[last]?.kind==='sides',ready=last>=0&&!sides;
  const kg=ready?r.weights[last]:null,reps=ready?r.reps[last]:'';
  function control(name,title,value,max,delta){
    return '<div><label for="extra-'+name+'">'+title+'</label><div class="stepper">'+
      btn('extra-minus-'+name,icon('minus',18),'','Decrease '+title)+
      number(name,value,0,max,name==='load'?0.01:1,'id="extra-'+name+'" data-delta="'+delta+'"')+
      btn('extra-plus-'+name,icon('plus',18),'','Increase '+title)+'</div></div>';
  }
  const context=last<0?'Enter the weight and reps you completed.':
    'Set '+(last+1)+' · '+esc(loggedSetText(r,last))+(sides?'<br>Enter one common weight and rep count for this extra set.':'');
  const form='<p class="tip">'+context+'</p><div class="extra-fields">'+
    control('load',label+' ('+unit()+')',ready?display(kg):'',display(2000),step)+
    control('reps','Reps',reps,999,1)+'</div><p id="extra-preview" aria-live="polite"></p>'+submit('Save extra set');
  modal(full?'Manage extra sets':'Extra set', '<h3>'+esc(e.name)+'</h3>'+
    '<p>Week '+week()+' · '+count+' set'+(count===1?'':'s')+' logged'+(extras?', including '+extras+' extra':'')+'. Extra sets apply to this workout only. Your prescribed sets determine next week’s target.</p>'+
    (full?'<p class="tip">Set limit reached at 10. You can remove the last extra set below.</p>':form)+
    (removable?btn('remove-extra','Remove set '+count+' · '+esc(loggedSetText(r,count-1)),'danger wide'):''),
    data=>{
      if(full||!valid())return;
      const load=read(data.get('load')),n=+data.get('reps');
      if(!Number.isFinite(load)||load<0||load>2000||!Number.isInteger(n)||n<0||n>999)return;
      if(!checkLoad(e,[load])||!checkReps(e,[n]))return;
      const before=structuredClone(state);
      r.methods??=[];while(r.methods.length<count)r.methods.push(null);
      r.methods.push({kind:'extra'});r.weights.push(load);r.reps.push(n);
      pulse();save('Extra set saved',before);
    });
  if(removable)$('#dialog [data-action=remove-extra]').onclick=()=>{
    if(!valid())return;
    modal('Remove last extra set?', '<h3>'+esc(e.name)+'</h3><p>Set '+count+' · '+esc(loggedSetText(r,count-1))+'</p>'+
      submit('Remove extra set')+btn('cancel-extra','Keep set','secondary wide'),()=>{
        if(!valid()||r.methods.at(-1)?.kind!=='extra'||count<=1)return;
        const before=structuredClone(state);
        r.weights.pop();r.reps.pop();r.methods.pop();
        if(!r.methods.some(Boolean))delete r.methods;
        r.restBefore?.splice(count-1);
        save('Extra set removed',before);
      });
    $('#dialog [data-action=cancel-extra]').onclick=()=>extraSet(e);
  };
  if(full)return;
  const load=$('#extra-load'),n=$('#extra-reps'),button=$('#dialog [type=submit]');
  const update=()=>{
    const complete=load.validity.valid&&n.validity.valid;
    const value=read(load.value),same=complete&&ready&&value===kg&&+n.value===reps;
    button.textContent=same?'Repeat set '+(last+1)+' as extra':'Save extra set';
    const exact=equipmentLabel(e,value);
    const text=exact==null?loggedLoad(r,value):exact+' lb'+(r.loadMode?' assistance':paired?' per hand':'');
    $('#extra-preview').textContent=complete?'Set '+(count+1)+' · '+text+' × '+n.value+' reps':'';
  };
  dialog.querySelector('form').addEventListener('input',update);
  const listed=listedLoads(e);
  if(listed)bindListedLoads(e,load,listed,factor);
  for(const b of dialog.querySelectorAll('.extra-fields button')){
    if(listed&&b.parentElement.contains(load))continue;
    b.onclick=()=>{
      const field=b.parentElement.querySelector('input'),sign=b.dataset.action.startsWith('extra-plus')?1:-1;
      const delta=sign*Number(field.dataset.delta);
      const value=field===load?display(round(read(field.value)+delta)):+field.value+delta;
      field.value=Math.min(+field.max,Math.max(0,value));update();
    };
  }
  update();
}
let trackingLift=null;
function stopSplit(){
  if(!trackingLift)return;
  const {key,id,start}=trackingLift;trackingLift=null;
  const times=((prefs.liftTime??={})[key]??={});
  times[id]=(times[id]||0)+Math.max(0,Date.now()-start);storePrefs();
}
function beginSplit(e){
  stopSplit();trackingLift={key:clockId(),id:e.id,start:Date.now()};
}
function splitReport(){
  const times=prefs.liftTime?.[clockId()]||{};
  const saved=session().filter(x=>times[x.id]);
  return saved.length?'<details class="checklist"><summary>Time per exercise</summary><p>Time with each set tracker open, including rest.</p>'+saved.map(e=>'<div class="line"><p>'+esc(e.name)+'</p><b>'+clockFormat(times[e.id])+'</b></div>').join('')+'</details>':'';
}
function restPreview(e,i,n,saved,t){
  const setup=gymProfile()?.seats?.[e.id]||prefs.notes[e.id]||equipmentType(e.name);
  const last=saved.at(-1),score=last&&t&&last[0]>=t.kg&&(last[0]>t.kg||last[1]>t.reps)&&last[1]>=e.low;
  const show=prefs.liveAdjust&&score&&!t.manual&&!t.assisted&&!state.pendingMethods?.[detailId(e)]?.at(-1);
  return `<div class="rest-preview"><span>${esc(e.name)} · Set ${n+1} · ${esc(setup)}</span><b id="live-plan"></b></div>
    ${show?btn('strong-set','Recalculate remaining sets from last effort','textbutton wide'):''}
    <div class="line split-watch"><span id="split-watch"></span>${btn('touch-lock','Lock screen','textbutton')}</div>`;
}
function watchLive(e,i){
  beginSplit(e);
  const fields=dialog.querySelector('form');
  const update=()=>{
    const el=$('#live-plan');if(!el)return;
    el.textContent=$('#live-kg').disabled?'Special set':($('#live-kg').value||'—')+' '+unit()+' × '+($('#live-reps').value||'0');
  };
  fields.addEventListener('input',update);update();
  const btnStrong=$('[data-action=strong-set]');
  if(btnStrong)btnStrong.onclick=()=>{
    const saved=draftSets(state,e,week()),[kg,reps]=saved.at(-1);
    const t=targetFor(e,records(state,e.id,week()).previous);
    const next=Array.from({length:e.sets-saved.length},(_,k)=>{
      const base=t?.parts?.[saved.length+k]||t;
      return {kg:Math.min(kg,base.kg),reps:Math.min(e.high,Math.max(base.reps,Math.min(reps,base.reps+1)))};
    });
    const sheet=helper('Remaining sets','<p>Keep planned loads and add up to one rep within range. Check each set before saving.</p>'+next.map((x,j)=>'<p>Set '+(saved.length+j+1)+' · '+weightText(x.kg)+' × '+x.reps+'</p>').join('')+btn('accept-strong','Apply for this session','primary wide'));
    sheet.querySelector('[data-action=accept-strong]').onclick=()=>{
      const id=detailId(e);
      (prefs.strongSets??={})[id]=Array(saved.length).fill(null).concat(next);
      storePrefs();sheet.close();$('#live-kg').value=entryLoad(e,next[0].kg);$('#live-reps').value=next[0].reps;
      $('#live-reps').dispatchEvent(new Event('input',{bubbles:true}));
      $('.live-target').textContent='Adjusted · '+liveSetText(e,next[0].kg,next[0].reps);btnStrong.remove();
    };
  };
  $('[data-action=touch-lock]').onclick=()=>{
    const sheet=helper('Workout locked','<p>Tap unlock twice to return. The timer keeps running.</p><h3 id="locked-rest"></h3>'+btn('unlock-taps','Unlock','primary wide'));
    sheet.querySelector('.modalhead button').remove();
    sheet.oncancel=ev=>ev.preventDefault();
    let at=0;const unlock=sheet.querySelector('[data-action=unlock-taps]');
    unlock.onclick=()=>{if(Date.now()-at<3500&&Date.now()-at>250)sheet.close();else{at=Date.now();unlock.textContent='Tap again to unlock';}};
  };
}
function watchTick(){
  const time=$('#split-watch');
  if(time&&trackingLift){
    const {key,id,start}=trackingLift;
    time.textContent='Exercise · '+clockFormat((prefs.liftTime?.[key]?.[id]||0)+Date.now()-start);
  }
  if($('#locked-rest'))$('#locked-rest').textContent=timerUsed&&remaining?'Rest · '+remaining+'s':'Ready';
  const preview=$('.rest-preview');if(preview)preview.hidden=!timerUsed;
}
function installWorkoutGuard(){
  dialog.addEventListener('close',()=>{if(!dialog.open)stopSplit();});
  window.addEventListener('pagehide',stopSplit);
  dialog.addEventListener('cancel',ev=>{if(trackingLift&&prefs.guardTaps&&!confirm('Leave set tracking? Saved sets will stay.'))ev.preventDefault();});
  let last=0;
  const protect=ev=>{
    if(!prefs.guardTaps)return;
    const el=ev.target.closest('button');
    if(trackingLift&&el?.dataset.action==='close'&&!confirm('Leave set tracking? Saved sets will stay.')){ev.preventDefault();ev.stopImmediatePropagation();return;}
    if(el?.type==='submit'&&el.form?.id==='correct-working'){
      // A deliberate correction can follow a save immediately. Guard the next
      // tracker tap after the correction sheet closes.
      last=Date.now();return;
    }
    if(!el||!(el.dataset.action?.startsWith('hit:')||el.type==='submit'&&trackingLift))return;
    if(Date.now()-last<850){ev.preventDefault();ev.stopImmediatePropagation();return;}last=Date.now();
  };
  document.addEventListener('click',protect,true);
}
function boundedPlates(total,bar,sizes,stock,u='kg'){
  if(!stock||!sizes.some(n=>stock[n]!=null))return plateLoad(total,bar,sizes,u);
  if(!Number.isFinite(total)||!Number.isFinite(bar)||bar<0||total<bar||total>loadInUnit(2000,u))return null;
  const target=Math.round(100*(total-bar)),limit=target+2*Math.max(...sizes)*100;
  // Keep a link to each shorter combination. Materialising a full plate
  // array for every reachable total wastes memory with fractional plates.
  const options=new Map([[0,{count:0}]]);
  for(const n of sizes){
    const step=Math.round(n*200);
    let count=Math.min(Math.floor(limit/step),stock[n]??Infinity);
    for(let batch=1;count>0;batch*=2){
      const take=Math.min(batch,count);count-=take;
      for(const [sum,items] of [...options]){
        const dest=sum+take*step,prior=options.get(dest);
        if(dest>limit||prior&&prior.count<=items.count+take)continue;
        options.set(dest,{count:items.count+take,prev:items,n,take});
      }
    }
  }
  let below=0,above=Infinity;
  for(const n of options.keys()){if(n<=target&&n>below)below=n;if(n>=target&&n<above)above=n;}
  return [...new Set([below,above])].filter(Number.isFinite).map(n=>{
    const plates=[];
    for(let x=options.get(n);x.prev;x=x.prev)for(let i=0;i<x.take;i++)plates.push(x.n);
    return {kg:round(bar+n/100),plates:plates.reverse()};
  });
}
function inventoryInputs(sizes,u,counts){
  return '<details class="checklist"><summary>Limit available pairs</summary><p>Leave blank for unlimited. Enter 0 if unavailable.</p><div class="fields plate-counts">'+sizes.map(n=>'<label>'+n+' '+u+'<input type="number" inputmode="numeric" min="0" max="99" step="1" data-count="'+n+'" value="'+esc(counts?.[n]??'')+'"></label>').join('')+'</div></details>';
}
function plateCountsFrom(sheet){
  const values={};
  for(const el of sheet.querySelectorAll('[data-count]')){
    if(!el.checkValidity())return null;
    if(el.value!=='')values[el.dataset.count]=+el.value;
  }
  return values;
}
function photoPanel(e){
  const key='lift-'+e.id;
  modal('Exercise setup photo',`<p>${esc(e.name)} · only on this device. Use the camera or pick a saved photo.</p><div id="station-image"></div>
    <label>Take photo<input type="file" name="camera" accept="image/*" capture="environment"></label>
    <label>Choose existing<input type="file" name="file" accept="image/jpeg,image/webp,image/png"></label>
    ${submit('Save photo')}${btn('remove-station','Remove photo','textbutton wide')}`,async data=>{
    const file=data.get('camera').size?data.get('camera'):data.get('file');
    if(!file.size||file.size>12000000||!['image/webp','image/jpeg','image/png'].includes(file.type))return $('#error').textContent='Choose a JPEG, WebP or PNG under 12 MB.';
    try{await journalStore('illustrations','put',file,key);photoPanel(e);}catch{journalError();}
  });
  const box=$('#station-image');
  journalStore('illustrations','get',key).then(file=>{
    if(!file||!box.isConnected)return;
    const img=new Image(),url=URL.createObjectURL(file);img.className='move-img';img.alt='Your setup';img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;box.append(img);
  }).catch(()=>{});
  $('[data-action=remove-station]').onclick=async()=>{try{await journalStore('illustrations','delete',key);box.replaceChildren();document.querySelectorAll('.station-preview').forEach(img=>img.remove());}catch{journalError();}};
}
