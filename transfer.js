'use strict';

const trashKey='repflow.deleted.v1',entryKey='repflow.unsent.v1';
function localList(name,otherwise){
  try{return JSON.parse(localStorage.getItem(name))??otherwise;}catch{return otherwise;}
}
function recycleLift(r) {
  const rows=localList(trashKey,[]);
  try {localStorage.setItem(trashKey,JSON.stringify([{r,time:Date.now()},...rows].slice(0,40)));}catch{toast('Bin unavailable · use recovery snapshots');}
}
function recycleBin() {
  const list=localList(trashKey,[]);
  modal('Deleted lifts',`<p>The last 40 removed lifts stay here on this device. A matching lift or draft blocks restoration.</p>
    ${list.map(({r},i)=>`<div class="plan-item"><b>${esc(r.name)} · W${r.week} / D${r.day+1}</b><p>${dayOf(r)} · ${summary(r)}</p>${btn('undelete:'+i,'Restore','toolbtn')}</div>`).join('')||'<p>No deleted lifts.</p>'}
    ${list.length?btn('empty-bin','Empty bin','danger wide'):''}`);
  list.forEach(({r},i)=>$('[data-action="undelete:'+i+'"]').onclick=()=>{
    const key=detailId(r,r.week),same=x=>x.week===r.week&&(x.id===r.id||!r.id.includes('-a')&&!x.id.includes('-a')&&x.id.slice(0,5)===r.id.slice(0,5));
    if(state.history.some(same)||Object.keys(state.drafts||{}).some(k=>same({id:k.split('@')[0],week:+k.split('@')[1]})))return $('#error').textContent='A lift or saved set already exists in this slot.';
    const next=structuredClone(state);
    next.history.push(r);
    try {validate(next);localStorage.setItem(trashKey,JSON.stringify(list.filter((_,j)=>j!==i)));}
    catch{return $('#error').textContent='Cannot restore this lift. Check storage or use an earlier snapshot.';}
    state=next;save('Lift restored');
  });
  if(list.length)$('[data-action="empty-bin"]').onclick=()=>{if(confirm('Permanently empty the deleted lifts bin?')){localStorage.removeItem(trashKey);recycleBin();}};
}
function detectDuplicates(){
  const list=[],seen=new Map();
  for(const r of state.history){
    const k=[r.split,r.name.toLowerCase(),dayOf(r),r.weights.join('/'),r.reps.join('/')].join('|');
    if(seen.has(k))list.push([seen.get(k),r]);else seen.set(k,r);
  }
  modal('Duplicate check',`${duplicateSessions()}<p>Matching exercise, date, weight and reps in the same program. These may be intentional. Nothing is deleted automatically.</p>
  ${list.map(([a,b],i)=>`<div class="plan-item"><b>${esc(a.name)} · ${dayOf(a)}</b><p>${summary(a)}</p><div class="line">${[a,b].map((r,j)=>btn('duplicate:'+i+':'+j,'Review W'+r.week+' D'+(r.day+1),'toolbtn')).join('')}</div></div>`).join('')||'<p>No possible duplicates found.</p>'}`);
  list.forEach((pair,i)=>pair.forEach((r,j)=>$('[data-action="duplicate:'+i+':'+j+'"]').onclick=()=>editHistory(state.history.indexOf(r))));
}
const logEntryKey=(e,editing)=>'log-'+(pairFactor(e)===2?'pair-':'')+(prefs.pounds?'lb-':'')+detailId(e)+'-'+(editing?'edit':'new');
function restorableEntry(entries,id){
  const x=entries?.[id];
  return x?.data&&typeof x.data==='object'&&Date.now()-x.time<7*86400000?x:null;
}
function pendingInputs(e,index,entries){
  const saved=draftSets(state,e,week()).length;
  const live=liveEntryKey(e,saved),log=logEntryKey(e,false),edit=logEntryKey(e,true);
  if(!entries?.[live]&&!entries?.[log]&&!entries?.[edit])return [];
  const editing=!!records(state,e.id,week()).current;
  const links=[];
  function add(key,action,label){
    const entry=restorableEntry(entries,key);
    if(entry)links.push({key,time:entry.time,button:btn(action+':'+index,label,'toolbtn',label+' · '+e.name)});
  }
  if(!saved)add(editing?edit:log,'log',editing?'Resume edit':'Resume lift');
  if(!editing)add(live,'train','Resume set '+(saved+1));
  return links.sort((a,b)=>b.time-a.time);
}
function refreshPendingInputs(){
  if(page!=='workout')return;
  const entries=localList(entryKey,{});
  if(!Object.keys(entries).some(k=>/^(log|set)-/.test(k))){
    main.querySelectorAll('.pending-inputs').forEach(el=>el.remove());
    return;
  }
  const list=session();
  main.querySelectorAll('.lift[data-index]').forEach(row=>{
    const index=+row.dataset.index,e=list[index];
    const old=row.querySelector('.pending-inputs');
    const links=e?pendingInputs(e,index,entries):[];
    if(!links.length){old?.remove();return;}
    const keys=links.map(x=>x.key).join('|');
    if(old?.dataset.links===keys)return;
    const box=document.createElement('div');
    box.className='pending-inputs';
    box.dataset.links=keys;
    box.innerHTML='<small>Unsubmitted</small>'+links.map(x=>x.button).join('');
    if(old)old.replaceWith(box);else row.querySelector('.set-grid')?.before(box);
  });
}
function rememberForm(id) {
  const form=dialog.querySelector('form');
  form.dataset.unsent=id;
  const saved=restorableEntry(localList(entryKey,{}),id);
  const fields=[...form.elements].filter(el=>el.name&&!['file','hidden','password','submit'].includes(el.type));
  if(saved){
    for(const el of fields)if(Object.hasOwn(saved.data,el.name)) {
      if(el.type==='checkbox')el.checked=!!saved.data[el.name];else el.value=saved.data[el.name];
    }
    if(saved.vary!=null&&$('#vary')){$('#vary').checked=saved.vary;$('#vary').onchange?.(false);}
    if($('[name=method]')){$('[name=method]').onchange();if(saved.data.method)$('.set-extra').open=true;}
    const note=document.createElement('div');note.className='line resume-note';
    note.innerHTML='<span>Unsubmitted entry restored</span>'+btn('discard-entry','Clear','textbutton');
    note.querySelector('button').onclick=()=>{forgetForm();form.reset();$('#vary')?.onchange?.();$('[name=method]')?.onchange?.();note.remove();};
    form.prepend(note);
  }
  let stored=true;
  form.addEventListener('reset',()=>stored=true);
  form.addEventListener('input',()=>{
    const all=localList(entryKey,{}),data={};
    for(const el of fields)data[el.name]=el.type==='checkbox'?el.checked:el.value;
    all[id]={time:Date.now(),data,vary:$('#vary')?.checked};
    const entries=Object.entries(all).sort((a,b)=>b[1].time-a[1].time).slice(0,20);
    try{
      localStorage.setItem(entryKey,JSON.stringify(Object.fromEntries(entries)));
      stored=entries.some(([k])=>k===id);
    }catch{stored=false;}
  });
  return ()=>stored;
}
function forgetForm(){
  const id=dialog.querySelector('form')?.dataset.unsent;
  if(!id)return;
  const all=localList(entryKey,{});delete all[id];
  try{localStorage.setItem(entryKey,JSON.stringify(all));}catch{}
}
function encodeBytes(input){
  let text='';const bytes=new Uint8Array(input);
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
const decodeBytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
async function transferKey(password,salt) {
  const secret=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},secret,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function sealData(data,password) {
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await transferKey(password,salt);
  const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(data)));
  return JSON.stringify({format:'repflow-encrypted-1',salt:encodeBytes(salt),iv:encodeBytes(iv),payload:encodeBytes(payload)});
}
async function unseal(text,password){
  const file=JSON.parse(text);
  if(file.format!=='repflow-encrypted-1')throw Error();
  const iv=decodeBytes(file.iv),salt=decodeBytes(file.salt);
  if(iv.length!==12||salt.length!==16)throw Error();
  const key=await transferKey(password,salt);
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,decodeBytes(file.payload));
  return validateBundle(JSON.parse(new TextDecoder().decode(raw)));
}
function validateBundle(data) {
  const workouts=validate(data.workouts);
  const result={workouts,created:data.created};
  const ok=v=>{if(!v)throw Error('Invalid backup');};
  const iso=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&dateKey(localDay(d))===d;
  const num=n=>Number.isFinite(n)&&n>=0&&n<100000000;
  ok(iso(data.created));
  function checkTree(obj,depth=0){
    ok(depth<16);
    if(typeof obj==='number')ok(Number.isFinite(obj));
    if(!obj||typeof obj!=='object')return;
    for(const [k,v] of Object.entries(obj)){
      ok(!['__proto__','constructor','prototype'].includes(k)&&!/[<>"']/.test(k));
      if(typeof v==='string'&&/[<>"]/.test(v))ok(['name','ingredients','note','focus','firstName','item','notes','seats'].includes(k)||depth>0&&/^[36]-/.test(k));
      checkTree(v,depth+1);
    }
  }
  if(data.measurements){
    ok(Array.isArray(data.measurements));
    for(const x of data.measurements)ok(iso(x.date)&&Array.isArray(x.values)&&x.values.length===4&&x.values.every(v=>v===null||num(v)));
    result.measurements=data.measurements;
  }
  if(data.nutrition){
    const f=data.nutrition;checkTree(f);
    ok(Array.isArray(f.meals)&&Array.isArray(f.shopping)&&f.targets&&typeof f.days==='object');
    function validMeal(m){ok(typeof m.name==='string'&&num(m.qty)&&num(m.protein)&&num(m.kcal));}
    for(const [d,x] of Object.entries(f.days)){ok(iso(d)&&num(x.water)&&Array.isArray(x.items));x.items.forEach(validMeal);}
    f.meals.forEach(validMeal);
    for(const p of f.prices||[])ok(typeof p.name==='string'&&typeof p.shop==='string'&&iso(p.date)&&num(p.rand)&&num(p.qty)&&p.qty>0);
    for(const c of f.combos||[]){ok(typeof c.name==='string'&&Array.isArray(c.items));c.items.forEach(validMeal);}
    for(const [d,items] of Object.entries(f.prepSchedule||{}))ok(iso(d)&&Array.isArray(items)&&items.every(x=>typeof x.name==='string'&&num(x.qty)));
    result.nutrition=f;
  }
  if(data.settings){
    const x=data.settings;checkTree(x);
    ok(Array.isArray(x.profiles)&&x.dates&&x.limits&&x.notes&&x.profiles.every(g=>/^\d+$/.test(g.key)&&g.gear));
    for(const plan of Object.values(x.dates))ok(iso(plan.date)&&num(plan.w)&&num(plan.d)&&/^\d\d:\d\d$/.test(plan.time));
    for(const [d,m] of Object.entries(x.healthDays||{})){
      ok(iso(d)&&m&&typeof m==='object');
      for(const [k,v] of Object.entries(m))ok(Object.hasOwn(healthMetrics,k)&&num(v)&&v<=healthMetrics[k][1]);
    }
    if(x.rfWidgets)ok(Array.isArray(x.rfWidgets)&&x.rfWidgets.every(n=>Number.isInteger(n)&&n>=0&&n<=5));
    if(x.leaveBy)for(const t of Object.values(x.leaveBy))if(t)ok(iso(t.day)&&Number.isSafeInteger(t.end)&&t.end>=0);
    if(x.pairEntry)for(const mode of Object.values(x.pairEntry))ok([0,1,2].includes(mode));
    if(x.pins)ok(Array.isArray(x.pins)&&x.pins.every(t=>typeof t==='string'));
    if(x.nav)ok(Array.isArray(x.nav)&&x.nav.every(t=>typeof t==='string'));
    for(const cfg of Object.values(x.fine||{})){
      ok(['','top','sides'].includes(cfg.mode)&&Array.isArray(cfg.loads)&&cfg.loads.every(n=>num(n)&&n<=2000));
      ok((cfg.max==null||num(cfg.max)&&cfg.max<=2000)&&(!cfg.mode||cfg.mode!=='top'||num(cfg.cut)&&cfg.cut>=1&&cfg.cut<=60));
    }
    for(const t of Object.values(x.overrides||{}))ok(num(t.kg)&&t.kg<=2000&&Number.isInteger(t.reps)&&t.reps>0&&t.reps<=999);
    for(const a of Object.values(x.credits||{}))ok(Array.isArray(a)&&a.every(n=>num(n)&&n<=100));
    result.settings=x;
  }
  return result;
}
function transferCentre(){
  modal('Backup & phone transfer',`<p id="usage">Checking storage…</p>
    ${btn('seal','Create encrypted backup','primary wide')}
    ${btn('unseal','Check or restore encrypted file','secondary wide')}
    ${btn('migration','Phone migration checklist','secondary wide')}${btn('daily-copies','Daily copies','secondary wide')}${btn('verify-json','Verify workout JSON','secondary wide')}${btn('duplicates','Check duplicate workouts','secondary wide')}
    ${btn('trash','Deleted lifts','secondary wide')}
    <p class="hint">Move the file privately to your new phone. Open Repflow there, verify the file here, then restore. Check your history before clearing the old device. Connect cloud backup separately. Photos, illustrations, PINs, unfinished form fields and account tokens stay behind.</p>`);
  navigator.storage?.estimate?.().then(info=>{
    if($('#usage'))$('#usage').textContent='Site storage · '+round(info.usage/1048576)+' MB of approximately '+round(info.quota/1048576)+' MB available to this site.';
  }).catch(()=>{});
  if(!navigator.storage?.estimate)$('#usage').textContent='Browser storage estimate unavailable.';
}
function encryptedFile(restore) {
  if(!crypto.subtle)return modal('Encryption unavailable','<p>Open Repflow in a secure browser.</p>');
  modal(restore?'Verify encrypted file':'Encrypted backup',`${restore?'<label>Repflow file<input type="file" name="bundle" required></label>':`<p>Includes both workout programs and saved sets. Choose any additional private records.</p>
    ${[['nutrition','Food, sleep, check-ins and pantry'],['measurements','Body measurements'],['settings','Coaching, health readings, activity, notes, appearance and library']].map(([k,t])=>`<label class="checkbox"><input type="checkbox" name="${k}">${t}</label>`).join('')}`}
    <label>Passphrase<input type="password" name="secret" required autocomplete="off" minlength="12"></label>
    ${restore?'':'<label>Repeat passphrase<input type="password" name="again" required autocomplete="off"></label><p>Use at least 12 characters. Save the passphrase separately. It cannot be recovered.</p>'}
    ${submit(restore?'Verify without restoring':'Encrypt and download')}`,async data=>{
    const secret=data.get('secret'),form=dialog.querySelector('form'),button=form.querySelector('[type=submit]');
    if(!restore&&data.get('again')!==secret)return $('#error').textContent='Passphrases do not match.';
    button.disabled=true;
    try{
      if(!restore){
        const pack={workouts:validate(state),created:dateKey()};
        if(data.has('nutrition'))pack.nutrition=food;
        if(data.has('measurements'))pack.measurements=await journalStore('measurements','getAll');
        if(data.has('settings')){
          pack.settings=structuredClone(prefs);
          if(pack.settings.phoneHealth)delete pack.settings.phoneHealth.link;
        }
        const sealed=await sealData(pack,secret);
        await unseal(sealed,secret);
        if(!form.isConnected||!dialog.open)return;
        downloadBlob(new Blob([sealed],{type:'application/octet-stream'}),'repflow-'+dateKey()+'.rfbackup');prefs.lastExport=dateKey();storePrefs();
        if(pack.nutrition&&pack.settings&&pack.measurements)localStorage.setItem('repflow.archive',JSON.stringify({date:dateKey(),step:Math.floor(state.history.length/25)}));
        dialog.close();toast('Encrypted file verified and downloaded');
      }else{
        if(data.get('bundle').size>20000000)throw Error();const restored=await unseal(await data.get('bundle').text(),secret);
        if(!form.isConnected||!dialog.open)return;
        const categories=[restored.settings?'device settings':'',restored.nutrition?'nutrition':'',restored.measurements?'measurements':''].filter(Boolean);
        modal('Integrity check passed',`${historyDiff(restored.workouts,restored)}${selectiveButton(restored.workouts)}
          <p>Restoring replaces both workout programs${categories.length?' and '+categories.join(', '):''}. An active cloud connection will back up the restored workouts. Export your current records first to keep a separate copy.</p>
          <label class="checkbox"><input type="checkbox" required> Replace these records on this device</label>${submit('Restore verified file')}${btn('close','Close without restoring','secondary wide')}`,()=>restoreBundle(restored));bindSelective(restored.workouts);
      }
    }catch{if(form.isConnected)$('#error').textContent=restore?'Unable to verify. Check the file and passphrase. No records changed.':'Could not verify the export. Check storage and selected data.';}
    finally{button.disabled=false;}
  });
}
async function restoreBundle(data) {
  if(!allowReplace(data.workouts,data))return;
  const entries=[[key,data.workouts],[coachKey,data.settings],[foodKey,data.nutrition]].filter(([,v])=>v);
  await deviceQueue;
  if(!currentStorage(entries.map(([k])=>k)))return;
  const before=entries.map(([k])=>[k,localStorage.getItem(k)]);
  let written=false;
  try{
    const db=data.measurements?await openJournalDB():null;
    const measures=await Promise.all((data.measurements||[]).map(x=>shieldActive()?wrapJournal('measurements',x.date,x):x));
    transactionalWrite(await encodeEntries(entries.map(([k,value])=>[k,JSON.stringify(value)])));written=true;
    if(db)await new Promise((resolve,reject)=>{
      const tx=db.transaction('measurements','readwrite'),store=tx.objectStore('measurements');
      tx.oncomplete=resolve;tx.onabort=reject;
      store.clear();data.measurements.forEach((x,i)=>store.put(measures[i],x.date));
    });
  }catch{
    if(written)transactionalWrite(before);
    $('#error').textContent='Unable to restore. Check available storage.';return;
  }
  securityEvent('Encrypted archive restored');archiveWorkouts(before[0][1],JSON.stringify(data.workouts));stopClock();localStorage.removeItem(entryKey);
  state=data.workouts;storageOK=true;
  for(const [dest,source] of [[prefs,data.settings],[food,data.nutrition]])if(source){
    for(const k of Object.keys(dest))delete dest[k];
    Object.assign(dest,source);
  }
  filter='';viewedWeek=0;page='workout';save('Verified backup restored');refreshMass();
}
