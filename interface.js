'use strict';
const toolRows=[
  ['gym-desk','dumbbell','In the gym'],['calendar-plus','calendar-days','My week'],['training-review','trending-up','Training review'],['accessory-lab','layers','Accessories'],['sleep-report','activity','Weekly recovery'],['meal-auto','book-open','Plan seven days'],['scorecard','calendar-days','Monthly report'],['privacy-desk','circle-check','Privacy centre'],['widgets','target','Home widgets'],
  ['find-all','book-open','Search everything'],['ask-repflow','zap','Repflow Coach'],
  ['muscle-plan','target','Muscle planner'],['market','book-open','Kitchen & prices'],
  ['body-plus','activity','Body progress'],['awards-plus','trophy','Awards & recap'],
  ['layout-plus','layers','Display & shortcuts'],['vault','circle-check','Security & backups']
];
const extraPins=[...toolRows,['upcoming-accessories','calendar-days','Upcoming accessories'],['past-accessories','history','Past accessories'],['compare-sets','trending-up','Compare sets'],['compare-splits','trending-up','Compare splits'],['compare-blocks','trending-up','Compare blocks'],['progression-list','trending-up','Progression by lift'],['accessory-groups','layers','Accessory groups'],['measured-history','timer','Measured rest history'],['timed-home','timer','Timed exercises'],['recovery-calendar','calendar-days','Recovery calendar'],['compare-days','activity','Compare training days'],['health-import','activity','Samsung Health'],['timer','timer','Timer'],['gallery','activity','Photos'],['weekly-coach','history','Review'],['plates','weight','Plates'],['meal-week','book-open','Meal planner']];
const navRows=[['workout','dumbbell','Workout'],['program','calendar-days','Program'],['progress','chart-no-axes-combined','Progress'],['insights','activity','Insights'],['nutrition','book-open','Nutrition'],['hub','layers','More']];
const screenLayouts={
  simple:['Simple','See the next set and your lifts first. Pinned tools and widgets stay saved.'],
  standard:['Standard','Keep your shortcuts, widgets, check-in and workout tools together.'],
  advanced:['Advanced','All six pages plus quick access to training reviews, accessories and recovery.'],
  custom:['Custom','Use your saved navigation, home panels and shortcuts.']
};
const screenLayout=()=>typeof prefs.screenLayout==='string'&&Object.hasOwn(screenLayouts,prefs.screenLayout)?prefs.screenLayout:'custom';
const layoutButton=()=>btn('screen-layout',icon('layers',17)+'Layout · '+screenLayouts[screenLayout()][0],'secondary wide');
function layoutMenu(){
  const active=screenLayout();
  modal('Choose layout',`<p>Preview the tabs below. You can switch back to Custom at any time. Your workouts and saved display choices stay intact.</p>
    <div class="layout-choices">${Object.entries(screenLayouts).map(([id,[name,description]])=>
      `<label><input type="radio" name="layout" value="${id}" ${id===active?'checked':''}>
        <span><b>${name}</b>${id===active?' · current':''}<small>${description}</small>
        <span class="layout-tabs">${navOrder(navRows,id).map(([k,i,t])=>'<span>'+icon(i,13)+t+'</span>').join('')}</span></span></label>`).join('')}</div>
    <p class="hint">More keeps the remaining pages available. Change this under More → Layout.</p>
    ${submit('Apply layout')}`,data=>{
    const mode=data.get('layout');
    if(!Object.hasOwn(screenLayouts,mode))return;
    const old=prefs.screenLayout;
    if(mode==='custom')delete prefs.screenLayout;
    else prefs.screenLayout=mode;
    if(!storePrefs()){
      if(old==null)delete prefs.screenLayout;
      else prefs.screenLayout=old;
      return $('#error').textContent='Layout could not be saved. Check device storage.';
    }
    changePage('workout');
    toast(screenLayouts[mode][0]+' layout applied');
  });
}
function runTool(name){
  if(name==='app-status'&&window.repflowAppStatus){window.repflowAppStatus();return true;}
  if(name==='screen-layout'){layoutMenu();return true;}
  if(name==='recovery-calendar'){recoveryCalendar();return true;}
  if(name==='compare-days'){compareTrainingDays();return true;}
  if(name==='compare-splits'){compareSplits();return true;}
  if(name==='compare-blocks'){compareBlocks();return true;}
  const tools={'calendar-plus':()=>jointCalendar(),'takeaway-plus':restaurantEntry,'gym-desk':gymDesk,'training-review':trainingReview,'accessory-lab':accessoryLab,'sleep-report':sleepReport,'meal-auto':mealAuto,scorecard:monthReport,widgets:widgetEditor,'privacy-desk':privacyDesk,'device-protect':shieldPrompt,'bio-enrol':enrolUnlock,'dry-run':recoveryDrill,'layout-plus':layoutPlus,'ask-repflow':coachDesk,'muscle-plan':musclePlan,'find-all':globalSearch,market:marketDesk,'body-plus':bodyPlus,'awards-plus':awardsPlus,vault:securityCentre,monthly:completeArchive,personal:()=>window.repflowCloud?.personal(),'photo-story':photoStory};
  if(!Object.hasOwn(tools,name))return false;
  const result=tools[name]();result?.catch?.(journalError);return true;
}
function shortcuts(){
  const note=copyReminder();
  const mode=screenLayout(),pins=new Set(prefs.pins||['find-all','ask-repflow']);
  if(mode==='advanced')for(const id of ['training-review','accessory-lab','sleep-report'])pins.add(id);
  return (mode==='simple'?'':'<div class="pin-strip">'+extraPins.filter(([a])=>pins.has(a)).map(([a,i,t])=>btn(a,icon(i,15)+(a==='find-all'?'Search':t),'toolbtn')).join('')+'</div>')+
    (prefs.healthImported&&prefs.healthImported<shiftDate(dateKey(),-6)?btn('health-import','Health update due · last import '+esc(prefs.healthImported),'textbutton wide'):'')+
    (note?btn('vault',note,'textbutton wide'):'');
}
function navOrder(rows,mode=screenLayout(),all=false){
  if(mode==='simple')return rows.filter(([a])=>['workout','progress','hub'].includes(a));
  if(mode==='standard')return rows.filter(([a])=>['workout','progress','nutrition','hub'].includes(a));
  if(mode==='advanced')return rows.slice();
  if(!all&&prefs.shortNav)rows=rows.filter(([a])=>['workout','nutrition','hub'].includes(a));
  return rows.slice().sort((a,b)=>(prefs.nav?.indexOf(a[0])??0)-(prefs.nav?.indexOf(b[0])??0));
}
function setAppearance(){
  const light=prefs.scheme==='light'||prefs.scheme==='system'&&matchMedia('(prefers-color-scheme: light)').matches;
  document.documentElement.classList.toggle('rf-light',light);
  $('meta[name=theme-color]').content=light?'#f3f4f6':'#141517';
  const brand=$('.brand');
  if(!brand.dataset.stock)brand.dataset.stock=brand.innerHTML;
  const mark=['','dumbbell','trophy','zap'][+prefs.mark||0];
  brand.innerHTML=mark?icon(mark,30)+'Repflow':brand.dataset.stock;
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>setAppearance());
function layoutPlus(){
  const nav=navOrder(navRows,'custom',true).map(([a,i,t])=>[a,t]);
  modal('Display & shortcuts',`<label>Colour mode<select name="scheme">${['dark','light','system'].map(k=>'<option '+(prefs.scheme===k?'selected':'')+'>'+k+'</option>').join('')}</select></label>
    <label>In-app icon<select name="mark">${['Repflow','Dumbbell','Trophy','Lightning'].map((t,i)=>'<option value="'+i+'" '+(+prefs.mark===i?'selected':'')+'>'+t+'</option>').join('')}</select></label>
    <p>The installed launcher icon stays the same. Save an icon for launchers that support custom artwork.</p>
    ${btn('save-mark','Download icon PNG','secondary wide')}
    <label class="checkbox"><input name="resume" type="checkbox" ${prefs.autoResume?'checked':''}>Reopen my last lift or tracking screen</label>
    <label class="checkbox"><input name="full" type="checkbox" ${prefs.full?'checked':''}>Full-screen tracking</label>
    <h3 class="spaced">Custom navigation</h3>${screenLayout()!=='custom'?'<p>Switch to Custom under More → Layout to see your saved tab order.</p>':''}<div id="nav-sort">${nav.map(([a,t])=>'<div class="line" data-nav="'+a+'"><b>'+esc(t)+'</b>'+btn('up-nav','Move up','toolbtn')+'</div>').join('')}</div>
    <p>Double-tap a lift name for history. Swipe right across a lift while Undo is visible, or across saved sets while tracking, to undo the latest entry.</p><h3 class="spaced">Pin to Workout</h3>${extraPins.map(([a,i,t])=>'<label class="checkbox"><input type="checkbox" name="pinTool" value="'+a+'" '+((prefs.pins||['find-all','ask-repflow']).includes(a)?'checked':'')+'>'+t+'</label>').join('')}
    ${submit('Save display')}`,f=>{
    Object.assign(prefs,{scheme:f.get('scheme'),mark:+f.get('mark'),nav:[...dialog.querySelectorAll('[data-nav]')].map(x=>x.dataset.nav),pins:f.getAll('pinTool'),full:f.has('full'),autoResume:f.has('resume')});
    storePrefs();dialog.close();render();
  });
  dialog.querySelectorAll('[data-nav] button').forEach(b=>b.onclick=()=>{
    const row=b.parentElement;row.previousElementSibling?.before(row);
  });
  $('[data-action=save-mark]').onclick=()=>{
    const n=+$('#dialog [name=mark]').value,canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#17181b';ctx.fillRect(0,0,512,512);
    ctx.strokeStyle=ctx.fillStyle='#ff6935';ctx.lineWidth=1.8;ctx.lineCap='round';ctx.lineJoin='round';
    const paths=new DOMParser().parseFromString(n?icon(['','dumbbell','trophy','zap'][n]):$('.brand').dataset.stock,'text/html');
    ctx.translate(64,n?64:105);ctx.scale(n?16:8.7,n?16:8.7);
    for(const p of paths.querySelectorAll('path'))ctx[n?'stroke':'fill'](new Path2D(p.getAttribute('d')));
    canvas.toBlob(blob=>downloadBlob(blob,'Repflow-icon.png'));
  };
}
function globalSearch(){
  const results=[],tools=toolDirectory();
  const add=(category,label,fn,tool)=>results.push({label:category+' · '+label,fn,tool});
  for(const [a,,t] of tools){
    add('Tools',t,()=>{if(!runTool(a)){const b=document.createElement('button');b.type='button';b.dataset.action=a;dialog.append(b);b.click();b.remove();}},a);
  }
  for(let d=0;d<split();d++)session(d).forEach(e=>add('Exercise',e.name+' · '+nameOfDay(d),()=>modal(e.name,'<p>'+nameOfDay(d)+' · '+countText(e)+'</p>'+setupRecords(e)+(d===day()?btn('more:'+session().findIndex(x=>x.id===e.id),'Open exercise','primary wide'):btn('program','View program','secondary wide')))));
  menuFoods().forEach(x=>add('Food',x.name,()=>editFood(undefined,{...x,qty:x.qty||1})));
  state.history.slice().reverse().forEach(r=>add('Log',r.name+' · '+dayOf(r)+' · W'+r.week,()=>editHistory(state.history.indexOf(r))));
  modal('Search Repflow','<label>Exercises, foods, logs or settings<input type="search" id="find-rf" maxlength="80" autofocus></label><div id="rf-hits"></div>');
  const input=$('#find-rf');
  input.oninput=()=>{
    const query=input.value.trim().toLowerCase(),words=toolWords(query);
    const matches=new Set((words.length?matchingTools(tools,words):tools.slice(0,12)).map(([a])=>a));
    const list=results.filter(x=>x.tool?matches.has(x.tool):x.label.toLowerCase().includes(query)).slice(0,60);
    $('#rf-hits').innerHTML=list.map((x,i)=>btn('found:'+i,esc(x.label),'secondary wide')).join('')||'<p>No matches yet.</p>';
    $('#rf-hits').querySelectorAll('button').forEach((b,i)=>b.onclick=list[i].fn);
  };input.oninput();
}
const screenKey='repflow.resume';
let savedScreen;
function rememberScreen(mode,e){
  if(prefs.autoResume)try{localStorage.setItem(screenKey,JSON.stringify({id:e.id,w:week(),mode,time:Date.now()}));}catch{}
}
function forgetScreen(){try{localStorage.removeItem(screenKey);}catch{}}
function resumeScreen(){
  if(!savedScreen||dialog.open||$('#privacy-screen'))return;
  const s=savedScreen;savedScreen=null;
  const i=session().findIndex(e=>e.id===s.id);
  if(i>=0&&s.w===week()&&Date.now()-s.time<86400000){
    if(s.mode==='train')train(i);else if(s.mode==='log')logDialog(session()[i]);
  }
}
document.addEventListener('toggle',async ev=>{
  const el=ev.target;
  if(!el.matches?.('details.set-grid')||!el.open)return;
  const e=session()[+el.closest('.lift').dataset.index],box=el.querySelector('.station-box');
  if(!box||!e)return;
  try{
    const file=await journalStore('illustrations','get','lift-'+e.id);
    if(!el.isConnected||!el.open||!file)return;
    const url=URL.createObjectURL(file),image=new Image();
    image.className='station-preview';image.alt='Setup for '+e.name;
    image.onload=image.onerror=()=>URL.revokeObjectURL(url);image.src=url;box.replaceChildren(image);
  }catch{}
},true);
function initScreen(){
  if(prefs.autoResume)savedScreen=localList(screenKey,null);
  dialog.addEventListener('close',()=>{if(!dialog.open)forgetScreen();});
  resumeScreen();
  let lastTap,swipe;
  document.addEventListener('click',ev=>{
    const el=ev.target.closest('.lift .details,.lift .thumb');
    if(!el||ev.target.closest('button')||dialog.open)return;
    const i=+el.closest('.lift').dataset.index;
    if(lastTap?.i===i&&Date.now()-lastTap.time<360){liftLog(i);lastTap=null;}else lastTap={i,time:Date.now()};
  });
  document.addEventListener('touchstart',ev=>{swipe=ev.touches.length===1?ev.touches[0]:null;},{passive:true});
  document.addEventListener('touchend',ev=>{
    const t=ev.changedTouches[0];
    if(!swipe||!t||t.clientX-swipe.clientX<110||Math.abs(swipe.clientY-t.clientY)>32||$('#privacy-screen'))return;
    if(dialog.open&&ev.target.closest('.saved-sets'))$('#dialog [data-action=undo-set]')?.click();
    else if(!dialog.open&&undoSnapshot&&ev.target.closest('.lift,#toast'))$('#toast.show [data-action=undo]')?.click();
  },{passive:true});
}
