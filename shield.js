'use strict';
// Encryption is device-bound. The browser can use this key, but cannot export it.
const shieldFlag='repflow.shield.v1',auditKey='repflow.security.events';
let deviceKey,deviceQueue=Promise.resolve(),devicePending=0,localError=false;
const encryptedPrefix='rf-local-v1.';
const rawValue=k=>{try{return localStorage.getItem(k);}catch{return null;}};
const observed=new Map([coachKey,foodKey,'repflow.v1'].map(k=>[k,rawValue(k)]));
const shieldActive=()=>rawValue(shieldFlag)==='on';
function securityEvent(event){
  try{localStorage.setItem(auditKey,JSON.stringify([{event,time:Date.now()},...localList(auditKey,[])].slice(0,60)));}catch{}
}
function conflictNotice(){
  if($('#rf-conflict'))return;
  const el=document.createElement('section');el.id='rf-conflict';el.className='wrap';
  el.innerHTML='<p>Another window saved newer data. This window has paused saves. Keep any unsaved entries before reloading.</p>'+btn('copy-current','Export workouts from this window','secondary')+btn('fresh-copy','Reload latest','primary');
  el.querySelector('[data-action=fresh-copy]').onclick=()=>location.reload();
  el.querySelector('[data-action=copy-current]').onclick=()=>downloadBlob(new Blob([JSON.stringify(validate(state))],{type:'application/json'}),'repflow-this-window.json');
  document.querySelector('header').after(el);
  securityEvent('Conflicting window detected');
}
function currentStorage(keys){
  if(keys.every(k=>rawValue(k)===observed.get(k)))return true;
  conflictNotice();return false;
}
function updateStored(k,v){
  if(!currentStorage([k]))throw Error('Other window');
  if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,v);
  observed.set(k,v);
}
function transactionalWrite(entries){
  if(!currentStorage(entries.map(([k])=>k)))throw Error('Other window');
  const done=[];
  try{for(const [k,v] of entries){const old=rawValue(k);updateStored(k,v);done.push([k,old]);}}
  catch(err){for(const [k,old] of done.reverse())updateStored(k,old);throw err;}
}
window.addEventListener('storage',ev=>{
  if(ev.key==='repflow.v1'&&observed.get(ev.key)!==rawValue(ev.key)){
    if(!dialog.open&&storageOK&&!$('#rf-conflict')){
      try{const text=rawValue(key);state=validate(JSON.parse(text));observed.set(key,text);undoSnapshot=undefined;$('#toast').replaceChildren();render();return;}catch{}
    }
    conflictNotice();
  }
  if(ev.key===shieldFlag||ev.key==='repflow.converting'&&ev.newValue)conflictNotice();
});
function deviceSecret(create=false){
  if(deviceKey)return deviceKey;
  deviceKey=(async()=>{
    const fresh=create?await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']):null;
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('repflow-device-keys',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('keys');
      req.onerror=reject;req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys'),read=store.get('journal');
        let result;
        read.onsuccess=()=>{result=read.result||fresh;if(!read.result&&fresh)store.add(fresh,'journal');};
        tx.oncomplete=()=>{db.close();if(result)resolve(result);else reject(Error('Device key unavailable'));};
        tx.onabort=reject;
      };
    });
  })();
  return deviceKey;
}
const utf8=new TextEncoder();
async function lockBytes(bytes,context){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const value=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(context)},await deviceSecret(),bytes);
  return {iv,value};
}
async function freeBytes(box,context){
  return crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv,additionalData:utf8.encode(context)},await deviceSecret(),box.value);
}
async function protectedText(k,text){
  const b=await lockBytes(utf8.encode(text),k);
  return encryptedPrefix+encodeBytes(b.iv)+'.'+encodeBytes(b.value);
}
async function decodedText(k,text){
  if(!text?.startsWith(encryptedPrefix))return text;
  const [,iv,value]=text.split('.');
  return new TextDecoder().decode(await freeBytes({iv:decodeBytes(iv),value:decodeBytes(value)},k));
}
async function wrapJournal(area,k,item){
  if(item?.rfBox)return item;
  const blob=area==='photos'?item.file:area==='illustrations'?item:null;
  const meta=blob?{...area==='photos'?item:{},file:undefined,type:blob.type}:item;
  const id=area+'/'+k;
  return {rfBox:1,meta:await lockBytes(utf8.encode(JSON.stringify(meta)),id),media:blob?await lockBytes(await blob.arrayBuffer(),id+'/media'):null};
}
async function unwrapJournal(area,k,item){
  if(!item?.rfBox)return item;
  const id=area+'/'+k;
  const meta=JSON.parse(new TextDecoder().decode(await freeBytes(item.meta,id)));
  if(!item.media)return meta;
  const file=new Blob([await freeBytes(item.media,id+'/media')],{type:meta.type});
  if(area==='illustrations')return file;
  delete meta.type;return {...meta,file};
}
async function journalStore(area,method,...args){
  if(method==='put'&&shieldActive())args[0]=await wrapJournal(area,args[1],args[0]);
  if(method==='getAll'){
    if(!shieldActive()&&!rawValue('repflow.converting')){
      const plain=await journalRaw(area,'getAll');
      if(!plain.some(x=>x?.rfBox))return plain;
    }
    const keys=await journalRaw(area,'getAllKeys'),out=[];
    for(const k of keys){const v=await journalStore(area,'get',k);if(v!=null)out.push(v);}
    return out;
  }
  const v=await journalRaw(area,method,...args);
  return method==='get'?unwrapJournal(area,args[0],v):v;
}
async function encodeEntries(entries){
  return Promise.all(entries.map(async ([k,text])=>[k,k===key||!shieldActive()?text:await protectedText(k,text)]));
}
function deviceFailure(){
  localError=true;
  if(!$('#rf-write-error')){
    const warning=document.createElement('p');warning.className='warning wrap';warning.id='rf-write-error';
    warning.textContent='Some private changes could not be saved. Keep this window open and export an encrypted archive.';
    document.querySelector('header').after(warning);
  }
}
function queueDevice(entries){
  devicePending++;
  const work=deviceQueue.then(async()=>{
    const packed=await encodeEntries(entries);transactionalWrite(packed);
  });
  deviceQueue=work.catch(deviceFailure).finally(()=>devicePending--);
  return work;
}
function writeProfile(k,value){
  if($('#rf-conflict'))return false;
  const text=JSON.stringify(value);
  if(!currentStorage([k]))return false;
  if(!shieldActive()){updateStored(k,text);return true;}
  queueDevice([[k,text]]).catch(()=>{});return true;
}
window.addEventListener('beforeunload',e=>{if(devicePending||localError){e.preventDefault();e.returnValue='';}});
async function openDevice(){
  for(const [k,obj] of [[coachKey,prefs],[foodKey,food]]){
    const text=observed.get(k);
    if(text?.startsWith(encryptedPrefix))Object.assign(obj,JSON.parse(await decodedText(k,text)));
  }
  if(shieldActive())await deviceSecret();
}
async function changeShield(enable){
  const form=dialog.querySelector('form'),button=form.querySelector('[type=submit]');
  if(button.disabled)return;
  button.disabled=true;button.textContent='Checking and converting…';
  try{
    await deviceQueue;
    if(!currentStorage([coachKey,foodKey]))throw Error();
    localStorage.setItem('repflow.converting',enable?'on':'off');
    await deviceSecret(enable);
    const entries=[];
    for(const [k,obj] of [[coachKey,prefs],[foodKey,food]]){
      const text=JSON.stringify(obj),saved=enable?await protectedText(k,text):text;
      if(await decodedText(k,saved)!==text)throw Error();
      entries.push([k,saved]);
    }
    await openJournalDB();
    for(const area of ['photos','measurements','illustrations']){
      const keys=await journalRaw(area,'getAllKeys');
      for(const k of keys){
        const src=await journalRaw(area,'get',k);
        if(!!src?.rfBox===enable)continue;
        const result=enable?await wrapJournal(area,k,src):await unwrapJournal(area,k,src);
        if(enable)await unwrapJournal(area,k,result);
        if(!form.isConnected||!dialog.open||$('#privacy-screen'))throw Error();
        await journalRaw(area,'put',result,k);
      }
    }
    if(!form.isConnected||!dialog.open||$('#privacy-screen'))throw Error();
    transactionalWrite(entries);
    localStorage.setItem(shieldFlag,enable?'on':'off');localStorage.removeItem('repflow.converting');
    securityEvent(enable?'Device encryption enabled':'Device encryption disabled');
    privacyDesk();
  }catch{
    if(form.isConnected){button.disabled=false;button.textContent='Retry';$('#error').textContent='Conversion incomplete. Previously converted items remain readable. Close other tabs, check storage and retry.';}
  }
}
function shieldPrompt(){
  const enable=rawValue('repflow.converting')?rawValue('repflow.converting')==='on':!shieldActive();
  modal('Device encryption','<p>Protect your diary, settings, health readings, measurements, progress photos and exercise images with a browser-held key. Workout history, temporary form drafts, partner sets and old exports remain outside this protection.</p><p>The browser can use the key on this device. This cannot protect an unlocked browser or a compromised device. Keep your original photos and a separate archive. Clearing site storage also removes the key.</p><p>Close other Repflow windows and keep this one open during conversion.</p><label class="checkbox"><input type="checkbox" required> I understand and have kept my originals</label>'+submit(enable?'Encrypt on this device':'Return to ordinary storage'),()=>changeShield(enable));
}
async function recoveryDrill(){
  modal('Recovery test','<p>Verify an encrypted file in memory. Your phone records and cloud files stay unchanged.</p><label>Archive<input type="file" name="archive" required></label><label>Passphrase<input name="secret" type="password" required autocomplete="off"></label>'+submit('Test without restoring'),async f=>{
    const form=dialog.querySelector('form');
    try{
      const file=f.get('archive');if(file.size>20000000)throw Error();
      const pack=await unseal(await file.text(),f.get('secret'));
      const preview=validate(structuredClone(pack.workouts));
      const counts=[3,6].map(n=>{const sim={...preview,split:n};return n+' days · '+workout(sim,...sim.positions[n].slice().reverse()).length+' exercises on saved day';});
      if(!form.isConnected||!dialog.open||$('#privacy-screen'))return;
      securityEvent('Archive test passed');
      modal('Recovery test passed','<p>Preview only. No workouts or personal records changed.</p>'+historyDiff(preview,pack)+'<p>'+counts.join('<br>')+'</p>'+btn('privacy-desk','Done','primary wide'));
    }catch{if(form.isConnected)$('#error').textContent='Unable to verify this file. Check the passphrase and try again.';}
  });
}
function privacyDesk(){
  const groups=localList(auditKey,[]),pass=lockSettings()?.device;
  modal('Privacy centre',`<p class="kicker">This browser only</p>
    <div class="plan-item"><b>Device encryption · ${rawValue('repflow.converting')?'conversion incomplete · retry':shieldActive()?'on':'off'}</b><p>Health, diary, settings, measurements and private images</p>${btn('device-protect','Manage encryption','secondary wide')}</div>
    ${btn('bio-enrol',pass?'Remove device unlock':'Set up device unlock','secondary wide')}
    ${btn('dry-run','Test an encrypted backup','secondary wide')}
    ${btn('vault','Backup coverage & cloud','secondary wide')}
    <h3 class="spaced">Manage saved records</h3>
    <p>Review and delete individual entries. Old exports and earlier cloud versions are separate copies.</p>
    <div class="feature-grid">${[['journal','Measurements'],['gallery','Photos'],['purge-health','Health readings'],['purge-guest','Partner sets'],['purge-drafts','Unsent forms'],['purge-audit','Security log']].map(([a,t])=>btn(a,t,'toolbtn')).join('')}</div>
    <details class="checklist"><summary>Security activity · ${groups.length}</summary>${groups.map(x=>'<p>'+esc(new Date(x.time).toLocaleString())+' · '+esc(x.event)+'</p>').join('')||'<p>Events will appear here.</p>'}</details>`);
}
function clearPrivate(scope){
  const info={health:'all daily health readings, steps, sleep and check-in scores, including manually entered values',guest:'the local gym partner log',drafts:'unsent forms, keeping saved sets',audit:'the local security log'};
  modal('Review removal','<p>Delete '+info[scope]+' from this browser? This cannot be undone here. Previously saved backup files remain separate.</p><label class="checkbox"><input type="checkbox" required> Confirm removal</label>'+submit('Delete selected data'),async()=>{
    if(scope==='health'){
      if(!currentStorage([coachKey,foodKey]))return;
      if(prefs.phoneHealth)try{await phoneSync.disconnect();}catch{return $('#error').textContent='Could not disconnect this device. No readings deleted.';}
      const p=structuredClone(prefs),d=structuredClone(food);
      for(const k of ['walkSteps','healthDays','healthImported','healthRevision','phoneHealth'])delete p[k];
      delete d.healthRevision;
      for(const day of Object.values(d.days))for(const k of ['sleep','phoneSleep','sore','energy','stress','motivation','areas'])delete day[k];
      try{await queueDevice([[coachKey,JSON.stringify(p)],[foodKey,JSON.stringify(d)]]);}catch{return;}
      for(const [obj,src] of [[prefs,p],[food,d]]){for(const k of Object.keys(obj))delete obj[k];Object.assign(obj,src);}
      await refreshMass();
    }else localStorage.removeItem({guest:'repflow.guest',drafts:entryKey,audit:auditKey}[scope]);
    if(scope!=='audit')securityEvent('Private records removed');
    render();privacyDesk();
  });
}
