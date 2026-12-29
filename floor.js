'use strict';
function finishTime(){
  const item=prefs.leaveBy?.[clockId()];
  return item?.day===dateKey()?item.end:null;
}
function minutePlan(minutes){
  const list=session(),open=queueIndices(list).filter(i=>!records(state,list[i].id,week()).current),seen=new Set(),keep=[];
  const rank=i=>draftSets(state,list[i],week()).length?-2:(list[i].from?2:0)+(prefs.later?.[clockId()]?.includes(list[i].id)?3:0);
  let left=minutes;
  for(const i of open.sort((a,b)=>rank(a)-rank(b))){
    if(seen.has(i))continue;
    const group=new Set([i,partnerIndex(list[i]),...rotateGroup(i)]);
    const block=open.filter(j=>group.has(j)&&!seen.has(j));
    block.forEach(j=>seen.add(j));
    const cost=block.reduce((s,j)=>{
      const e=list[j],n=e.sets-draftSets(state,e,week()).length;
      return s+1+n*(.75+restSeconds(e)/60);
    },0);
    if(cost<=left||block.some(j=>rank(j)<0)){keep.push(...block);left-=cost;}
  }
  return {keep,left,open};
}
function finishBanner(){
  const end=finishTime();if(end==null)return '';
  const mins=Math.max(0,Math.floor((end-Date.now())/60000)),p=minutePlan(mins);
  return '<div class="plan-item"><b>'+mins+' min left · '+p.keep.length+' lifts planned</b><p>'+p.keep.map(i=>esc(session()[i].name)).join(' · ')+(p.left<0?' · Unfinished sets exceed your remaining time':'')+'</p>'+btn('gym-desk','Change finish time','textbutton')+'</div>';
}
function gymDesk(){
  const time=finishTime(),g=localList('repflow.guest',[]),list=session();
  const check=(k,title)=>'<label class="checkbox"><input name="'+k+'" type="checkbox" '+(prefs[k]?'checked':'')+'>'+title+'</label>';
  modal('In the gym',`<p class="kicker">${esc(nameOfDay(day()))} · Week ${week()}</p>
    <div class="feature-grid">${btn('quick-start','Quick start','primary')+btn('blocked-now','Equipment busy','secondary')}</div>
    ${btn('timed-home','Timed exercises · holds & carries','secondary wide')}
    <label>Finish by today · blank clears<input type="time" name="until" value="${time?new Date(time).toTimeString().slice(0,5):''}"></label>
    <p>Recalculates with time left, remaining sets and normal rest. Saved sets and pairs stay together. No unlogged set is marked done.</p>
    ${check('floorMode','Large controls and simplified set tracking')+check('swipe','Swipe left or right to switch lifts')+check('twoPeople','Alternate with a partner after each set')+check('restNotice','Rest notifications with lift details')}
    <p class="hint">Notifications can appear on your lock screen. Keep Repflow running. Android may delay alerts in the background.</p>
    ${check('measureRest','Measure rest between straight sets')}
    <p class="hint">After saving a set, tap Start set just before lifting again. Rest seconds save with the next set and go into workout backups. Reloading ends an open measurement. Skips, special sets, pairs, circuits and partner mode are excluded.</p>
    ${submit('Save gym controls')}
    ${btn('measured-history','Measured rest history','secondary wide')}
    <details class="checklist"><summary>Weight entry & machine settings</summary>${list.map((e,i)=>btn('lift-config:'+i,esc(e.name),'secondary wide')).join('')}</details>
    <details class="checklist"><summary>Partner log · ${g.length} sets</summary><p>Separate local log. Excluded from your progress and uploads.</p>${g.slice(-50).reverse().map(x=>'<p>'+esc(x.date)+' · '+esc(x.name)+' · '+weightText(+x.kg)+' × '+Number(x.reps)+'</p>').join('')}</details>`,async f=>{
      const text=f.get('until'),end=text?+new Date(dateKey()+'T'+text):null;
      if(text&&(!end||end<Date.now()))return $('#error').textContent='Choose a later time today or clear the time.';
      let notify=false;
      if(f.has('restNotice')&&notificationCapable())try{notify=await Notification.requestPermission()==='granted';}catch{}
      for(const k of ['floorMode','swipe','twoPeople','measureRest'])prefs[k]=f.has(k);
      if(!prefs.measureRest||prefs.twoPeople)restSample=null;
      prefs.restNotice=notify;(prefs.leaveBy??={})[clockId()]=end?{day:dateKey(),end}:null;
      storePrefs();dialog.close();render();toast(f.has('restNotice')&&!notify?'Notifications unavailable. Other controls saved.':'Gym controls saved');
  });
  $('[data-action=quick-start]').onclick=()=>{const i=nextExercise();if(i<0)return $('#error').textContent='Nothing else fits. Check the finish time or choose a lift manually.';startClock();train(i);dialog.classList.add('floor-mode','immersive');quickTracking=true;};
  $('[data-action=blocked-now]').onclick=blockedNow;

}
function blockedNow(){
  const list=session(),rows=[],where=clockId();
  list.forEach((e,i)=>{
    if(draftSets(state,e,week()).length||records(state,e.id,week()).current)return;
    const g=gymProfile(),preferred=prefs.rememberSwaps&&prefs.swapMemory?.[(prefs.gym||'default')+'-'+e.slot],kit=g?.kit||equipment;
    const alts=(e.choices||[]).map((name,j)=>({name,j})).filter(x=>x.name!==e.name&&!variationPaused(e,x.j)&&kit.includes(g?.types?.[x.name]||equipmentType(x.name))).sort((a,b)=>Number(b.j===preferred)-Number(a.j===preferred));
    rows.push({i,e,alts});
  });
  modal('Busy stations','<p>Tick unavailable lifts. Your preferred available alternative is selected first. Changes apply to this workout only. Started lifts stay untouched.</p>'+rows.map(({e,i,alts})=>'<div class="plan-item"><label class="checkbox"><input type="checkbox" name="busy" value="'+i+'">'+esc(e.name)+'</label><select aria-label="Replacement" name="swap'+i+'">'+alts.map(x=>'<option value="'+x.j+'">'+esc(x.name)+'</option>').join('')+'<option value="">Move to end</option></select></div>').join('')+submit('Apply today'),f=>{
    const selected=f.getAll('busy');
    if(!selected.length){dialog.close();return;}
    if(where!==clockId()||$('#rf-conflict')||!currentStorage([key,coachKey])||selected.some(i=>{
      const e=list[i],choice=f.get('swap'+i);
      return !e||session()[i]?.id!==e.id||draftSets(state,e,week()).length||records(state,e.id,week()).current||
        (choice!==''&&(!rows.find(r=>r.i===+i)?.alts.some(x=>x.j===+choice)||variationPaused(e,+choice)));
    }))return $('#error').textContent='Workout changed. Reopen busy stations to check available lifts.';
    const before=structuredClone(state),restore=swapUndo(),later=new Set(prefs.later?.[clockId()]||[]);
    for(const i of selected){
      const e=list[i],choice=f.get('swap'+i);
      if(choice==='')later.add(e.id);
      else{
        (state.swaps??={})[e.slot+'@'+week()]=+choice;
        if(prefs.rememberSwaps)(prefs.swapMemory??={})[(prefs.gym||'default')+'-'+e.slot]=+choice;
      }
    }
    (prefs.later??={})[clockId()]=[...later];storePrefs();save('Workout updated',before,restore);
  });
}
function liftConfig(i){
  const e=session()[i],c=prefs.fine?.[e.id]||{},tracked=records(state,e.id,week()).current||draftSets(state,e,week()).length;
  modal('Weight & machine','<h3>'+esc(e.name)+'</h3><label>Weight entry<select name="entry">'+['Standard','Per hand','Combined pair'].map((n,j)=>'<option value="'+j+'" '+(+prefs.pairEntry?.[e.id]===j?'selected':'')+'>'+n+'</option>').join('')+'</select></label><p>For matching dumbbells, combined input is divided by two. History, charts, progression and equipment settings always use kg per hand. Separate sides use their own weights.</p><label>Machine identifier<input name="machine" maxlength="48" value="'+esc(c.setup||'')+'" '+(tracked?'disabled':'')+'></label><label class="checkbox"><input type="checkbox" name="separate" '+(c.separate?'checked':'')+' '+(tracked?'disabled':'')+'>Separate targets by machine and gym</label><p>Machine changes apply before starting the lift. Reuse the same name next time.</p>'+submit('Save entry settings')+btn('precise:'+i,'Load rules and ceiling','secondary wide'),f=>{
    (prefs.pairEntry??={})[e.id]=+f.get('entry');
    if(!tracked)(prefs.fine??={})[e.id]={mode:'',loads:[],...c,setup:f.get('machine').trim(),separate:f.has('separate')};
    storePrefs();dialog.close();render();
  });
}
function machineMatches(e,r){
  const cfg=prefs.fine?.[e.id];
  if(!cfg?.separate)return !prefs.gymSpecific?.[e.id]||(r.gymId||'')===(prefs.gym||'');
  return (r.gymId||'')===(prefs.gym||'')&&(prefs.configByResult?.[detailId(r,r.week)]||'')===(cfg.setup||'');
}
function assistanceEntry(e){
  const w=week(),logged=state.history.find(r=>r.id===e.id&&r.week===w);
  return logged?logged.loadMode==='assisted':loadRule(e,w).mode==='assisted';
}
const pairFactor=e=>prefs.pairEntry?.[e.id]===2&&!assistanceEntry(e)?2:1;
function entryLoad(e,kg){
  if(kg==='')return '';
  const label=equipmentLabel(e,kg),factor=pairFactor(e);
  return label==null?displayLoad(kg*factor):round(label*factor);
}
function readLoad(e,v){
  const factor=pairFactor(e);
  if(factor===2&&prefs.pounds&&poundStack(gearFor(e))){
    const kg=loadInKg(+v/2,'lb');
    if(equipmentLabel(e,kg)===+v/2)return kg;
  }
  return round(inputLoad(+v)/factor);
}
const eachLabel=e=>pairFactor(e)===2?'Combined pair':prefs.pairEntry?.[e.id]===1?'Per hand':'Weight';
function checkReps(e,counts){
  return !counts.some(n=>n>Math.max(e.high*2,25))||confirm('Check '+Math.max(...counts)+' reps for '+e.name+'. Is this correct?');
}
function missChoice(){
  return '<details class="checklist"><summary>Why did I miss? · optional</summary><label>Reason<select name="reason"><option value="">No reason recorded</option>'+['Fatigue','Equipment unavailable','Technique','Load too heavy','Short on time','Other'].map(s=>'<option>'+s+'</option>').join('')+'</select></label><p>Training review shows the reason and a suggestion. Choose Repeat to hold the load.</p></details>';
}
function rememberMiss(e,f){
  if(f.get('reason')){(prefs.misses??={})[detailId(e)]=f.get('reason');storePrefs();}
}
let quickTracking=false;
function partnerTurn(e,done){
  const rows=localList('repflow.guest',[]),last=rows.filter(x=>x.id===e.id).at(-1);
  modal('Partner’s turn','<p class="kicker">Separate partner log</p><h3>'+esc(e.name)+'</h3><div class="fields"><label>'+unit()+number('guestkg',displayLoad(last?.kg??''),0,displayLoad(2000),.01)+'</label><label>Reps'+number('guestreps',last?.reps||e.low,0,999)+'</label></div>'+submit('Save partner set')+btn('pass-turn','Skip partner turn','secondary wide'),f=>{
    try{
      const guest=localList('repflow.guest',[]);
      guest.push({id:e.id,name:e.name,date:dateKey(),kg:inputLoad(+f.get('guestkg')),reps:+f.get('guestreps')});
      localStorage.setItem('repflow.guest',JSON.stringify(guest));done();
    }catch{$('#error').textContent='Partner log could not be saved.';}
  });
  $('[data-action=pass-turn]').onclick=done;
}
function setFloor(index,jump){
  if(prefs.floorMode||quickTracking)dialog.classList.add('floor-mode','immersive');
  if(prefs.swipe){
    let start;
    dialog.ontouchstart=ev=>{start=ev.touches.length===1&&!ev.target.closest('input,select,button,.saved-sets')?ev.touches[0]:null;};
    dialog.ontouchend=ev=>{
      if(!start||$('#privacy-screen')||$('#helper'))return;
      const end=ev.changedTouches[0],dx=end.clientX-start.clientX;
      if(Math.abs(dx)<100||Math.abs(end.clientY-start.clientY)>40)return;
      const list=session(),order=queueIndices(list).filter(i=>!records(state,list[i].id,week()).current);
      const next=order[order.indexOf(index)+(dx<0?1:-1)];if(next!=null)jump(list[next].id);
    };
  }
}
async function restDetails(){
  if(!prefs.restNotice||!notificationCapable()||Notification.permission!=='granted')return;
  const i=trackingLift?session().findIndex(e=>e.id===trackingLift.id):nextExercise(),e=session()[i];
  if(!e)return;
  const n=draftSets(state,e,week()).length,t=targetFor(e,records(state,e.id,week()).previous),p=t?.parts?.[n]||t;
  const text=lockSettings()?'Open Repflow to review the next set.':e.name+' · Set '+(n+1)+(p&&!p.manual?' · '+(p.side?methodLabel(p.side):weightText(p.kg)+' × '+p.reps):' · choose load');
  try{const reg=await navigator.serviceWorker.ready;await reg.showNotification('Repflow · rest complete',{body:text,tag:'repflow-rest',icon:'icon-192.png'});}catch{}
}
