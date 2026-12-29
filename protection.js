'use strict';

let recoveryDB,recoveryQueue=Promise.resolve(),recoveryProblem=false;
function recoveryStore(work,write=false) {
  recoveryDB??=new Promise((resolve,reject)=>{
    const req=indexedDB.open('repflow.recovery.v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('versions',{autoIncrement:true});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  return recoveryDB.then(db=>new Promise((resolve,reject)=>{
    const tx=db.transaction('versions',write?'readwrite':'readonly');
    const req=work(tx.objectStore('versions'));
    tx.oncomplete=()=>resolve(req?.result);
    tx.onabort=()=>reject(tx.error);
  }));
}
function archiveWorkouts(before,after) {
  if(!before||before===after)return;
  try {
    const prior=JSON.parse(before),next=JSON.parse(after);
    const omitNav=x=>JSON.stringify({...x,positions:null,split:null,times:null});
    if(omitNav(prior)===omitNav(next))return;
    const snapshot={time:Date.now(),workouts:validate(prior)};
    recoveryQueue=recoveryQueue.then(()=>recoveryStore(store=>{
      store.add(snapshot);
      const keys=store.getAllKeys();
      keys.onsuccess=()=>keys.result.slice(0,-12).forEach(k=>store.delete(k));
    },true)).then(()=>{recoveryProblem=false;}).catch(()=>{recoveryProblem=true;});
  } catch {recoveryProblem=true;}
}
async function recoveryList() {
  try {
    await recoveryQueue;
    const items=(await recoveryStore(store=>store.getAll())).reverse();
    modal('Recovery snapshots',`<p>Up to 12 previous workout versions on this device. Each shows the log before a change. Clearing site data removes all copies.</p>
    ${recoveryProblem?'<p class="warning">A recent copy could not be saved.</p>':''}
    ${items.map(({time,workouts:w},i)=>btn('recover:'+i,esc(new Date(time).toLocaleString('en-GB'))+' · '+w.history.length+' lifts · '+Object.keys(w.drafts||{}).length+' drafts','secondary wide')).join('')||'<p>No previous versions yet.</p>'}`);
    items.forEach(({workouts:w},i)=>$('[data-action="recover:'+i+'"]').onclick=()=>{
      modal('Restore saved workouts?',`${historyDiff(w)}${selectiveButton(w)}<p>Replace ${state.history.length} lifts with ${w.history.length} lifts from this version? This affects both programs. A connected cloud backup will receive the restored version.</p>
        <p class="hint">Latest entries in this copy</p>${w.history.slice(-4).map(r=>'<p>'+esc(r.name)+' · W'+r.week+' · '+summary(r)+'</p>').join('')}
        ${submit('Confirm restore')}${btn('recovery','Cancel','secondary wide')}`,()=>{
          const previous=structuredClone(state);
          if(!allowReplace(w))return;stopClock();state=validate(w);storageOK=true;viewedWeek=0;filter='';page='workout';save('Workouts restored',previous);
        });bindSelective(w);
    });
  } catch {modal('Recovery unavailable','<p>Browser storage unavailable. Export your log under Settings.</p>');}
}
function downloadBlob(blob,name) {
  const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function csvExport() {
  const rows=[['Date','Program days','Week','Day','Exercise','Muscle','Set','Kg','Reps','Rating','Final set RIR','Repeat','Set type','Left kg','Left reps','Right kg','Right reps','Load basis','Rest before (seconds)']];
  for(const r of state.history)r.weights.forEach((kg,i)=>{
    const m=r.methods?.[i],basis=m?.kind==='skip'?'':r.loadMode==='assisted'?'assistance':m?.kind==='sides'?'separate sides':r.perHand?'per hand':'';
    rows.push([dayOf(r),r.split,r.week,r.day+1,r.name,muscles[r.muscle],i+1,kg,r.reps[i],r.rating||'',i===r.weights.length-1?r.rir??'':'',r.hold?'Yes':'No',
      m?.kind||'standard',...['left','lr','right','rr'].map(f=>m?.[f]??''),basis,r.restBefore?.[i]??'']);
  });
  const cell=x=>{
    let s=String(x);
    if(/^[\s\uFEFF]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  downloadBlob(new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'repflow-'+dateKey()+'.csv');
}
function editHistory(i) {
  const r=state.history[i];if(!r)return;
  modal('Edit history',`<p>${esc(r.name)} · Week ${r.week} · Day ${r.day+1}</p>
    ${r.loadMode?'<p class="tip">Enter assistance weight.</p>':r.perHand?'<p class="tip">Enter the weight of one dumbbell per hand.</p>':''}
    <label>Training date<input name="date" type="date" value="${dayOf(r)}" max="${dateKey()}" required></label>
    ${r.weights.map((kg,j)=>`<div class="line edit-set"><b>Set ${j+1}</b><label>${unit()}${number('kg'+j,displayLoad(kg),0,displayLoad(2000),.01)}</label><label>Reps${number('n'+j,r.reps[j],0,999)}</label></div>`).join('')}
    ${editSpecial(r)}${rirControl(r.rir)}<label>Rating<select name="rating"><option value="">Unrated</option>${ratings.map(x=>'<option '+(r.rating===x?'selected':'')+'>'+x+'</option>').join('')}</select></label>
    <label class="checkbox"><input name="hold" type="checkbox" ${r.hold?'checked':''}> Repeat this effort</label>
    <p>Changing a past result recalculates future targets and records.</p>${submit('Update history')}${btn('history-delete','Move lift to bin','danger wide')}`,data=>{
      const before=structuredClone(state);
      if(r!==state.history[i])return;
      if(dayOf(r)!==data.get('date')) r.time=Math.min(Date.now(),localDay(data.get('date')).getTime());
      r.weights=r.weights.map((_,j)=>inputLoad(+data.get('kg'+j)));r.reps=r.reps.map((_,j)=>+data.get('n'+j));
      updateMethods(r,data);r.hold=data.has('hold');
      if(data.get('rating'))r.rating=data.get('rating');else delete r.rating;
      if(data.get('rir'))r.rir=+data.get('rir');else delete r.rir;
      forgetForm();save('History updated',before);
    });
  rememberForm('history-'+(prefs.pounds?'lb-':'')+detailId(r,r.week));
  $('[data-action="history-delete"]').onclick=()=>modal('Move to deleted lifts?',`<p>${esc(r.name)} · Week ${r.week}. Future targets will recalculate.</p>${submit('Confirm removal')}`,()=>{
    const before=structuredClone(state);recycleLift(r);state.history=state.history.filter(x=>x!==r);
    if(state.short)delete state.short[r.split+'-'+r.day+'@'+r.week];
    save('Lift moved to bin',before);
  });
}
const lockKey='repflow.screen.v1';
function lockSettings() {
  try {return JSON.parse(localStorage.getItem(lockKey));}catch{return null;}
}
async function pinDigest(value,salt) {
  const enc=new TextEncoder();
  const base=await crypto.subtle.importKey('raw',enc.encode(value),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:600000},base,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
const randomHex=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
const pinInput='<input name="pin" type="password" autocomplete="off" inputmode="numeric" required pattern="[0-9]{6,12}" minlength="6" maxlength="12">';
function setupPrivacy() {
  const existing=lockSettings();
  if(existing) return modal('Privacy lock',`<p>Lock when reopening Repflow or switching apps.</p>${btn('lock-now','Lock now','primary wide')}<label>Current PIN${pinInput}</label>${submit('Disable privacy lock')}`,async data=>{
    if(!await tryPin(existing,data.get('pin'),false,$('#error'))||$('#privacy-screen'))return;
    localStorage.removeItem(lockKey);dialog.close();toast('Privacy lock removed');
  });
  if(!crypto.subtle)return modal('Privacy lock','<p>Open Repflow in a secure browser to enable a PIN.</p>');
  modal('Privacy lock',`<p>Hide Repflow when you switch apps or reopen it. This is a screen lock only. Device data and exported files remain readable outside the app.</p>
    <label>New PIN · 6–12 digits${pinInput}</label><label>Repeat PIN${pinInput.replace('name="pin"','name="confirm"')}</label>${submit('Create recovery code')}`,async data=>{
    if(data.get('pin')!==data.get('confirm'))return $('#error').textContent='PINs do not match.';
    const salt=randomHex(),code=randomHex();
    const [digest,recovery]=await Promise.all([pinDigest(data.get('pin'),salt),pinDigest(code,salt)]);
    if(!dialog.open||!$('[name="confirm"]'))return;
    modal('Save your recovery code',`<p>Keep this one-time display somewhere safe, separate from Repflow. Without your PIN or code you can lose access to local records.</p><p class="tip recovery-code">${code}</p>
      <label class="checkbox"><input type="checkbox" required> I saved the code</label>${submit('Enable lock')}`,()=>{
      try {localStorage.setItem(lockKey,JSON.stringify({salt,digest,recovery}));dialog.close();toast('Privacy lock enabled');}
      catch {$('#error').textContent='Unable to store your lock.';}
    });
  });
}
function lockScreen() {
  const entry=lockSettings();
  if(!entry||$('#privacy-screen'))return;securityEvent('App locked');
  window.repflowCloud?.pausePersonal();clearSensitiveForm();document.documentElement.classList.add('private');
  const cover=document.createElement('dialog');cover.id='privacy-screen';
  cover.innerHTML=`<h2>Repflow is locked</h2><form><label>PIN${pinInput}</label>${submit('Unlock')}<button type="button" class="textbutton wide">Use recovery code</button><p role="alert"></p></form>`;
  document.body.append(cover);cover.oncancel=event=>event.preventDefault();cover.showModal();
  const input=cover.querySelector('input'),alert=cover.querySelector('p');let recovery=false,pending=false;
  cover.querySelector('[type=button]').onclick=()=>{
    recovery=!recovery;input.value='';input.inputMode=recovery?'text':'numeric';input.maxLength=recovery?32:12;
    input.pattern=recovery?'[0-9a-f]{32}':'[0-9]{6,12}';
    input.previousSibling.textContent=recovery?'Recovery code · disables lock':'PIN';
    cover.querySelector('[type=button]').textContent=recovery?'Use PIN':'Use recovery code';
  };
  addDeviceUnlock(cover,entry);
  cover.querySelector('form').onsubmit=async event=>{
    event.preventDefault();if(pending)return;
    pending=true;
    const recover=recovery;
    const valid=await tryPin(entry,input.value,recover,alert);
    input.value='';
    if(valid && !document.hidden) {
      securityEvent(recover?'Recovery code used':'Unlocked with PIN');
      if(recover)localStorage.removeItem(lockKey);
      cover.close();cover.remove();document.documentElement.classList.remove('private');receiveHealth();resumeScreen();
    } else {setTimeout(()=>pending=false,1000);}
  };
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)lockScreen();});
window.addEventListener('pagehide',lockScreen);
window.addEventListener('storage',ev=>{if(ev.key===lockKey){if(ev.newValue)lockScreen();else{$('#privacy-screen')?.remove();document.documentElement.classList.remove('private');}}});
const releaseKey='repflow.release.plus.5';
function acknowledgeRelease(){
  try{localStorage.setItem(releaseKey,'seen');}catch{}
  $('#release-note')?.remove();
}
function displayRelease(){
  try {
    if(!priorInstall||localStorage.getItem(releaseKey)||page!=='workout')return;
    $('.work').insertAdjacentHTML('afterbegin','<div class="line" id="release-note">'+btn('release',icon('zap',15)+'Repflow updated · What’s new','textbutton')+btn('dismiss-release',icon('x',15),'icon','Dismiss update')+'</div>');
  }catch{}
}
function releaseNotes() {
  modal('What’s new',`<h3>Find a lift mid-workout</h3>
    <p>Open More → Lifts to find a draft, a logged lift or a station you left for later. During set tracking, tap Switch lift to change stations.</p>
    <div class="feature-grid">${btn('find-lift','Find a lift','toolbtn')+btn('compare-sets','Compare sets','toolbtn')}</div>
    <h3>Missed a rep?</h3>
    <p>Tap Missed, choose the set and enter your reps. Blank weights fill from the target. Hit it checks for an unfinished entry first.</p>
    <p>Want smaller increases? Gradual moves one set at a time to a heavier weight. The handbook stays the default.</p>
    ${btn('progression-list','Review progression by lift','secondary wide')}
    <h3 class="spaced">Plan accessories</h3>
    <p>Start an accessory now or next week. Review its starting weight, reuse a group or bring back a retired lift.</p>
    <div class="feature-grid">${btn('upcoming-accessories','Upcoming accessories','toolbtn')+btn('past-accessories','Past accessories','toolbtn')+btn('accessory-groups','Accessory groups','toolbtn')+btn('timed-home','Timed exercises','toolbtn')}</div>
    <h3>Check your training days</h3>
    <p>Review sleep and steps alongside your workouts. Recovery comparisons leave your lifting targets unchanged.</p>
    <div class="feature-grid">${btn('recovery-calendar','Recovery calendar','toolbtn')+btn('compare-days','Compare days','toolbtn')}</div>
    <h3>Repflow Health 4.1</h3>
    <p>You can now copy the pairing key in the Android helper and paste it here during setup.</p>
    <p>Pair the Android helper once to refresh Samsung readings on launch. Add the Repflow Sync shortcut and use it for workouts. Daily background snapshots are optional.</p>
    ${btn('health-import','Set up Samsung Health','secondary wide')}
    <h3>Set up your phone</h3>
    <p>Choose a simpler screen, adjust gym controls or preview a backup before restoring it.</p>
    <div class="feature-grid">${btn('screen-layout','Choose layout','toolbtn')+btn('gym-desk','In the gym','toolbtn')+btn('verify-json','Check workout backup','toolbtn')+(window.repflowAppStatus?btn('app-status','Updates &amp; offline files','toolbtn'):btn('hub','Find a tool','toolbtn'))}</div>
    <details class="checklist"><summary>Earlier updates</summary>
    <h3>Compare and correct your sets</h3>
    <p>See the same set from your last session as you lift. Tap Edit under Saved sets to fix an earlier entry without undoing later sets. Turn on measured rest under In the gym.</p>
    <h3>Training companion</h3><p>Open More for training reviews, seven-day meal plans, a partner log and recovery reports. Use Settings → Security &amp; backups → Privacy for optional local encryption, device unlock and backup tests. Update the Android helper separately for device verification.</p><h3>Sets &amp; targets</h3><p>Open a lift’s set table for quick corrections and load options. More adds local coaching, muscle planning, food costs and progress tools. Settings → Security shows exactly what is backed up.</p><h3>Repflow Health 3</h3><p>Update the optional Android helper for encrypted transfers and extra readings. Enter the code on the phone before reviewing.</p><h3>Today &amp; Samsung Health</h3><p>Open More for your daily briefing, workout setup, performance, shopping and Samsung Health. The optional Android helper reads steps and sleep on request. Choose your own home layout and enable new gym controls separately.</p><h3>Training tools</h3><p>Open More for gym controls, calendar, cardio, meals and your journey. Tap ⋮ on a lift to edit future sets, pause it or select a progression rule. Accessories can also move or share progress across days.</p><p>Custom programs stay separate. Use encrypted transfer with settings and nutrition to save personal tools. Profile pictures stay on this device.</p><h3>Training studio</h3><p>Open Insights for coaching reviews, training analysis and transformation reports. Use Program to customise blocks and gym equipment. Choose set types during a workout.</p>
    <p>Nutrition now includes South African products, recipes, barcode lookup and pantry tools. Settings adds appearance controls, encrypted transfers and a deleted lifts bin.</p>
    <h3>Workout</h3><p>Daily check-ins, reordering, quick rep corrections, smart rest, reps in reserve and return mode. Try one-handed mode under Coaching & equipment.</p>
    <h3>Insights</h3><p>Trends, monthly reports, goal forecasts, milestones, personal records and photo comparisons.</p>
    <h3>Nutrition</h3><p>Personal targets, meals, shopping lists, weight, sleep and water.</p>
    <h3>Settings</h3><p>Recovery snapshots, privacy lock and CSV downloads. Use Progress to edit older lifts.</p>
    </details>${btn('close','Got it','primary wide')}`);
}
function backupHealth() {
  const info=window.repflowCloud?.health?.();
  return `<div class="backup-health"><b>Backup health</b><p data-health>${esc(info||'On this device only')}</p>
    <p class="hint">Local recovery · ${recoveryProblem?'Check storage':'up to 12 previous workout versions'}</p></div>`;
}
