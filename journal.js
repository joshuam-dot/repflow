'use strict';

// Photos remain local. Measurements can be included in encrypted backups.
let journalDB,photoURLs=[];
function openJournalDB() {
  if(!journalDB) journalDB=new Promise((resolve,reject)=>{
    const request=indexedDB.open('repflow.device-journal.v1',2);
    request.onupgradeneeded=()=>{
      for(const name of ['measurements','photos','illustrations']) if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name);
    };
    request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result);};
    request.onerror=()=>reject(request.error);
  });
  return journalDB;
}
async function journalRaw(name,method,...args) {
  const db=await openJournalDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(name,method.startsWith('get')?'readonly':'readwrite');
    const request=tx.objectStore(name)[method](...args);
    tx.oncomplete=()=>{resolve(request.result);if(name==='measurements'&&!method.startsWith('get'))refreshMass();};
    tx.onabort=()=>reject(tx.error);
  });
}
function hidePhotos() {
  for(const url of photoURLs) URL.revokeObjectURL(url);
  photoURLs=[];
}
const measureNames=['Body weight (kg)','Waist (cm)','Chest (cm)','Arm (cm)'];
const journalWarning='<p class="hint">Photos stay in this browser. Measurements can be included in encrypted archives. Clearing site data removes these entries. Keep your originals.</p>';
function journalError() {
  if(dialog.open && $('#error')) $('#error').textContent='Could not access device storage. Check free space and browser permissions.';
  else toast('Device storage unavailable');
}
async function journalAction(action) {
  try {
    if(action==='gallery') return await gallery();
    if(action==='measure') return measurement();
    const entries=(await journalStore('measurements','getAll')).reverse();
    modal('Body journal',`${journalWarning}
      ${btn('measure',icon('plus')+'Log measurements','primary wide')}
      ${btn('gallery',icon('book-open')+'Progress photos','secondary wide')}
      ${btn("transformation","Transformation & PDF","secondary wide")}
      ${btn('body-trends','Measurement trends','secondary wide')}
      ${entries.map(({date,values},j)=>`<div class="journal-entry"><div class="row"><h3>${esc(date)}</h3>${btn('edit-measure:'+j,icon('pencil',16),'icon','Edit measurements')}</div>
        ${values.map((v,i)=>v?`<div class="row"><span>${measureNames[i]}</span><strong>${esc(v)}</strong></div>`:'').join('')}</div>`).join('')}`);
    entries.forEach((entry,j)=>$('[data-action="edit-measure:'+j+'"]').onclick=()=>measurement(entry));
  } catch {journalError();}
}
function measurement(entry) {
  modal('Measurements',`<label>Date<input name="date" type="date" required ${entry?'readonly':''} value="${entry?.date||dateKey()}" max="${dateKey()}"></label>
    ${measureNames.map((n,i)=>`<label>${n}<input name="m${i}" inputmode="decimal" type="number" min=".01" max="2000" step=".01" value="${entry?.values[i]??''}"></label>`).join('')}
    ${journalWarning}${submit('Save measurements')}
    ${entry?btn('remove-measure','Delete entry','danger wide'):''}`,async data=>{
      const date=data.get('date'),values=measureNames.map((_,i)=>+data.get('m'+i)||null);
      if(!values.some(Boolean)) return $('#error').textContent='Enter at least one measurement.';
      try {
        if(!entry && await journalStore('measurements','get',date)) return $('#error').textContent='Already logged on this date. Edit the saved entry in your journal.';
        await journalStore('measurements','put',{date,values},date);
        journalAction('journal');
      } catch {journalError();}
    });
  if(entry) $('[data-action="remove-measure"]').onclick=()=>confirmJournalDelete('measurements',entry.date,'journal');
}
function confirmJournalDelete(store,key,back) {
  hidePhotos();
  modal('Delete this entry?',`<p>This removes it from this device permanently.</p>${submit('Confirm deletion')}${btn(back,'Cancel','secondary wide')}`,async()=>{
    try {await journalStore(store,'delete',key);journalAction(back);}catch{journalError();}
  });
}
async function gallery() {
  hidePhotos();
  const keys=(await journalStore('photos','getAllKeys')).reverse();
  modal('Progress photos',`${journalWarning}
    <label>Photo date<input type="date" name="date" required value="${dateKey()}" max="${dateKey()}"></label>
    ${btn('photo-story','Private slideshow','secondary wide')}<label>Nutrition phase<select name="phase">${['Maintenance','Cutting','Bulking'].map(t=>'<option '+(food.mode===t?'selected':'')+'>'+t+'</option>').join('')}</select></label>${imageGuide()}<label>Choose a photo<input type="file" name="photo" required accept="image/jpeg,image/png,image/webp"></label>
    ${submit('Save to this device')}${keys.length>=2?btn('compare-photos','Compare side by side','secondary wide')+btn('wipe','Before & after slider','secondary wide'):''}
    <div class="gallery">${keys.map((key,i)=>`<div><img loading="lazy" alt="Progress photo ${i+1}"><div class="row"><span></span>${btn('remove-photo:'+i,icon('trash-2',16),'icon','Delete photo')}</div></div>`).join('')}</div>`,async data=>{
      const file=data.get('photo');
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>25000000) return $('#error').textContent='Choose a JPG, PNG or WebP under 25 MB.';
      const submitButton=dialog.querySelector('[type=submit]');
      submitButton.disabled=true;
      try {
        await journalStore('photos','put',{file,date:data.get('date'),view:data.get('view'),phase:data.get('phase')},Date.now());
        prefs.photoMonth=monthKey();storePrefs();render();
        if(dialog.open && submitButton.isConnected) await gallery();
      } catch {submitButton.disabled=false;journalError();}
    });
  dialog.onclose=()=>{hidePhotos();dialog.onclose=null;};
  setupGuide();
  const cells=[...dialog.querySelectorAll('.gallery>div')];
  for(const [i,cell] of cells.entries()) {
    const {file,date,view}=await journalStore('photos','get',keys[i]);
    if(!cell.isConnected||!dialog.open) break;
    const url=URL.createObjectURL(file);photoURLs.push(url);
    const image=cell.querySelector('img');image.src=url;
    image.onclick=()=>cell.classList.toggle('large');
    cell.querySelector('span').textContent=date+(view?' · '+view:'');
    cell.querySelector('button').onclick=()=>confirmJournalDelete('photos',keys[i],'gallery');
  }
}
