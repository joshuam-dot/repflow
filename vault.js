'use strict';
let pinBusy=false,lastTouch=Date.now();
async function tryPin(entry,value,recovery,alert){
  const throttle='repflow.throttle',saved=localList(throttle,{});
  if(pinBusy)return false;
  if(saved.until>Date.now()){alert.textContent='Try again in '+Math.ceil((saved.until-Date.now())/1000)+' seconds.';return false;}
  pinBusy=true;
  try{
    const hash=await pinDigest(value,entry.salt);
    if(hash===entry[recovery?'recovery':'digest']&&entry.salt===lockSettings()?.salt){
      localStorage.removeItem(throttle);lastTouch=Date.now();return true;
    }
    securityEvent('Unlock attempt failed');
    const count=(+saved.count||0)+1,seconds=count<3?0:Math.min(900,15*2**(count-3));
    localStorage.setItem(throttle,JSON.stringify({count,until:Date.now()+seconds*1000}));
    alert.textContent=seconds?'Too many attempts. Wait '+seconds+' seconds.':'Unable to unlock. Try again.';
  }catch{alert.textContent='Could not verify this device.';}finally{pinBusy=false;}
  return false;
}
for(const name of ['pointerdown','keydown','input','touchstart'])document.addEventListener(name,()=>lastTouch=Date.now(),{passive:true,capture:true});
setInterval(()=>{
  if(Date.now()-lastTouch<60000*(+prefs.idleMinutes||10))return;
  window.repflowCloud?.pausePersonal();clearSensitiveForm();lockScreen();
},5000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){window.repflowCloud?.pausePersonal();clearSensitiveForm();}});
window.addEventListener('pagehide',()=>window.repflowCloud?.pausePersonal());
function clearSensitiveForm(){
  if(!dialog.open)return;
  const privateReview=dialog.querySelector('[data-private-review]');
  if(privateReview){dialog.close();dialog.replaceChildren();return;}
  for(const box of dialog.querySelectorAll('input[type=password]')){
    if(box.name==='code'&&box.value.replaceAll(' ','').length<16)continue;
    box.value='';
  }
}
function allowReplace(next,pack={}){
  const incoming=new Map(next.history.map(x=>[detailId(x,x.week),x.time]));
  const newer=state.history.filter(r=>!(incoming.get(detailId(r,r.week))>=r.time)).length;
  const newerDays=pack.nutrition&&Object.keys(food.days).some(d=>d>pack.created);
  const newerHealth=pack.settings&&(prefs.healthRevision||0)>(pack.settings.healthRevision||0)||
    pack.nutrition&&(food.healthRevision||0)>(pack.nutrition.healthRevision||0);
  const affected=unmatchedRecords(workoutInventory(state),workoutInventory(next));
  if(!newer&&!newerDays&&!newerHealth&&!affected.length)return true;
  return confirm('Older or incomplete copy. Local records may be lost or rolled back.\n'+
    [newer?'Logged lifts · '+newer:'',...affected,newerDays?'Newer diary entries':'',newerHealth?'Newer health readings':''].filter(Boolean).join('\n')+'\nReplace anyway?');
}
function copyReminder(){
  const count=state.history.length,step=Math.floor(count/25),last=localList('repflow.archive',{});
  if(step>(last.step||0))return 'Milestone · '+step*25+' lifts. Save a private copy';
  if(count&&(!last.date||last.date.slice(0,7)!==monthKey()))return 'Monthly archive due';
  return '';
}
function securityCentre(){
  const cloud=window.repflowCloud,reminder=copyReminder();
  modal('Security & backups',`<p class="kicker">On this phone</p><div class="plan-item">
    <b>${lockSettings()?'PIN on · idle and app switching':'PIN off'}</b>
    <p>The screen lock delays repeated guesses. Device encryption is managed separately. Use your phone lock too.</p>
    ${btn('privacy','Manage PIN','secondary wide')+btn('privacy-desk','Privacy, device unlock & recovery test','secondary wide')}
    <label>Idle minutes${number('idle',Number(prefs.idleMinutes)||10,1,120)}</label>${submit('Save idle time')}</div>
    <p id="space-left">Checking available storage…</p>
    <h3>Workout backup</h3><p>${esc(cloud?.health()||'Local only')}<br>Strength logs, saved sets, programs, accessories and goals. Use encrypted-only mode to pause readable uploads on this device. Existing GitHub revisions remain.</p>
    ${cloud?btn('cloud','Manage or compare workouts','secondary wide'):''}
    <h3 class="spaced">Encrypted personal copy</h3><p id="archive-status">${esc(cloud?.personalStatus()||'Local exports only')}</p>
    <p>Separate encrypted file with workouts, nutrition, sleep, activity, health readings, measurements, notes, coaching, progression and settings. Excludes photos, illustrations, app PIN, access tokens and unsent form entries.</p>
    ${cloud?btn('personal','Review personal backup','secondary wide'):''}
    <p>${esc(reminder||'Last full download requested · '+(localList('repflow.archive',{}).date||'none'))}</p>
    ${btn('monthly','Download encrypted archive','primary wide')}
    ${btn('unseal','Check or restore a file','secondary wide')+btn('migration','Recovery checklist','secondary wide')+btn('daily-copies','Local workout copies','secondary wide')}
    <p>Keep your passphrase separately. Check the file on your new phone before clearing this one. Clearing browser data can delete all local copies.</p>`,f=>{
      prefs.idleMinutes=+f.get('idle');storePrefs();securityCentre();
  });
  const el=$('#space-left');
  if(!navigator.storage?.estimate){el.textContent='Storage estimate unavailable.';return;}
  navigator.storage.estimate().then(({usage,quota})=>{
    el.textContent=(usage>quota*.8?'Storage almost full · ':'')+round(usage/1048576)+' MB used of approximately '+round(quota/1048576)+' MB for this site.';
  }).catch(()=>el.textContent='Storage estimate unavailable.');
}
function completeArchive(){
  encryptedFile(false);
  for(const el of dialog.querySelectorAll('input[type=checkbox]'))el.checked=true;
}
