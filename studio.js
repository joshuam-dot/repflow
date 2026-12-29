'use strict';

const swatches=['#ff6935','#67d2a1','#65bbff','#c49aff','#f5d05a','#ff82aa','#bbef93','#ff916d','#85e0e7','#e7d3ae'];
function pulse(){if(prefs.haptics)navigator.vibrate?.(32);}
function applyLook(){
  const root=document.documentElement;root.classList.toggle('easy-reach',!!prefs.bigControls);root.classList.toggle('simple-view',screenLayout()==='custom'&&!!prefs.simpleView);
  root.style.setProperty('--orange',[...swatches,...awardColours].includes(prefs.accent)?prefs.accent:swatches[0]);
  for(const k of ['oled','compact','motion'])root.classList.toggle('studio-'+k,k==='motion'?prefs.motion!==false:!!prefs[k]);
}
function profilePanel(){
  const s=activityStats();
  const toggle=(key,label)=>`<label class="checkbox"><input type="checkbox" name="${key}" ${(key==='motion'?prefs.motion!==false:prefs[key])?'checked':''}>${label}</label>`;
  modal('Profile & appearance',`<section class="profile-id"><b>${esc(prefs.firstName||'Repflow athlete')}</b><span>${split()}-day program · ${s.sessions.length} sessions · ${s.prs.length} records</span></section>
    <label>First name<input name="name" value="${esc(prefs.firstName||'')}" maxlength="24"></label>
    <h3 class="spaced">Accent colour</h3>
    <div class="palette">${swatches.map((c,i)=>`<label><input aria-label="${['Orange','Mint','Sky','Lilac','Gold','Rose','Lime','Coral','Ice','Sand'][i]}" type="radio" name="accent" value="${c}" ${(prefs.accent||swatches[0])===c?'checked':''}><span style="background:${c}"></span></label>`).join('')}</div>
    ${toggle('oled','OLED black background')}${toggle('compact','Compact workout cards')}${toggle('full','Full-screen set tracker')}${toggle('motion','Screen transitions')}${toggle('haptics','Vibrate on save where supported')}
    <h3>Dashboard cards</h3>${[['brief','Check-in and coaching'],['tools','Clock, plates and time budget'],['forecast','Next week'],['rings','Weekly progress rings']].map(([k,n])=>`<label class="checkbox"><input name="card" value="${k}" type="checkbox" ${prefs.cards?.[k]!==false?'checked':''}>${n}</label>`).join('')}
    ${submit('Save profile')}`,data=>{
      for(const k of ['oled','compact','full','motion','haptics'])prefs[k]=data.has(k);
      prefs.firstName=data.get('name').trim();prefs.accent=data.get('accent');
      prefs.cards=Object.fromEntries(['brief','tools','forecast','rings'].map(k=>[k,data.getAll('card').includes(k)]));
      if(storePrefs()){dialog.close();render();}
    });
}
function progressRings(){
  if(prefs.cards?.rings===false)return '';
  const s=activityStats(),list=session(),total=list.reduce((n,e)=>n+e.sets,0);
  const saved=list.reduce((n,e)=>n+(records(state,e.id,week()).current?.reps.filter(Boolean).length??draftSets(state,e,week()).filter(x=>x[1]>0).length),0);
  const challenge=prefs.challenge?.[split()+'-'+s.month]||s.target*4;
  return `<div class="activity-rings">${[[saved,total,'Sets','review-day'],[s.done,s.target,'Week','weekly-coach'],[s.count,challenge,'Month','awards']].map(([a,b,label,action],i)=>btn(action,`<svg viewBox="0 0 44 44" width="36" height="36" aria-hidden="true"><circle cx="22" cy="22" r="17" stroke="#37383e"/><circle cx="22" cy="22" r="17" stroke="${['var(--orange)','#66d8b0','#8bbfff'][i]}" pathLength="100" stroke-dasharray="${Math.min(100,100*a/b)} 100" stroke-linecap="round"/></svg><span>${label}<b>${a} / ${b}</b></span>`,'ring-button')).join('')}</div>`;
}
function yearView(offset=0){
  const map={};
  for(const r of state.history)if(r.reps.some(Boolean)){const d=dayOf(r);map[d]=(map[d]||0)+r.reps.filter(Boolean).length;}
  const months=Array.from({length:12},(_,i)=>monthKey(offset+i-11));
  modal('Training year',`<div class="line">${btn('year-back','‹','toolbtn','Prior 12 months')}<b>${months[0]} – ${months.at(-1)}</b>${btn('year-next','›','toolbtn','Next 12 months',!offset)}</div>
    <p>Both programs · tap a coloured date to review it.</p>
    <div class="year-grid">${months.map(m=>{
      const key=m+'-01',date=localDay(key),count=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
      return `<section><h3>${date.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</h3><div class="mini-calendar">${'<span></span>'.repeat((date.getDay()+6)%7)}${Array.from({length:count},(_,i)=>{
        const day=shiftDate(key,i);return btn('heat-day:'+localDay(day).getTime(),i+1,map[day]?'trained':'',day+' · '+(map[day]||0)+' sets',!map[day]);
      }).join('')}</div></section>`;
    }).join('')}</div>`);
  $('[data-action="year-back"]').onclick=()=>yearView(offset-12);
  $('[data-action="year-next"]').onclick=()=>yearView(offset+12);
}
document.addEventListener('click',ev=>{
  const segment=ev.target.closest('[data-muscle]');
  if(segment)muscleAnalysis(+segment.dataset.muscle);
});
document.addEventListener('input',ev=>{
  if(ev.target.id==='turn-map')$('.anatomy').style.transform='rotateY('+ev.target.value+'deg)';
});
function studioAction(a,i){
  switch(a){
    case 'profile':return profilePanel();
    case 'year':return yearView();
    case 'weekly-coach':return weeklyReview(page==='insights'?viewedWeek:latestWeek()||week());
    case 'muscle':return muscleAnalysis(i);
    case 'deload':return deload(i||week());
    case 'blocks':return blocks();
    case 'transformation':return transformation().catch(journalError);
    case 'skip-photo':prefs.photoSnooze=monthKey();storePrefs();return render();
    case 'wipe':return photoWipe().catch(journalError);
    case 'recipe':return recipeBuilder();
    case 'scan':return scanFood();
    case 'meal-week':return mealWeek();
    case 'pantry':return pantry();
    case 'supplements':return supplementList();
    case 'taken':return takeSupplement(i);
    case 'transfer':return transferCentre();
    case 'trash':return recycleBin();
    case 'duplicates':return detectDuplicates();
    case 'seal':case 'unseal':return encryptedFile(a==='unseal');
  }
}
