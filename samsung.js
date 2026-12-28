'use strict';
// Import only daily numbers. Nothing from the source files goes to the workout backup.
let pendingHealth='';
function captureHealth(){
  if(location.hash.startsWith('#rf-health=')){
    pendingHealth=location.hash.slice('#rf-health='.length);
    history.replaceState(history.state,'',location.pathname+location.search);
  }
}
captureHealth();
function receiveHealth(){
  captureHealth();
  if(!pendingHealth||$('#privacy-screen')||dialog.open||$('#helper'))return;
  const raw=pendingHealth;pendingHealth='';
  try{
    if(raw.length>32000)throw Error();
    reviewHealth(healthRows(JSON.parse(decodeURIComponent(raw))));
  }catch{modal('Samsung Health','<p>Could not read this transfer. Use a fresh file from Repflow Health.</p>');}
}
window.addEventListener('hashchange',receiveHealth);
function healthRows(data){
  if(data?.repflowHealth!==1||!Array.isArray(data.rows)||data.rows.length>4000)throw Error();
  const seen=new Set();
  return data.rows.map(row=>{
    const {date,steps,minutes}=row;
    if(typeof date!=='string'||!/^20\d{2}-\d\d-\d\d$/.test(date)||date>dateKey()||dateKey(localDay(date))!==date||seen.has(date))throw Error();
    if(steps!=null&&(!Number.isInteger(steps)||steps<0||steps>200000)||minutes!=null&&(!Number.isInteger(minutes)||minutes<1||minutes>1440)||steps==null&&minutes==null)throw Error();
    seen.add(date);return {date,steps,minutes};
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
  modal('Samsung Health',`<p class="kicker">Steps & sleep · optional</p><h3>Android 14 or later</h3>
    <p>In Samsung Health open Settings → Health Connect → App permissions. Allow Samsung Health to write steps and sleep. Open Samsung Health to sync.</p>
    <p>Use the free Repflow Health helper to read up to 14 days. Grant only the permissions you want, then choose Open in Repflow or Save local JSON file. Use your usual Chrome profile.</p>
    <a class="watch secondary wide" href="https://joshuam-dot.github.io/repflow/repflow-health.apk" download>Download Repflow Health · APK</a>
    <p class="hint">Separate Android installation outside Google Play. If you prefer to avoid installing it, use CSV below. No automatic background sync. Link transfers may appear in browser history. A local file avoids that.</p>
    <h3>Import files</h3><p>Select the helper JSON or unpack your Samsung Health personal data download and choose step_daily_trend and sleep CSV files. Choose sleep sessions, not stages.</p>
    <label>Files<input id="health-files" type="file" accept=".csv,.json,text/csv,application/json" multiple required></label>${submit('Review local data')}
    <p class="hint">Only approved daily values go to your diary and activity log. No raw file is kept. Existing values are protected by default. Health data stays outside automatic workout backups.</p>`,async()=>{
    const files=[...$('#health-files').files],box=$('#health-files');
    try{
      if(files.length>4||files.some(f=>f.size>20000000))throw Error();
      const totals=new Map();let csv=false,ignored=0;
      for(const f of files){
        const text=await f.text(),json=/\.json$/i.test(f.name);
        const result=json?{rows:healthRows(JSON.parse(text)),ignored:0}:healthCSV(text,f.name);
        ignored+=result.ignored;csv||=!json;
        for(const row of result.rows){
          const x=totals.get(row.date)||{date:row.date};
          for(const k of ['steps','minutes'])if(row[k]!=null)x[k]=Math.max(row[k],x[k]??0);
          totals.set(row.date,x);
        }
      }
      if(!box.isConnected||!dialog.open)return;
      if(!totals.size)throw Error();
      reviewHealth(healthRows({repflowHealth:1,rows:[...totals.values()]}),csv,ignored);
    }catch{if(box.isConnected)$('#error').textContent='No supported daily records. Choose the helper JSON or up to four unpacked daily totals and sleep session CSVs under 20 MB each.';}
  });
}
// A Chrome handoff can open another window beside the installed app.
window.addEventListener('storage',ev=>{
  if(!ev.newValue||![coachKey,foodKey].includes(ev.key))return;
  try{
    const value=JSON.parse(ev.newValue);
    if(!value.healthRevision)return;
    if(ev.key===coachKey&&value.healthRevision>(prefs.healthRevision||0)){
      prefs.walkSteps=value.walkSteps||{};prefs.healthRevision=value.healthRevision;prefs.healthImported=value.healthImported;
    }else if(ev.key===foodKey&&value.healthRevision>(food.healthRevision||0)){
      for(const [date,x] of Object.entries(value.days))if(x.sleep!=null)foodDay(date,true).sleep=x.sleep;
      food.healthRevision=value.healthRevision;
    }else return;
    if(!dialog.open)render();
  }catch{}
});
function reviewHealth(rows,csv=false,ignored=0){
  if(!rows.length)throw Error();
  const data=[];
  const fields=rows.map(({date,steps,minutes})=>{
    let html='';
    for(const [key,value,old] of [['steps',steps,prefs.walkSteps?.[date]],['sleep',minutes==null?null:round(minutes/60),foodDay(date).sleep]]){
      if(value==null)continue;
      const i=data.push({date,key,value,old})-1;
      const fmt=x=>key==='sleep'?Math.floor(Math.round(x*60)/60)+'h '+Math.round(x*60)%60+'m':x+' steps';
      html+='<label class="checkbox"><input name="take" type="checkbox" value="'+i+'" '+(old==null?'checked':old===value?'disabled':'')+'>'+fmt(value)+(old==null?'':old===value?' · already saved':' · replaces '+fmt(old))+'</label>';
    }
    return '<div class="plan-item"><b>'+date+'</b>'+html+'</div>';
  }).join('');
  modal('Review Samsung totals',`<p>${rows.length} days · only missing values are selected. Tick a replacement to overwrite an existing total. Nothing is added twice.</p>
    <p class="hint">${csv?'CSV sleep is elapsed session time by wake date, including awake periods. Check dates on this device. Device-specific step rows are excluded. Skipped rows · '+ignored:'Sleep is the Samsung Health Connect total from noon to noon. Today’s steps may be incomplete.'}</p>
    <div class="health-scroll">${fields}</div>${submit('Import selected values')}`,form=>{
      const selected=form.getAll('take').map(i=>data[+i]);if(!selected.length)return $('#error').textContent='Select a new value or close to leave your diary unchanged.';
      const backup=[[coachKey,localStorage.getItem(coachKey)],[foodKey,localStorage.getItem(foodKey)]];
      const next=localList(coachKey,structuredClone(prefs)),diary=localList(foodKey,structuredClone(food));
      for(const x of selected){
        const previous=x.key==='steps'?next.walkSteps?.[x.date]:diary.days[x.date]?.sleep;
        if(previous!==x.old)return $('#error').textContent='A value changed in another window. Reopen your transfer to review the latest data.';
      }
      for(const x of selected){
        if(x.key==='steps')(next.walkSteps??={})[x.date]=x.value;
        else (diary.days[x.date]??={items:[],water:0}).sleep=x.value;
      }
      next.healthImported=dateKey();next.healthRevision=Date.now();
      diary.healthRevision=next.healthRevision;
      try{
        localStorage.setItem(coachKey,JSON.stringify(next));localStorage.setItem(foodKey,JSON.stringify(diary));
      }catch{
        for(const [k,v] of backup){if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,v);}
        return $('#error').textContent='Storage full. No values imported.';
      }
      Object.assign(prefs,next);Object.assign(food,diary);dialog.close();render();toast('Imported '+selected.length+' daily values');
    });
}
