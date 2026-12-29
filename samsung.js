'use strict';
// Import only daily numbers. Nothing from the source files goes to the workout backup.
let pendingHealth='',pendingExpiry,pendingMode='';
function expireHealth(){
  pendingHealth='';
  if(dialog.open&&$('#dialog [name=code],#dialog [name=pairKey],#dialog .health-scroll')){dialog.close();dialog.replaceChildren();toast('Health transfer expired. Start again.');}
}
function captureHealth(){
  const prefix=['#rf-health=','#rf-sync=','#rf-pair='].find(s=>location.hash.startsWith(s));
  if(prefix){
    clearTimeout(pendingExpiry);pendingExpiry=setTimeout(expireHealth,300000);
    pendingMode=prefix;pendingHealth=location.hash.slice(prefix.length);
    history.replaceState(history.state,'',location.pathname+location.search);
  }
}
captureHealth();
function receiveHealth(){
  captureHealth();
  if(!pendingHealth||$('#privacy-screen')||dialog.open||$('#helper')||document.hidden||document.body.inert)return;
  const raw=pendingHealth;pendingHealth='';
  try{
    if(raw.length>32000)throw Error();
    const data=JSON.parse(decodeURIComponent(raw));
    if(pendingMode!=='#rf-health=')return phoneSync.receive(data,pendingMode==='#rf-pair=');
    openHealth(data);
  }catch{modal('Samsung Health','<p>Could not read this transfer. Use a fresh file from Repflow Health.</p>');}
}
window.addEventListener('hashchange',receiveHealth);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pendingHealth)receiveHealth();});
document.addEventListener('close',()=>{if(pendingHealth)setTimeout(receiveHealth,0);},true);
const healthMetrics={kg:['kg',1000],resting:['bpm resting',320],pulse:['bpm daily',320],workBpm:['bpm workout',320],active:['active kcal',50000],km:['km',5000],light:['min light',1440],deep:['min deep',1440],rem:['min REM',1440]};
function metricLabel(k,v){return esc(v)+' '+(healthMetrics[k]?.[0]||'steps');}
function metricReport(){
  const dates=Object.keys(prefs.healthDays||{}).sort().reverse().slice(0,14);
  return dates.length?'<details><summary>Recent health readings</summary>'+dates.map(d=>'<p><b>'+esc(d)+'</b><br>'+Object.entries(prefs.healthDays[d]).map(([k,v])=>metricLabel(k,v)).join(' · ')+'</p>').join('')+'<p>Workout average covers the longest recorded session. Sleep stages use the longest sleep by wake date. Manual weight takes priority.</p></details>':'';
}
function openHealth(data){
  clearTimeout(pendingExpiry);pendingExpiry=setTimeout(expireHealth,300000);
  if(data?.rfSealed!==1)return reviewHealth(healthRows(data));
  if(typeof data.payload!=='string'||data.payload.length>30000||data.salt?.length!==24||data.iv?.length!==16)throw Error();
  modal('Unlock health transfer','<label>16 digits from Repflow Health<input name="code" type="password" autocomplete="off" inputmode="numeric" maxlength="19" required></label>'+submit('Review totals'),async form=>{
    const box=$('#dialog [name=code]');
    try{
      const code=form.get('code').replace(/\s/g,'');box.value='';
      if(!/^\d{16}$/.test(code))throw Error();
      const salt=decodeBytes(data.salt),iv=decodeBytes(data.iv);
      if(salt.length!==16||iv.length!==12)throw Error();
      const key=await transferKey(code,salt);
      const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,decodeBytes(data.payload));
      if(box.isConnected&&dialog.open&&!$('#privacy-screen'))reviewHealth(healthRows(JSON.parse(new TextDecoder().decode(raw))));
    }catch{if(box.isConnected)$('#error').textContent='Check your code or start a new transfer. Nothing saved.';}
  });
}
function healthRows(data){
  if(data?.repflowHealth!==1||!Array.isArray(data.rows)||data.rows.length>4000)throw Error();
  const seen=new Set();
  return data.rows.map(row=>{
    const {date,steps,minutes}=row;
    if(typeof date!=='string'||!/^20\d{2}-\d\d-\d\d$/.test(date)||date>dateKey()||dateKey(localDay(date))!==date||seen.has(date))throw Error();
    if(steps!=null&&(!Number.isInteger(steps)||steps<0||steps>200000)||minutes!=null&&(!Number.isInteger(minutes)||minutes<1||minutes>1440))throw Error();
    const out={date,steps,minutes};
    for(const [k,[,max]] of Object.entries(healthMetrics))if(row[k]!=null){
      if(!Number.isFinite(row[k])||row[k]<0||row[k]>max||k==='kg'&&!row[k])throw Error();
      out[k]=round(row[k]);
    }
    if(steps==null&&minutes==null&&Object.keys(out).length===3)throw Error();
    seen.add(date);return out;
  }).sort((a,b)=>b.date.localeCompare(a.date));
}
function healthCSV(text,filename){
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
  const sep=lines.slice(0,4).some(x=>x.split(';').length>3)?';':',';
  const cells=line=>{
    const values=[];let value='',quoted=false;
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(c==='"'){if(quoted&&line[i+1]==='"'){i++;value+='"';}else quoted=!quoted;}
      else if(c===sep&&!quoted){values.push(value.trim());value='';}
      else value+=c;
    }
    if(quoted)return [];
    values.push(value.trim());return values;
  };
  const norm=x=>x.toLowerCase().split('.').at(-1);
  const header=lines.slice(0,6).findIndex(x=>cells(x).some(k=>['day_time','start_time','date'].includes(norm(k))));
  if(header<0)throw Error();
  const cols=cells(lines[header]).map(norm);
  const daily=cols.includes('day_time')||cols.includes('date');
  const steps=daily&&cols.some(k=>['steps','step_count','count','total_step_count'].includes(k));
  const sleep=!/stage/i.test(filename)&&cols.includes('start_time')&&cols.includes('end_time')&&/sleep/i.test(filename+' '+lines[0]);
  if(!steps&&!sleep)throw Error();
  const records=new Map(),sessions=[];
  const asDate=s=>{
    if(/^\d{13}$/.test(s))return new Date(+s);
    if(/^\d{10}$/.test(s))return new Date(+s*1000);
    if(!/^20\d{2}-\d\d-\d\d/.test(s))return new Date(NaN);
    return new Date(s.replace(' ','T'));
  };
  let ignored=0;
  for(const line of lines.slice(header+1)){
    if(!line.trim())continue;
    const fields=cells(line),get=k=>fields[cols.indexOf(k)];
    if(steps){
      const src=get('source_type');
      if(src&&src!=='-2'&&src.toLowerCase()!=='all'){ignored++;continue;}
      const raw=get('day_time')||get('date'),dt=asDate(raw||'');
      if(!Number.isFinite(+dt)){ignored++;continue;}
      const date=/^\d+$/.test(raw)?dt.toISOString().slice(0,10):raw.slice(0,10);
      const s=get('steps')||get('step_count')||get('count')||get('total_step_count');
      if(!s||!/^\d+$/.test(s)||+s>200000){ignored++;continue;}
      records.set(date,{date,steps:Math.max(+s,records.get(date)?.steps||0)});
    }else{
      const a=asDate(get('start_time')),b=asDate(get('end_time'));
      if(!(b>a)||b-a>86400000){ignored++;continue;}
      sessions.push([+a,+b]);
    }
  }
  let last=0;
  for(const [start,end] of sessions.sort((a,b)=>a[0]-b[0])){
    const duration=end-Math.max(last,start);last=Math.max(last,end);
    if(duration<=0)continue;
    const date=dateKey(new Date(end));
    records.set(date,{date,minutes:(records.get(date)?.minutes||0)+Math.round(duration/60000)});
  }
  const rows=[...records.values()].filter(x=>x.date<=dateKey()&&(!sleep||x.minutes>0&&x.minutes<=1440));
  return {rows,ignored};
}
function samsungPanel(){
  modal('Samsung Health',`<p class="kicker">Health Connect · optional</p><h3>Android 14 or later</h3>
    <p>In Samsung Health open Settings → Health Connect → App permissions. Allow Samsung Health to write your selected data. Open Samsung Health to sync.</p>
    ${phoneSync.controls()}
    <h3>Repflow Sync · optional</h3>
    <p>In Repflow Health, select your categories and tap Pair for automatic sync below Distance. Tap Copy pairing key, then Continue pairing in Repflow. Paste the key in your usual Chrome profile. Return to the helper to add the Repflow Sync shortcut.</p>
    <a class="watch secondary wide" href="https://joshuam-dot.github.io/repflow/repflow-health.apk?v=4.1" download>Download Repflow Health 4.1 · APK</a>
    <p class="hint">Separate installation outside Google Play. Use the new shortcut for automatic imports. The original web icon opens your log without a new read. Optional daily refresh prepares an encrypted snapshot on supported phones. Android controls timing. Requiring unlock for every read disables background refresh.</p>
    <p class="hint">For manual import choose Read Health Connect and open the preview or save the encrypted file. Use the 16 digits from the helper. Keep the code private. Encrypted links may remain in Chrome history.</p>${metricReport()}<p class="hint">Optional data includes body weight, heart rate, sleep stages, active calories and distance. Availability varies by device.</p>
    <h3>Import files</h3><p>Select the helper JSON or unpack your Samsung Health personal data download and choose step_daily_trend and sleep CSV files. Choose sleep sessions, not stages.</p>
    <label>Files<input id="health-files" type="file" accept=".csv,.json,text/csv,application/json" multiple required></label>${submit('Review local data')}
    <p class="hint">Only approved daily values go to your diary and activity log. No raw file is kept. Existing values are protected by default. Health data stays outside automatic workout backups.</p>`,async()=>{
    const files=[...$('#health-files').files],box=$('#health-files');
    try{
      if(files.length>4||files.some(f=>f.size>20000000))throw Error();
      const totals=new Map();let csv=false,ignored=0;
      for(const f of files){
        const text=await f.text(),json=/\.json$/i.test(f.name);
        const parsed=json?JSON.parse(text):null;
        if(parsed?.rfSealed){if(files.length!==1)return $('#error').textContent='Choose one encrypted file at a time.';if(box.isConnected&&dialog.open)openHealth(parsed);return;}
        const result=json?{rows:healthRows(parsed),ignored:0}:healthCSV(text,f.name);
        ignored+=result.ignored;csv||=!json;
        for(const row of result.rows){
          const x=totals.get(row.date)||{date:row.date};
          for(const k of ['steps','minutes',...Object.keys(healthMetrics)])if(row[k]!=null)x[k]=Math.max(row[k],x[k]??0);
          totals.set(row.date,x);
        }
      }
      if(!box.isConnected||!dialog.open)return;
      if(!totals.size)throw Error();
      reviewHealth(healthRows({repflowHealth:1,rows:[...totals.values()]}),csv,ignored);
    }catch{if(box.isConnected)$('#error').textContent='No supported daily records. Choose the helper JSON or up to four unpacked daily totals and sleep session CSVs under 20 MB each.';}
  });
  phoneSync.bind();
}
// A Chrome handoff can open another window beside the installed app.
window.addEventListener('storage',async ev=>{
  if(!ev.newValue||![coachKey,foodKey].includes(ev.key))return;
  try{
    const k=ev.key,text=ev.newValue,src=JSON.parse(await decodedText(k,text));
    if(rawValue(k)!==text||observed.get(k)===text)return;
    const dst=k===coachKey?prefs:food;
    if(devicePending||dialog.open&&!(src.healthRevision>(dst.healthRevision||0))){conflictNotice();return;}
    if(ev.oldValue!==observed.get(k)){conflictNotice();return;}
    observed.set(k,text);
    for(const field of Object.keys(dst))delete dst[field];
    Object.assign(dst,src);
    if(k===coachKey)refreshMass();
    if(!dialog.open)render();
  }catch{conflictNotice();}
});
document.querySelector('#dialog').addEventListener('close',()=>{
  if(!dialog.open&&dialog.querySelector('[name=code],[name=pairKey],.health-scroll'))dialog.replaceChildren();
});
function reviewHealth(rows,csv=false,ignored=0){
  clearTimeout(pendingExpiry);pendingExpiry=setTimeout(expireHealth,300000);
  if(!rows.length)throw Error();
  const data=[],differences=[],expires=Date.now()+300000;
  let missing=0,saving=false;
  const fields=rows.map(({date,steps,minutes,...metrics})=>{
    let html='';
    for(const [key,value,old] of [['steps',steps,prefs.walkSteps?.[date]],['sleep',minutes==null?null:round(minutes/60),foodDay(date).sleep],...Object.entries(metrics).map(([k,v])=>[k,v,prefs.healthDays?.[date]?.[k]])]){
      if(value==null)continue;
      const i=data.push({date,key,value,old})-1;
      if(old==null)missing++;
      else if(old!==value)differences.push(i);
      const fmt=x=>key==='sleep'?Math.floor(Math.round(x*60)/60)+'h '+Math.round(x*60)%60+'m':metricLabel(key,x);
      html+='<label class="checkbox"><input name="take" type="checkbox" value="'+i+'" '+(old==null?'checked':old===value?'disabled':'')+'>'+fmt(value)+(old==null?'':old===value?' · already saved':' · replaces '+fmt(old))+'</label>';
    }
    return '<div class="plan-item" role="group" aria-label="'+esc(date)+'"><b>'+esc(date)+'</b>'+html+'</div>';
  }).join('');
  const same=data.length-missing-differences.length;
  modal('Review Samsung totals',`<p id="health-counts">${rows.length} ${rows.length===1?'day':'days'} · ${missing} new · ${differences.length} different · ${same} matching</p>
    ${same===data.length?'<p>All readings already match your diary.</p>':`
    <p class="hint">${missing?'Quick choices select new readings only. ':''}${differences.length?'Tick each replacement individually.':'Review the checked readings before importing.'}</p>
    <div class="health-choices">
      ${missing?btn('health-basics','Sleep & steps','secondary')+btn('health-new','All new','secondary'):''}
      ${btn('health-clear','Clear selection','secondary')}
      ${differences.length?btn('health-next','Next difference','secondary'):''}
    </div>`}
    <p class="hint">${csv?'CSV sleep is elapsed session time by wake date, including awake periods. Check dates on this device. Device-specific step rows are excluded. Skipped rows · '+ignored:'Sleep is the Samsung Health Connect total from noon to noon. Today’s steps may be incomplete.'}</p>
    <div class="health-scroll">${fields}</div>
    <p id="health-selection" role="status"></p>${submit('Import selected values')}`,async form=>{
      if(saving||!panel.isConnected||!dialog.open||$('#privacy-screen'))return;
      if(Date.now()>=expires)return expireHealth();
      const selected=form.getAll('take').map(i=>data[+i]).filter(x=>x&&x.value!==x.old);
      if(!selected.length)return $('#error').textContent='Select a new value or close to leave your diary unchanged.';
      if($('#rf-conflict')||!currentStorage([coachKey,foodKey]))return $('#error').textContent='Data changed in another window. Reload before importing.';
      const next=localList(coachKey,structuredClone(prefs)),diary=localList(foodKey,structuredClone(food));
      for(const x of selected){
        const previous=x.key==='steps'?next.walkSteps?.[x.date]:x.key==='sleep'?diary.days[x.date]?.sleep:next.healthDays?.[x.date]?.[x.key];
        if(previous!==x.old)return $('#error').textContent='A value changed in another window. Reopen your transfer to review the latest data.';
      }
      for(const x of selected){
        if(x.key==='steps')(next.walkSteps??={})[x.date]=x.value;
        else if(x.key==='sleep')(diary.days[x.date]??={items:[],water:0}).sleep=x.value;
        else ((next.healthDays??={})[x.date]??={})[x.key]=x.value;
      }
      next.healthImported=dateKey();next.healthRevision=Date.now();
      diary.healthRevision=next.healthRevision;
      saving=true;saveButton.disabled=true;panel.inert=true;
      try{
        const entries=[[coachKey,JSON.stringify(next)],[foodKey,JSON.stringify(diary)]];
        if(shieldActive())await queueDevice(entries);else transactionalWrite(entries);
      }catch{
        saving=false;saveButton.disabled=false;panel.inert=false;
        if(panel.isConnected)$('#error').textContent='Unable to save. Check storage and other Repflow windows. No values imported.';
        return;
      }
      securityEvent('Approved health import');Object.assign(prefs,next);Object.assign(food,diary);refreshMass();
      if(panel.isConnected)dialog.close();
      render();toast('Imported '+selected.length+' daily '+(selected.length===1?'value':'values'));
    });
  const panel=dialog.querySelector('form'),saveButton=panel.querySelector('[type=submit]');
  const inputs=[...panel.querySelectorAll('[name=take]')];
  function updateSelection(preset){
    let total=0,replacements=0,sleep=0,steps=0;
    inputs.forEach((input,i)=>{
      const {key,old}=data[i];
      if(preset)input.checked=old==null&&(preset==='new'||preset==='basics'&&(key==='sleep'||key==='steps'));
      if(!input.checked||input.disabled)return;
      total++;
      if(old!=null)replacements++;
      if(key==='sleep')sleep++;
      if(key==='steps')steps++;
    });
    const status=panel.querySelector('#health-selection');
    status.textContent=total+' selected · '+replacements+' replacement'+(replacements===1?'':'s');
    if(total)status.append(document.createElement('br'),'Sleep '+sleep+' · Steps '+steps+' · Other '+(total-sleep-steps));
    saveButton.disabled=!total||saving;
  }
  panel.onchange=()=>updateSelection();
  for(const preset of ['basics','new','clear']){
    const button=panel.querySelector('[data-action="health-'+preset+'"]');
    if(button)button.onclick=()=>{if(!saving)updateSelection(preset);};
  }
  if(differences.length){
    const jump=panel.querySelector('[data-action=health-next]');
    let position=0;
    jump.onclick=()=>{
      const input=inputs[differences[position]];
      input.focus({preventScroll:true});
      input.parentElement.scrollIntoView({block:'center'});
      position=(position+1)%differences.length;
    };
  }
  updateSelection();
}
