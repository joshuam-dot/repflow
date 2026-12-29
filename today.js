'use strict';
const homeParts={check:'Daily check-in',rings:'Progress rings',tools:'Workout tools',list:'Exercise checklist',glance:'Morning briefing'};
function nextSetPreview(e){
  const saved=draftSets(state,e,week()),n=saved.length;
  const plan=targetFor(e,records(state,e.id,week()).previous);
  const adjusted=prefs.liveAdjust&&n>0&&prefs.strongSets?.[detailId(e)]?.[n];
  const target=adjusted||plan?.parts?.[n]||plan;
  const method=state.pendingMethods?.[detailId(e)]?.[n-1];
  return target?(target.manual?'Review load before starting':'Target · '+liveSetText(e,target.kg,target.reps,target.assisted,target.side)):
    n?'Last set · '+liveSetText(e,saved[n-1][0],saved[n-1][1],loadRule(e,week()).mode==='assisted',method):
    'Choose first load · '+range(e)+' reps';
}
function nextSetButton(e,started){
  const n=draftSets(state,e,week()).length,value=nextSetPreview(e);
  return btn('train','<span><small>'+(started?'Resume':'Start workout')+' · Set '+(n+1)+' of '+e.sets+'</small><b>'+esc(e.name)+'</b><span>'+esc(value)+'</span></span>'+icon('play',21),'next-set');
}
function homeModules(){
  const mode=screenLayout();
  const visible=k=>{
    if(!Object.hasOwn(homeParts,k)||(prefs.hiddenHome||['glance']).includes(k))return false;
    if(mode==='simple'||mode==='custom'&&prefs.simpleView)return k==='tools';
    return mode!=='standard'||!['glance','list'].includes(k);
  };
  const order=Array.isArray(prefs.homeOrder)?prefs.homeOrder:Object.keys(homeParts);
  const sections={
    check:()=>prefs.cards?.brief===false?'':dailyPanel(),
    rings:progressRings,
    tools:()=>`<div class="session-tools" ${prefs.cards?.tools===false?'hidden':''}>${clockButton()}${btn('plates',icon('weight',16)+'Plates','toolbtn','Plate calculator')}${btn('budget',icon('timer',16)+(prefs.limits[clockId()]?prefs.limits[clockId()]+' min':'Short on time?'),'toolbtn','Time available')}</div>`,
    list:quickList,glance:()=>briefing(false)
  };
  const date=prefs.logDates?.[clockId()];
  return `${shortcuts()}${widgetStrip()}<div class="today-strip">${btn('today-panel',icon('calendar-days',16)+'Today','textbutton')}${btn('workout-menu',icon('layers',16)+(date?esc(date):'Workout setup'),'textbutton')}</div>
    ${gapDays()>=14?btn('return-plan',gapDays()+' days away · review return plan','secondary wide'):''}
    ${order.filter(visible).map(k=>sections[k]()).join('')}
    <button type="button" class="backup-chip" data-action="check-data">${icon('circle-check',13)}<span data-health>${esc(window.repflowCloud?.health?.()||'On this device only')}</span></button>`;
}
function homeLayout(){
  const order=[...new Set([...(prefs.homeOrder||[]),...Object.keys(homeParts)])].filter(k=>Object.hasOwn(homeParts,k));
  const hidden=new Set(prefs.hiddenHome||['glance']);
  modal('Home layout',`<p>Reorder cards under the workout banner. The full set of tools remains available under More.</p>
    <div id="home-parts"></div><label class="checkbox"><input name="simple" type="checkbox" ${prefs.simpleView?'checked':''}>In Custom, show only workout tools and lifts</label>
    ${submit('Save layout')}${btn('profile','Colours & appearance','secondary wide')}`,data=>{
      prefs.homeOrder=order;prefs.hiddenHome=[...hidden];prefs.simpleView=data.has('simple');storePrefs();dialog.close();render();
    });
  const draw=()=>{
    $('#home-parts').innerHTML=order.map((k,i)=>'<div class="line"><label class="checkbox"><input type="checkbox" data-section="'+k+'" '+(hidden.has(k)?'':'checked')+'>'+homeParts[k]+'</label>'+btn('raise-card:'+i,'↑','toolbtn','Move up',!i)+btn('lower-card:'+i,'↓','toolbtn','Move down',i===order.length-1)+'</div>').join('');
    dialog.querySelectorAll('[data-section]').forEach(c=>c.onchange=()=>{if(c.checked)hidden.delete(c.dataset.section);else hidden.add(c.dataset.section);});
    $('#home-parts').querySelectorAll('button').forEach(b=>b.onclick=()=>{
      const [a,s]=b.dataset.action.split(':'),i=+s,j=i+(a==='raise-card'?-1:1);
      [order[i],order[j]]=[order[j],order[i]];draw();
    });
  };draw();
}
function briefing(full){
  const date=dateKey(),d=foodDay(date),goals=dayTargets(date);
  const stats=activityStats(),ready=readiness(),due=scheduledNext(),rest=due&&due.date!==date;
  const h=new Date().getHours(),goal=stats.target;
  const remainingFood=['kcal','protein'].filter(k=>goals[k]).map(k=>round(goals[k]-mealTotal(d.items,k))+(k==='kcal'?' kcal':' g protein'));
  if(food.budget)remainingFood.push(money(food.budget-mealTotal(d.items,'cost'))+(d.items.some(x=>x.cost==null)?' partial':''));
  const items=pendingOrder().map(i=>session()[i]).map(e=>{
    const target=targetFor(e,records(state,e.id,week()).previous);
    return {e,target};
  });
  const time=d.sleep==null?'—':Math.floor(Math.round(d.sleep*60)/60)+'h '+Math.round(d.sleep*60)%60+'m';
  const current=due&&(due.w!==week()||due.d!==day());
  return `<section class="briefing">
    <div class="kicker">${dayLabel(date)} · ${esc(gymProfile()?.name||'Default gym')}</div>
    <h3>Good ${h<12?'morning':h<18?'afternoon':'evening'}${prefs.firstName?', '+esc(prefs.firstName):''}</h3>
    <p>${stats.done>=goal?'Weekly session goal reached.':stats.done?goal-stats.done+' more sessions to your weekly goal.':'Start your week with a logged session.'} ${stats.records} PRs this month.</p>
    <progress class="long-bar" max="${goal}" value="${Math.min(goal,stats.done)}"></progress>
    <div class="line"><small>Weekly sessions</small><b>${stats.done} / ${goal}</b></div>
    <div class="three-stats"><div><b>${time}</b><small>Sleep</small></div><div><b>${prefs.walkSteps?.[date]??'—'}</b><small>Steps</small></div><div><b>${ready==null?'—':ready+'%'}</b><small>Check-in</small></div></div>
    ${rest?'<p>Next scheduled · '+dayLabel(due.date)+' · '+nameOfDay(due.d)+'</p>':''}
    ${current?btn('due','Open scheduled session · W'+due.w+' '+nameOfDay(due.d),'secondary wide'):''}
    <h3>${current||!due?'Selected · ':rest?'Next · ':''}${nameOfDay(day())} · W${week()}</h3>
    <p>${finishForecast()} · ${esc(sessionAdvice())}</p>
    ${items.slice(0,full?items.length:2).map(({e,target})=>'<div class="target"><span>'+esc(e.name)+'</span><strong>'+(target?.manual?'Review load':targetText(e,target))+'</strong></div>').join('')||'<p>Workout complete.</p>'}
    ${ready!=null&&ready<50?btn('review-day','Review lighter options','secondary wide'):full?btn('review-day','Open today’s plan','secondary wide'):''}
    <h3 class="spaced">Remaining today</h3><p>${remainingFood.join(' · ')||'Set your own nutrition targets to see remaining totals.'}</p>
    ${(prefs.activities||[]).filter(x=>x.date===date).map(x=>'<p>'+esc(x.type)+' · '+Number(x.minutes)+' min · '+(x.planned?'planned':'logged')+'</p>').join('')}
    ${full?'<div class="feature-grid">'+btn('health-import','Samsung Health','toolbtn')+btn('readiness','Check in','toolbtn')+btn('home-layout','Home layout','toolbtn')+btn('performance','Performance','toolbtn')+'</div>':''}
    </section>`;
}
function todayPanel(){modal('Today',briefing(true));}
function celebrateSet(e){
  if(!prefs.celebrate||prefs.motion===false)return;
  const done=nextExercise()<0&&completed(day())===session().length;
  const pr=liftMilestones(state.history.filter(x=>sameMachine(e,x)),e.id,week()).record;
  if(!pr&&!done)return;
  setTimeout(()=>{
    const badge=document.createElement('div');badge.className='celebrate-result';badge.setAttribute('role','status');
    const chain=pr&&done?prChain():0;
    badge.textContent=(chain>1?chain+' PR workouts in a row! · ':'')+(pr?'★ Personal best · '+e.name:'')+(done?(pr?' · ':'')+'Workout complete!':'');
    (dialog.open?dialog:document.body).append(badge);setTimeout(()=>badge.remove(),2400);
  },25);
}
