'use strict';

const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const localDay=s=>new Date(s+'T12:00:00');
function shiftDate(s,n) {
  const d=localDay(s);d.setDate(d.getDate()+n);return dateKey(d);
}
const dayLabel=s=>localDay(s).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
function advanceDate(item) {
  const last=item.d===split()-1;
  const d=last?0:item.d+1;
  const gap=calendar[split()].indexOf(d)-calendar[split()].indexOf(item.d)+(last?7:0);
  return {d,w:item.w+Number(last),date:availableDate(shiftDate(item.date,gap))};
}
function scheduledNext(today=dateKey()) {
  const plan=prefs.dates[split()];
  if(!plan) return null;
  let item={...plan};
  // Follow the workout order, including rest gaps, regardless of browsing position.
  for(let n=0;n<=state.history.length;n++) {
    const rows=session(item.d,item.w).map(e=>records(state,e.id,item.w).current);
    const short=state.short?.[split()+'-'+item.d+'@'+item.w];
    if(!short && rows.some(r=>!r)) break;
    const actual=dateKey(new Date(Math.max(short||0,...rows.filter(Boolean).map(r=>r.time))));
    if(actual>item.date) item.date=actual;
    item=advanceDate(item);
  }
  item.missed=item.date<today;
  item.date=availableDate(item.missed?today:item.date);
  if(item.date>today)item.missed=false;
  return item;
}
function reminderStrip() {
  const item=scheduledNext();
  const sunday=new Date().getDay()===0;
  const w=latestWeek();
  if(!item && !(sunday&&w)) return '';
  const report=sunday&&w?weeklyData(w):null;
  return `<div class="notices">
    ${item?btn('due',icon('calendar-days',16)+(item.missed?'Moved to today':item.date===dateKey()?'Due today':dayLabel(item.date))+' · '+nameOfDay(item.d)+' · W'+item.w+icon('arrow-right',15),'toolbtn'):''}
    ${report?btn('weekly-coach',icon('activity',16)+'Sunday report · '+report.done+'/'+split()+' workouts · '+fmtKg(report.total)+icon('arrow-right',15),'toolbtn'):''}
  </div>`;
}
function planningPanel() {
  let item=scheduledNext();
  const list=[];
  if(item) for(let i=0;i<split();i++) {
    list.push(`<div class="target"><span>${dayLabel(item.date)} · W${item.w}</span><strong>${nameOfDay(item.d)}</strong></div>`);
    item=advanceDate(item);
  }
  return `<section class="panel planning"><div class="row"><h2>Training schedule</h2>${btn('schedule-setup',item?'Edit dates':'Set dates','textbutton')}</div>
    ${item?list.join('')+btn('calendar-file',icon('download',16)+'Calendar reminders','secondary wide'):'<p>Set your next workout date for automatic catch-up and reminders.</p>'}
    ${item?'<p class="hint">Dates shift after missed days. The program below shows the original weekly pattern.</p>':''}</section>`;
}
function notificationCapable() {
  return location.protocol!=='file:' && 'serviceWorker' in navigator && !!window.Notification?.requestPermission;
}
let checkingReminder=false,lastCheck=0,lastDay='';
async function checkReminder(force=false) {
  if(checkingReminder||(!force&&Date.now()-lastCheck<15000)) return;
  lastCheck=Date.now();
  const now=new Date(),today=dateKey(now);
  if(lastDay && lastDay!==today && !dialog.open) {
    if(page==='nutrition'&&diaryDate===lastDay)diaryDate=today;
    if(['workout','nutrition','insights'].includes(page)) render();
  }
  lastDay=today;
  const plan=prefs.dates[split()];
  if(!plan?.notify || !notificationCapable() || Notification.permission!=='granted' || isRunning()) return;
  const tag=today+'-'+plan.time;
  if(plan.sent===tag || now.toTimeString().slice(0,5)<plan.time) return;
  const item=scheduledNext(today);
  if(item.date!==today) return;
  checkingReminder=true;
  try {
    const reg=await navigator.serviceWorker.getRegistration();
    if(!reg?.active) return;
    await reg.showNotification('Repflow · workout due',{body:nameOfDay(item.d)+' · Week '+item.w,tag:'repflow-workout',icon:'./icon-192.png'});
    plan.sent=tag;storePrefs();
  } catch { /* The due card remains available with notifications muted. */ }
  finally {checkingReminder=false;}
}
function scheduleSetup() {
  const plan=prefs.dates[split()],next=scheduledNext();
  modal('Training schedule',`<p>Choose the first workout to schedule in your ${split()}-day program. Unfinished sessions move to today, keeping the rest gaps between workouts.</p>
    <div class="fields"><label>Week${number('startweek',next?.w||week(),1,99999)}</label>
    <label style="grid-column:span 2">Workout<select name="startday">${plans[split()].map((_,i)=>`<option value="${i}" ${i===(next?.d??day())?'selected':''}>${nameOfDay(i)}</option>`).join('')}</select></label></div>
    <label>Start date<input type="date" name="date" required min="2000-01-01" max="2099-12-31" value="${next?.date||dateKey()}"></label>
    <label>Reminder time<input type="time" name="time" required value="${plan?.time||'17:00'}"></label>
    ${notificationCapable()?'<label class="checkbox"><input type="checkbox" name="notify" '+(plan?.notify&&Notification.permission==='granted'?'checked':'')+'> Phone notification while Repflow runs</label>':''}
    <p class="hint">Repflow shows due workouts when open. For alerts with the app closed, import the reminder file into your calendar. It contains four weeks of dates. Replace old events if dates change.</p>
    ${submit('Save schedule')}${plan?btn('off-schedule','Turn off schedule','secondary wide'):''}`,async data=>{
      let notify=false;
      if(data.has('notify') && notificationCapable()) {
        try {notify=(await Notification.requestPermission())==='granted';} catch {}
      }
      prefs.dates[split()]={w:+data.get('startweek'),d:+data.get('startday'),date:data.get('date'),time:data.get('time'),notify,sent:plan?.sent};
      storePrefs();changePage('program');checkReminder(true);
      if(data.has('notify')&&!notify) toast('Notifications blocked · schedule saved');
    });
}
function calendarFile() {
  let item=scheduledNext();
  if(!item) return;
  const time=prefs.dates[split()].time.replace(':','')+'00';
  const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Repflow//Training//EN','CALSCALE:GREGORIAN'];
  for(let n=0;n<split()*4;n++) {
    lines.push('BEGIN:VEVENT','UID:repflow-'+split()+'-'+item.w+'-'+item.d+'@joshuam-dot.github.io','DTSTAMP:'+stamp,
      'DTSTART:'+item.date.replaceAll('-','')+'T'+time,'DURATION:PT1H','SUMMARY:Repflow - '+nameOfDay(item.d)+' W'+item.w,
      'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Repflow workout','TRIGGER:PT0S','END:VALARM','END:VEVENT');
    item=advanceDate(item);
  }
  lines.push('END:VCALENDAR','');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}));
  link.download='repflow-'+split()+'-day.ics';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  modal('Calendar reminders','<p>Import the downloaded .ics file into a calendar that supports it. Google Calendar imports files on a computer under Settings → Import & export.</p><p>Check that notifications are enabled for the imported events. Your calendar controls the alerts. Re-export after schedule changes or four weeks. Imported events do not sync.</p>'+btn('close','Got it','primary wide'));
}
function priorityPlan() {
  if(finishTime()!=null)return minutePlan(Math.max(0,(finishTime()-Date.now())/60000)).keep;
  const limit=prefs.limits[clockId()];
  const list=session(),order=list.map((_,i)=>i);
  if(!limit) return order;
  // Keep unfinished sets and main lifts first. Count a pair as a single block.
  const rank=i=>draftSets(state,list[i],week()).length?-1:list[i].from?1:0;
  order.sort((a,b)=>rank(a)-rank(b));
  const selected=[];
  let left=limit-4;
  for(const i of order) {
    if(selected.includes(i)) continue;
    const partner=partnerIndex(list[i]);
    const group=rotateGroup(i);
    const block=group.includes(i)?group:partner<0?[i]:[i,partner];
    const cost=block.reduce((sum,j)=>sum+1+list[j].sets*(.75+(restSeconds(list[j])/60)),0);
    if(!selected.length || rank(i)<0 || cost<=left) {selected.push(...block);left-=cost;}
  }
  return selected;
}
function timePlan() {
  const limit=prefs.limits[clockId()];
  modal('Time available',`<p>Week ${week()} · ${nameOfDay(day())}</p>
    <label>Minutes for this session${number('minutes',limit||30,5,240)}</label>
    <p class="hint">A rough budget includes four minutes to prepare, a minute per exercise and 45 seconds per set plus rest. Start workout will prioritise saved sets, then main lifts in program order. Pairs stay together. You can still log any exercise.</p>
    ${submit('Prioritise workout')}${limit?btn('clear-budget','Use full workout','secondary wide'):''}`,data=>{
      prefs.limits[clockId()]=+data.get('minutes');
      storePrefs();dialog.close();render();
    });
}
function budgetStrip() {
  const limit=prefs.limits[clockId()];
  if(!limit && !state.short?.[clockId()]) return '';
  const plan=priorityPlan();
  return `<div class="budget">${state.short?.[clockId()]?'Short workout saved':limit+' min · '+plan.length+' priority exercises'} ${btn('budget','Edit','textbutton')}
    ${!state.short?.[clockId()] && nextExercise()<0 && completed(day())<session().length?btn('short-finish','Finish short workout','primary wide'):''}</div>`;
}
function plannerAction(action) {
  if(action==='schedule-setup') scheduleSetup();
  if(action==='calendar-file') calendarFile();
  if(action==='off-schedule') {delete prefs.dates[split()];storePrefs();dialog.close();render();}
  if(action==='due') {
    const item=scheduledNext();if(!item) return;
    if(item.d!==day() || item.w!==week()) stopClock();
    state.positions[split()]=[item.w,item.d];page='workout';save();window.scrollTo(0,0);
  }
  if(action==='budget') timePlan();
  if(action==='clear-budget') {delete prefs.limits[clockId()];storePrefs();dialog.close();render();}
  if(action==='short-finish' && completed(day())) {
    const before=structuredClone(state);
    (state.short??={})[clockId()]=Date.now();
    stopClock();save('Short session saved · remaining lifts unlogged',before);
  }
}
