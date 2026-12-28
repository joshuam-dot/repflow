'use strict';
const cardioTypes=['Run','Walk','Cycle','Row','Treadmill run','Treadmill walk','Mobility','Stretch'];
function cardioHome(){
  const rows=prefs.activities||[],today=dateKey(),start=monday(today),goals=prefs.cardioGoals||{};
  const weekRows=rows.filter(x=>!x.planned&&x.date>=start&&x.date<=today&&cardioTypes.indexOf(x.type)<6);
  const steps=Object.entries(prefs.walkSteps||{}).filter(([d])=>d>=start&&d<=today).reduce((s,[d,v])=>s+v,0);
  const sum=k=>round(weekRows.reduce((a,x)=>a+x[k],0));
  const sorted=rows.map((x,i)=>({...x,i})).sort((a,b)=>b.date.localeCompare(a.date));
  modal('Cardio & steps',`<p class="kicker">Week of ${dayLabel(start)}</p>
    <div class="three-stats">${[['min',sum('minutes'),'minutes'],['km',sum('km'),'km'],['steps',steps,'steps']].map(([title,value,k])=>'<div><b>'+value+'</b><small>'+title+(goals[k]?' / '+Number(goals[k]):'')+'</small></div>').join('')}</div>
    <div class="feature-grid">${btn('activity-add','Log or plan','toolbtn')}${btn('walk-goals','Steps & goals','toolbtn')}${btn('intervals','Interval timer','toolbtn')}${btn('recovery-day','Recovery day','toolbtn')}</div>
    ${btn('health-import','Samsung Health · steps & sleep','secondary wide')}<h3 class="spaced">Trends</h3><div class="fields"><label>Activity<select id="sport">${cardioTypes.map(t=>'<option>'+t+'</option>').join('')}</select></label>
    <label>Metric<select id="metric"><option>Distance</option><option>Duration</option><option>Pace</option></select></label></div>
    <div id="activity-plot"></div><div id="run-records"></div>
    <h3 class="spaced">Schedule & history</h3>${sorted.map(x=>btn('sport-edit:'+x.i,esc(x.date)+' · '+esc(x.type)+' · '+Number(x.minutes)+' min · '+Number(x.km)+' km'+(x.planned?' · planned':''),'secondary wide')).join('')||'<p>No activities logged.</p>'}
    ${btn('future','Training calendar','textbutton wide')}`);
  const draw=()=>{
    const type=$('#sport').value,metric=$('#metric').selectedIndex;
    const matches=sorted.filter(x=>x.type===type&&!x.planned).reverse();
    const points=matches.filter(x=>!metric||metric===1||x.km).map(x=>({date:x.date,v:[x.km,x.minutes,x.minutes/x.km][metric]}));
    plot($('#activity-plot'),points,['km','min','min/km'][metric]);
    const timed=matches.filter(x=>x.km&&x.minutes);
    $('#run-records').textContent=timed.length?'Longest · '+Math.max(...timed.map(x=>x.km))+' km · Fastest average · '+round(Math.min(...timed.map(x=>x.minutes/x.km)))+' min/km':'Log a distance and time to see records.';
  };
  $('#sport').onchange=$('#metric').onchange=draw;draw();
  $('[data-action=activity-add]').onclick=()=>editActivity();
  sorted.forEach(x=>$('[data-action="sport-edit:'+x.i+'"]').onclick=()=>editActivity(x.i));
  $('[data-action=walk-goals]').onclick=()=>{
    modal('Steps & weekly goals',`<label>Date<input type="date" name="date" max="${today}" value="${today}" required></label>
      <label>Daily step count${number('count',Number(prefs.walkSteps?.[today]||0),0,200000)}</label>
      <h3>Weekly goals · 0 disables</h3><div class="fields">${['minutes','km','steps'].map(k=>'<label>'+k+number(k,Number(goals[k]||0),0,2000000,k==='km'?.01:1)+'</label>').join('')}</div>${submit('Save goals & steps')}`,data=>{
      (prefs.walkSteps??={})[data.get('date')]=+data.get('count');
      prefs.cardioGoals={minutes:+data.get('minutes'),km:+data.get('km'),steps:+data.get('steps')};storePrefs();cardioHome();
    });
    $('#dialog [name=date]').onchange=ev=>$('#dialog [name=count]').value=prefs.walkSteps?.[ev.target.value]||0;
  };
}
function editActivity(i){
  const x=prefs.activities?.[i]||{};
  modal('Activity',`<label>Type<select name="sport">${cardioTypes.map(t=>'<option '+(x.type===t?'selected':'')+'>'+t+'</option>').join('')}</select></label>
    <label>Date<input name="date" type="date" value="${esc(x.date||dateKey())}" required></label>
    <div class="fields"><label>Minutes${number('minutes',Number(x.minutes||20),.01,1440,.01)}</label><label>Distance (km)${number('km',Number(x.km||0),0,2000,.01)}</label></div>
    <div class="fields" id="tread-fields"><label>Speed (km/h)${number('speed',Number(x.speed||0),0,100,.01)}</label><label>Incline (%)${number('incline',Number(x.incline||0),-30,60,.01)}</label></div>
    <label class="checkbox"><input name="planned" type="checkbox" ${x.planned?'checked':''}> Planned · untick to complete</label>
    ${submit('Save activity')}${x.type?btn('delete-activity','Remove activity','danger wide'):''}`,data=>{
      const type=data.get('sport'),tread=type.startsWith('Treadmill'),date=data.get('date');
      const item={date,type,minutes:+data.get('minutes'),km:+data.get('km'),planned:data.has('planned')||date>dateKey(),speed:tread?+data.get('speed'):0,incline:tread?+data.get('incline'):0};
      if(x.type)prefs.activities[i]=item;else (prefs.activities??=[]).push(item);
      storePrefs();cardioHome();
    });
  const type=$('#dialog [name=sport]');type.onchange=()=>$('#tread-fields').hidden=!type.value.startsWith('Treadmill');type.onchange();
  if(x.type)$('[data-action=delete-activity]').onclick=()=>{if(confirm('Delete activity?')){prefs.activities.splice(i,1);storePrefs();cardioHome();}};
}
function intervals(){
  modal('Interval timer',`<div class="fields"><label>Work (s)${number('work',30,1,3600)}</label><label>Rest (s)${number('rest',30,0,3600)}</label><label>Rounds${number('rounds',8,1,100)}</label></div>
    <p>Keep this screen open. Closing the timer ends the intervals.</p>${submit('Start intervals')}`,data=>{
    const work=+data.get('work'),rest=+data.get('rest'),rounds=+data.get('rounds'),cycle=work+rest;
    const total=cycle*rounds-rest;
    let start=Date.now(),pause=0,last='';
    modal('Intervals',`<div class="interval-face"><h3 id="phase"></h3><strong id="interval-face"></strong></div>${btn('interval-pause','Pause','secondary wide')}${btn('cardio','Back to cardio','textbutton wide')}`);
    const face=$('#interval-face'),button=$('[data-action=interval-pause]');
    button.onclick=()=>{if(pause){start+=Date.now()-pause;pause=0;}else pause=Date.now();button.textContent=pause?'Resume':'Pause';};
    const timer=setInterval(()=>{
      if(!dialog.open||!face.isConnected)return clearInterval(timer);
      const elapsed=Math.floor(((pause||Date.now())-start)/1000),pos=elapsed%cycle;
      const title=elapsed>=total?'Complete':(pos<work?'Work':'Rest')+' · '+(1+Math.floor(elapsed/cycle))+' / '+rounds;
      if(last&&title!==last)alertRest();last=title;
      $('#phase').textContent=title;
      face.textContent=(elapsed>=total?0:(pos<work?work:cycle)-pos)+' s';
      if(elapsed>=total){clearInterval(timer);button.hidden=true;}
    },150);
  });
}
function recoveryDay(){
  const list=prefs.mobility||[],today=dateKey();
  modal('Recovery day',`<p>${dayLabel(today)} · ${list.filter(x=>x.done===today).length}/${list.length} completed</p>
    ${list.map((x,i)=>'<div class="plan-item"><b>'+esc(x.name)+'</b><p>'+esc(x.type)+' · '+Number(x.minutes)+' min</p><div class="line">'+btn('done-routine:'+i,x.done===today?'✓ Done':'Mark done','toolbtn','',x.done===today)+btn('del-routine:'+i,'Remove','textbutton')+'</div></div>').join('')||'<p>Build a repeatable list of your own stretches and mobility drills.</p>'}
    <label>Routine / movement<input name="name" maxlength="70" required></label><div class="fields"><label>Type<select name="type"><option>Mobility</option><option>Stretch</option></select></label><label>Minutes${number('minutes',5,1,240)}</label></div>
    ${submit('Add to routine')}${btn('intervals','Interval timer','secondary wide')}${btn('cardio','Activity log','secondary wide')}`,data=>{
    const name=data.get('name').trim();if(!name)return;
    (prefs.mobility??=[]).push({name,type:data.get('type'),minutes:+data.get('minutes')});storePrefs();recoveryDay();
  });
  list.forEach((x,i)=>{
    $('[data-action="done-routine:'+i+'"]').onclick=()=>{
      x.done=today;(prefs.activities??=[]).push({type:x.type,name:x.name,minutes:x.minutes,km:0,date:today});storePrefs();recoveryDay();
    };
    $('[data-action="del-routine:'+i+'"]').onclick=()=>{list.splice(i,1);storePrefs();recoveryDay();};
  });
}
