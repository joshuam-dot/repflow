'use strict';
// The daily copy is the latest saved training state on each active day. Edits also have 12 separate undo snapshots.
let dailyQueue=Promise.resolve(),dailyProblem=false,lastDaily='',dailyDB;
function dailyDBOpen(){
  return dailyDB??=new Promise((resolve,reject)=>{
    const r=indexedDB.open('repflow.daily.copies',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('copies');
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
}
async function dailyStore(write,work){
  const db=await dailyDBOpen();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('copies',write?'readwrite':'readonly'),req=work(tx.objectStore('copies'));
    tx.oncomplete=()=>resolve(req?.result);tx.onabort=()=>reject(tx.error);
  });
}
function dailyCopy(){
  if(!storageOK||!window.indexedDB)return;
  const d=dateKey(),raw=localList(key,null);if(!raw)return;
  const signature=d+JSON.stringify({...raw,split:0,positions:null,times:null});
  if(signature===lastDaily)return;
  lastDaily=signature;
  dailyQueue=dailyQueue.then(()=>dailyStore(true,s=>{
    s.put(validate(raw),d);
    const keys=s.getAllKeys();keys.onsuccess=()=>keys.result.slice(0,-14).forEach(k=>s.delete(k));
  })).then(()=>{dailyProblem=false;}).catch(()=>{dailyProblem=true;lastDaily='';});
}
function historyDiff(incoming){
  const left=validate(state),right=validate(incoming),diff=[];
  const id=x=>detailId(x,x.week);
  const old=new Map(left.history.map(x=>[id(x),x])),freshRows=new Map(right.history.map(x=>[id(x),x]));
  let added=0,changed=0,removed=0;
  for(const k of new Set([...old.keys(),...freshRows.keys()])){
    const a=old.get(k),b=freshRows.get(k),x=a||b;
    if(JSON.stringify(a)===JSON.stringify(b))continue;
    if(!a)added++;else if(!b)removed++;else changed++;
    diff.push('<p>'+x.split+'d W'+x.week+' D'+(x.day+1)+' · '+esc(x.name)+'<br>'+(a?dayOf(a)+' · '+summary(a):'New')+' → '+(b?dayOf(b)+' · '+summary(b):'Removed')+'</p>');
  }
  const extra=[['drafts','unfinished sets'],['times','timers'],['accessories','accessories'],['routines','custom programs'],['revisions','prescriptions'],['steps','weight increments'],['choices','variations'],['goals','goals'],['links','shared targets'],['swaps','swaps'],['short','short sessions'],['seeds','starting loads'],['pairs','supersets'],['positions','week and day'],['split','active split'],['pendingMethods','set details'],['draftRest','unfinished rest data']].filter(([k])=>JSON.stringify(left[k])!==JSON.stringify(right[k])).map(x=>x[1]);
  if(JSON.stringify(left.accessoryGroups||[])!==JSON.stringify(right.accessoryGroups||[]))extra.push('accessory groups');
  if(JSON.stringify(left.timedExercises||[])!==JSON.stringify(right.timedExercises||[]))extra.push('timed exercises');
  return '<div class="plan-item"><b>Full restore · '+added+' added · '+changed+' changed · '+removed+' removed</b><p>Other changes · '+(extra.join(', ')||'none')+'</p>'+(diff.length?'<details><summary>Review individual lifts</summary>'+diff.join('')+'</details>':'')+'</div>';
}
function sessionGroups(history){
  const groups=new Map();
  for(const r of history){
    const k=r.split+'-'+r.day+'@'+r.week;
    if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);
  }
  return [...groups.values()].sort((a,b)=>b[0].time-a[0].time);
}
function duplicateSessions(){
  const seen=new Map(),duplicates=[];
  for(const list of sessionGroups(state.history)){
    if(list.length<2)continue;
    const label=list.map(x=>[dayOf(x),x.name.toLowerCase(),x.weights,x.reps].join('/')).sort().join('|');
    const r=list[0];if(seen.has(label))duplicates.push('<p>'+dayOf(r)+' · '+list.length+' matching lifts · '+seen.get(label)+' and '+r.split+'d W'+r.week+' D'+(r.day+1)+'</p>');
    seen.set(label,r.split+'d W'+r.week+' D'+(r.day+1));
  }
  return '<h3>Matching sessions</h3>'+(duplicates.join('')||'<p>No identical multi-lift sessions.</p>');
}
function selectiveButton(incoming){
  if(!incoming.history.length)return '';
  return btn('partial-restore','Review a single workout','secondary wide');
}
function bindSelective(incoming){
  const b=$('#dialog [data-action=partial-restore]');if(b)b.onclick=()=>selectWorkout(incoming);
}
function selectWorkout(incoming){
  const groups=sessionGroups(incoming.history);
  modal('Select one workout','<p>Choose a session to merge. Unrelated logs, unselected lifts and your current program settings stay in place.</p>'+groups.map((list,i)=>{
    const r=list[0];return btn('restore-day:'+i,dayOf(r)+' · '+r.split+'d W'+r.week+' D'+(r.day+1)+' · '+list.length+' lifts','secondary wide');
  }).join(''));
  groups.forEach((list,i)=>$('[data-action="restore-day:'+i+'"]').onclick=()=>{
    const choices=list.map(r=>{
      const key=detailId(r,r.week);
      const exists=state.history.find(x=>detailId(x,x.week)===key);
      const match=workout({...state,split:r.split},r.day,r.week).find(x=>x.id===r.id&&x.name===r.name);
      const reason=state.drafts?.[key]?'Saved sets in progress':!match?'Different plan or retired exercise':'';
      return {r,exists,reason};
    });
    modal('Review workout',choices.map(({r,exists,reason},j)=>'<label class="checkbox"><input name="pick" value="'+j+'" type="checkbox" '+(reason?'disabled':exists?'':'checked')+'>'+esc(r.name)+' · '+summary(r)+'</label><p>'+(reason|| (exists?'Replaces '+summary(exists):'New result'))+'</p>').join('')+'<p>Only checked lifts change. Your connected workout backup will receive these results.</p>'+submit('Restore selected results'),data=>{
      const next=structuredClone(state),picks=data.getAll('pick');
      if(!picks.length)return $('#error').textContent='Select at least one lift.';
      for(const i of picks){
        const {r,reason}=choices[i];if(reason)continue;
        next.history=next.history.filter(x=>x.id!==r.id||x.week!==r.week).concat(r);
      }
      const before=state;state=validate(next);save('Selected lifts restored',before);
    });
  });
}
async function dailyCopies(){
  try{
    await dailyQueue;
    const dates=(await dailyStore(false,s=>s.getAllKeys())).reverse();
    modal('Daily training copies','<p>Latest workout data from each of the past 14 active days on this device. Clearing site data removes these copies. Export a separate backup.</p>'+dates.map((d,i)=>btn('daily-choice:'+i,esc(d),'secondary wide')).join('')+(dates.length?'':'<p>No saved dates yet.</p>'));
    dates.forEach((d,i)=>$('[data-action="daily-choice:'+i+'"]').onclick=async()=>{
      const incoming=validate(await dailyStore(false,s=>s.get(d)));
      modal('Review '+d,historyDiff(incoming)+selectiveButton(incoming)+'<p>Full restore replaces all strength programs and updates any connected workout backup.</p>'+submit('Replace workouts with this copy'),()=>{
        if(!confirm('Replace all workouts?'))return;
        if(!allowReplace(incoming))return;const before=state;stopClock();state=incoming;page='workout';save('Daily copy restored',before);
      });
      bindSelective(incoming);
    });
  }catch{modal('Daily copies','<p>Daily storage unavailable. Make a manual export.</p>');}
}
function migrationChecklist(){
  const items=['Export an encrypted file with the categories you want','Save photos separately and keep the passphrase safe','Verify the file here without restoring it','Open Repflow on the new phone and review differences','Restore and check a recent workout plus accessories','Reconnect optional cloud backup after checking the new phone'];
  modal('Phone migration','<p>Keep the old phone intact until the new log and offline mode both work.</p>'+items.map((label,i)=>'<label class="checkbox"><input type="checkbox" data-migrate="'+i+'" '+(prefs.migration?.[i]?'checked':'')+'>'+label+'</label>').join('')+btn('seal','Encrypted export','secondary wide')+btn('unseal','Verify encrypted file','secondary wide')+btn('settings','Check workout JSON in Settings','textbutton wide'));
  dialog.querySelectorAll('[data-migrate]').forEach(box=>box.onchange=()=>{(prefs.migration??={})[box.dataset.migrate]=box.checked;storePrefs();});
}
function verifyWorkoutFile(){
  modal('Verify a workout backup','<p>Choose Repflow JSON to check its structure and preview changes. Verification alone leaves your log unchanged.</p><input name="json" type="file" accept=".json,application/json" required>'+submit('Verify file'),async data=>{
    try{
      const x=validate(JSON.parse(await data.get('json').text()));
      modal('Workout file verified',historyDiff(x)+selectiveButton(x)+btn('close','Close without restoring','secondary wide'));
      bindSelective(x);
    }catch{$('#error').textContent='Invalid Repflow workout JSON.';}
  });
}
