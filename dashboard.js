'use strict';
const rfWidgets=[['sleep-report','Sleep'],['calendar-plus','Today’s steps'],['meal-auto','Protein'],['scorecard','This month'],['training-review','Current streak'],['accessory-lab','Weekly gaps']];
function barSeries(values){
  if(!values.some(Number.isFinite))return '<p>No readings yet.</p>';
  const max=Math.max(1,...values.filter(Number.isFinite));
  return '<div class="flow-bars" role="img" aria-label="'+esc(values.map(v=>v??'missing').join(', '))+'">'+values.map(x=>'<i title="'+esc(x??'Missing')+'" style="height:'+(Number.isFinite(x)?Math.max(2,Math.round(100*x/max)):0)+'%"></i>').join('')+'</div>';
}
function widgetStrip(){
  const widgets=prefs.rfWidgets||[],date=dateKey();
  let body='';
  if(screenLayout()!=='simple'&&widgets.length){
    const stats=activityStats(),d=foodDay(date);
    const values=[d.sleep!=null?d.sleep+' h':'Check in',prefs.walkSteps?.[date]??'—',mealTotal(d.items,'protein')+' g',stats.count+' sessions',stats.streak+' wk',deficitList().length+' groups'];
    body='<div class="feature-grid">'+rfWidgets.map(([a,t],i)=>widgets.includes(i)?btn(a,'<span>'+t+'<b>'+esc(values[i])+'</b></span>','toolbtn rf-widget'):'').join('')+'</div>';
  }
  const tip=fatigueSummary(),span=reviewWeeks();
  if(tip)body+=btn('training-review',esc(tip),'secondary wide');
  else if(week()%span===0&&state.history.some(r=>r.split===split()&&r.week===week()))body+=btn('training-review','Block review · week '+week(),'secondary wide');
  return body;
}
function widgetEditor(){
  modal('Home widgets',`<p>Choose what you want under the workout banner.</p>
    ${rfWidgets.map(([a,t],i)=>'<label class="checkbox"><input type="checkbox" name="widget" value="'+i+'" '+(prefs.rfWidgets?.includes(i)?'checked':'')+'>'+t+'</label>').join('')}
    <label class="checkbox"><input type="checkbox" name="small" ${prefs.shortNav?'checked':''}>Short navigation in Custom · Workout, Nutrition, More</label>
    <label class="checkbox"><input type="checkbox" name="covers" ${prefs.covers?'checked':''}>Use local setup photos on exercise cards</label>
    <label class="checkbox"><input type="checkbox" name="collapse" ${prefs.collapseTools?'checked':''}>Collapsible More sections</label>
    <label>Theme<select name="skin">${['Original','Deep blue','Forest','Plum'].map((x,i)=>'<option value="'+i+'" '+(i===prefs.skin?'selected':'')+'>'+x+'</option>').join('')}</select></label>
    ${submit('Save widgets & theme')}${btn('layout-plus','Display & shortcuts','secondary wide')+btn('home-layout','Arrange workout panels','secondary wide')}`,f=>{
      Object.assign(prefs,{rfWidgets:f.getAll('widget').map(Number),shortNav:f.has('small'),covers:f.has('covers'),collapseTools:f.has('collapse'),skin:+f.get('skin')});storePrefs();dialog.close();render();
  });
}
function refreshDashboard(){
  document.documentElement.dataset.skin=Number(prefs.skin)||0;
  document.documentElement.classList.toggle('rf-small',navOrder(navRows).length===3);
  document.documentElement.dataset.layout=screenLayout();
  if(page!=='workout'||!prefs.covers)return;
  const list=session();
  document.querySelectorAll('.lift[data-index]').forEach(async card=>{
    const e=list[+card.dataset.index],box=card.querySelector('.thumb');if(!e||!box)return;
    try{
      const file=await journalStore('illustrations','get','lift-'+e.id);
      if(!box.isConnected||!file)return;
      const url=URL.createObjectURL(file),img=new Image();
      img.alt=e.name;img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;box.replaceChildren(img);
    }catch{}
  });
}
function yearActivity(month){
  const dates=new Set(allTraining().filter(x=>successfulSets(x)>0).map(dayOf));
  const year=month.slice(0,4),count=[...dates].filter(d=>d.startsWith(year)).length;
  const groups=Array.from({length:12},(_,i)=>{
    const m=year+'-'+String(i+1).padStart(2,'0');
    return [...dates].filter(d=>d.startsWith(m)).length;
  });
  const recent=allTraining().filter(x=>dayOf(x).startsWith(month));
  const sets=regions.map((_,j)=>round(recent.reduce((n,x)=>n+successfulSets(x)*(Number(credits(x)[j])||0)/100,0)));
  const peak=Math.max(1,...sets);
  return '<details class="checklist"><summary>'+year+' · '+count+' days trained</summary>'+barSeries(groups)+'<p>Training days · January to December</p><p>'+groups.join(' · ')+'</p></details>'+
    '<details class="checklist"><summary>Muscle heatmap · '+month+'</summary><p>All plans · credited sets, including accessory contributions</p><div class="region-heat">'+regions.map((n,i)=>'<span style="--heat:'+Math.round(65*sets[i]/peak)+'%">'+n+'<b>'+sets[i]+'</b></span>').join('')+'</div></details>';
}
function dayContext(d){
  const day=foodDay(d),items=food.prepSchedule?.[d]||[],readings=prefs.healthDays?.[d]||{};
  const details=[day.sleep!=null?day.sleep+' h sleep':'',day.energy!=null?'Energy '+day.energy+'/4':'',prefs.walkSteps?.[d]!=null?prefs.walkSteps[d]+' steps':'',readings.resting?readings.resting+' bpm resting':''].filter(Boolean);
  return (details.length?'<p>'+esc(details.join(' · '))+'</p>':'')+(items.length?'<p>Prep · '+items.map(x=>esc(x.name)+' × '+Number(x.qty)).join(' · ')+'</p>':'');
}
function coachLiftReply(q,movements){
  const normalize=s=>toolWords(s.replace(/[?!.:,]/g,' ')).join(' ');
  const query=normalize(q);
  if(!query)return '';
  const dayNumber=q.match(/\bday\s*(\d+)\b/)?.[1];
  const partial=normalize(q.replace(/\bday\s*\d+\b/,' '));
  const named=movements.filter(({e})=>{
    const name=normalize(e.name);
    return name&&(query===name||name.length>=3&&(' '+query+' ').includes(' '+name+' '));
  });
  const longest=Math.max(0,...named.map(x=>normalize(x.e.name).length));
  const selected=named.length?named.filter(x=>normalize(x.e.name).length===longest):
    partial.length>=4?movements.filter(x=>normalize(x.e.name).includes(partial)):[];
  if(!selected.length)return '';
  const matches=selected.filter(({e})=>!dayNumber||+e.slot[2]+1===Number(dayNumber));
  if(!matches.length)return '<p>No matching lift on that training day. Try the lift name alone.</p>';
  return (matches.length>1?'<p class="hint">'+matches.length+' matches. Add a day number to narrow the list.</p>':'')+
    matches.map(({e,w})=>{
      const review=recentComparison(e),{change,flat,falling,reason}=review;
      const next=w===week()?followingWeek(e):plannedAdvice(e);
      const trend=change==null?'':change+'% score change · '+(falling?'two declines':flat?'three similar sessions':'no clear plateau');
      const hint=reason?'Latest miss · '+reason+'. '+missedAdvice(reason):'';
      return '<div class="plan-item"><small>'+esc(liftPlace(e,w))+'</small><h3>'+esc(e.name)+'</h3><strong>'+esc(next.text)+'</strong>'+
        [next.why,trend,hint].filter(Boolean).map(x=>'<p>'+esc(x)+'</p>').join('')+trendDetails(review)+'</div>';
    }).join('')+btn('week-preview','Preview next week','secondary wide');
}
function localQuestion(raw,movements){
  const q=raw.toLowerCase().trim(),match=q.match(/(\d{1,3})\s*(?:min|minute)/);
  let answer=coachLiftReply(q,movements);
  if(answer){$('#coach-output').innerHTML=answer;return true;}
  if(match){
    const p=minutePlan(Math.min(240,+match[1]));
    answer='<h3>What fits in '+Number(match[1])+' minutes</h3><p>'+(p.keep.map(i=>esc(session()[i].name)).join(' → ')||'No full lift fits. Review remaining sets manually.')+'</p>'+btn('gym-desk','Choose a finish time','secondary wide');
  }else if(/sleep|recover|resting|fatigue/.test(q))answer=sleepComparison()+btn('sleep-report','Review recovery','secondary wide');
  else if(/protein|r\s*\d+|cheap|budget/.test(q))answer=proteinValue(Math.min(99999,Number(q.match(/r\s*(\d+)/)?.[1])||100));
  else if(/\beat\b|pantry|meal|hungry/.test(q))answer=stockIdeas()+btn('meal-auto','Plan meals','secondary wide');
  else if(/three|six|split|3.day|6.day/.test(q))answer='<p>'+splitComparison()+'</p>'+btn('compare-splits','Compare splits by exercise','secondary wide');
  else if(/\bblocks?\b/.test(q))answer=blockReview();
  else if(/next month|focus|weak/.test(q)){
    answer='<p>'+esc(fatigueSummary()||'Review these gaps against your own targets.')+'</p>'+deficitList().map(x=>'<p>'+x.n+' · short by '+(x.goal-x.sets)+' sets</p>').join('')+blockReview();
  }else if(/access|replace|swap/.test(q)){
    const next=new Set(futureLifts(week()+1).map(e=>e.id));
    answer=rankLifts().filter(x=>x.e.from&&next.has(x.e.id)&&(x.falling||x.flat)).map(x=>'<p>'+esc(x.e.name+' · '+liftPlace(x.e))+' · review '+suggestions[x.e.muscle]+'</p>').join('')||'<p>No recurring accessories show repeated declines or flat scores.</p>';
    answer+=btn('accessory-lab','Review accessories','secondary wide');
  }
  if(!answer)return false;
  $('#coach-output').innerHTML=answer;return true;
}
