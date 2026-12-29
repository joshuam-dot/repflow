'use strict';

const foodKey='repflow.food.v1';
const food={days:{},mode:'Maintenance',targets:{},meals:[],shopping:[]};
try {Object.assign(food,JSON.parse(localStorage.getItem(foodKey)));}catch{}
let diaryDate=dateKey();
function foodDay(date,create=false) {
  if(create) food.days[date]??={items:[],water:0};
  return food.days[date]||{items:[],water:0};
}
function saveFood() {
  stockAlerts();
  try {return writeProfile(foodKey,food);}
  catch {
    if(dialog.open) $('#error').textContent='Device storage unavailable. Changes are temporary.';
    else toast('Device storage unavailable. Changes are temporary.');
    return false;
  }
}
function saveDiary() {if(saveFood()){forgetForm();dialog.close();render();}}
function nutritionPage() {
  const today=foodDay(diaryDate),plan=today.mode||food.mode,targets=dayTargets(diaryDate);
  const sum=key=>round(today.items.reduce((s,x)=>s+(x[key]||0)*x.qty,0));
  const meter=(title,value,key,unit)=>`<div class="food-meter"><div class="line"><b>${title}</b><span>${value}${targets[key]?' / '+targets[key]:''} ${unit}</span></div>
      ${targets[key]?`<progress class="long-bar" max="${targets[key]}" value="${Math.min(value,targets[key])}"></progress>`:''}</div>`;
  return `<div class="sectiontitle"><h1>Nutrition</h1><div class="weeknav"><div>${btn('food-prev',icon('chevron-left'),'icon','Previous date')}
    <input id="diary-date" type="date" value="${diaryDate}" max="${dateKey()}" min="2000-01-01" aria-label="Diary date">
    ${btn('food-next',icon('chevron-right'),'icon','Next date',diaryDate>=dateKey())}</div></div></div>
    ${btn('meal-auto','Plan seven days','primary wide')}${btn('market','Kitchen, prices & weekly diary','secondary wide')}${kitchenLinks()}<div class="analysis-links">${btn('stockroom','Food & stock','toolbtn')}${btn('health-import','Samsung Health','toolbtn')}</div><div class="analysis-links">${btn('food-tools','Meal planning & budget','toolbtn')}${btn('fast-food','Quick calories & protein','toolbtn')}</div><div class="food-grid"><div>
      <section class="panel"><div class="line"><h2>${esc(plan)}</h2>${btn('food-plan',icon('target',16)+'Targets','textbutton')}</div>
      ${meter('Energy',sum('kcal'),'kcal','kcal')}${meter('Protein',sum('protein'),'protein','g')}${macros.map(k=>meter(k[0].toUpperCase()+k.slice(1),sum(k),k,'g')).join('')}
      ${today.items.some(x=>macros.some(k=>x[k]==null))?'<p class="hint">Some entries lack macro values. Totals count known values only.</p>':''}
      ${meter('Water',today.water,'water','ml')}
      ${!targets.kcal?'<p>Set your own daily targets, or just track totals.</p>':''}
      <div class="period">${btn('water:-250','−250 ml','toolbtn','Remove water',today.water<250)}${btn('water:250','+250 ml','toolbtn')}${btn('water:500','+500 ml','toolbtn')}${btn('water-edit','Edit','toolbtn')}</div></section>
      <section class="panel"><div class="line"><h2>Sleep & weight</h2>${btn('weigh',icon('pencil',16)+'Log','textbutton')}</div>
      <div class="metrics"><div><strong>${Number.isFinite(today.sleep)?dayMetricText('sleep',Math.round(today.sleep*60)):'—'}</strong>Sleep</div><div><strong id="weigh-value">—</strong>Weight</div></div><p id="weekly-average"></p>
      ${btn('body-trends','Body trends','secondary wide')}</section>
      </div><div><section class="panel"><div class="line"><h2>Food diary</h2>${btn('food-add',icon('plus',16)+'Add food','textbutton')}</div>
      ${today.items.map((x,i)=>`<div class="line plan-item"><div><b>${esc(x.name)} × ${x.qty}</b>${x.timing?'<small> · '+esc(x.timing)+'</small>':''}<p>${round(x.kcal*x.qty)} kcal · ${round(x.protein*x.qty)} g protein</p></div>${btn('food-add:'+i,icon('pencil'),'icon','Edit food')}</div>`).join('')||'<p>Add a meal from its label or pick a saved food.</p>'}
      ${btn('meal-list',icon('book-open')+'Saved & frequent foods','primary wide')}
      ${btn('shopping',icon('list-checks')+'Shopping list · '+food.shopping.filter(x=>!x.done).length,'secondary wide')}
      </section><p class="hint">Food, sleep, check-ins and weigh-ins are saved on this device only. Clearing site data removes them.</p></div></div>`;
}
async function weighSummary() {
  const on=diaryDate;
  try {
    const entries=(await journalStore('measurements','getAll')).filter(x=>x.date<=on&&x.date>=shiftDate(on,-6)&&x.values[0]);
    if(on!==diaryDate||!$('#weigh-value')) return;
    const w=entries.find(x=>x.date===on);
    $('#weigh-value').textContent=w?fmtKg(w.values[0]):'—';
    $('#weekly-average').textContent=entries.length?'7-day average · '+fmtKg(entries.reduce((s,x)=>s+x.values[0],0)/entries.length)+' from '+entries.length+' weigh-in(s)':'No weigh-ins in the last seven days.';
  } catch {if($('#weekly-average')) $('#weekly-average').textContent='Body journal unavailable on this device.';}
}
async function logVitals() {
  const on=diaryDate,entry=await journalStore('measurements','get',on),old=foodDay(on).sleep;
  if($('#privacy-screen')||on!==diaryDate)return;
  modal('Sleep & weight',`<p>Wake date · ${on} · weight also appears in your body journal.</p>
    <label>Weight (kg)<input name="weight" type="number" inputmode="decimal" step=".01" min=".01" max="2000" value="${entry?.values[0]??''}"></label>
    ${sleepFields(old)}<p class="hint">Leave weight blank to keep the previous value.</p>
    ${submit('Save entry')}`,async data=>{
      try {
        if(!form.isConnected||!dialog.open||$('#privacy-screen'))return;
        if(foodDay(on).sleep!==old||$('#rf-conflict')||!currentStorage([foodKey]))return $('#error').textContent='Your diary changed. Reopen this entry.';
        if(data.get('weight')&&+data.get('weight')!==entry?.values[0]) {
          const values=entry?.values||[null,null,null,null];values[0]=+data.get('weight');
          await journalStore('measurements','put',{date:on,values},on);
        }
        if(!form.isConnected||!dialog.open||$('#privacy-screen'))return;
        if(foodDay(on).sleep!==old||!currentStorage([foodKey]))return $('#error').textContent='Your diary changed. Reopen this entry before saving sleep.';
        if(data.get('sleep')&&+data.get('sleep')!==old){
          foodDay(on,true).sleep=+data.get('sleep');food.healthRevision=Date.now();
        }
        saveDiary();
      } catch {journalError();}
    });
  const form=dialog.querySelector('form');
  bindSleepFields();
}
function foodPlan() {
  const current=foodDay(diaryDate).mode||food.mode;
  modal('Daily targets',`<label>Goal<select name="mode">${['Maintenance','Bulking','Cutting'].map(n=>`<option ${current===n?'selected':''}>${n}</option>`).join('')}</select></label>
    <p>Each mode remembers your own targets. Changing mode sets the default for new dates. It never changes logged meals.</p>
    ${[['kcal','Energy (kcal)'],['protein','Protein (g)'],['water','Water (ml)'],['carbs','Carbs (g)'],['fat','Fat (g)'],['fibre','Fibre (g)']].map(([id,title])=>`<label>${title}<input name="${id}" type="number" min="1" max="99999" inputmode="numeric" placeholder="Optional"></label>`).join('')}
    ${submit('Set targets')}`,data=>{
      food.mode=data.get('mode');foodDay(diaryDate,true).mode=food.mode;
      food.targets[food.mode]={kcal:+data.get('kcal'),protein:+data.get('protein'),water:+data.get('water'),carbs:+data.get('carbs'),fat:+data.get('fat'),fibre:+data.get('fibre')};saveDiary();
    });
  const mode=$('[name="mode"]');
  mode.onchange=()=>{for(const k of ['kcal','protein','water',...macros]) $('[name="'+k+'"]').value=food.targets[mode.value]?.[k]||'';};
  mode.onchange();rememberForm('food-plan-'+diaryDate);
}
function editFood(i,seed) {
  const day=foodDay(diaryDate),item=day.items[i],x=item||seed||{};
  modal(item?'Edit diary entry':'Add food',`<p>${diaryDate} · enter values per serving</p>
    <label>Food or meal<input required maxlength="70" name="food" value="${esc(x.name||'')}" placeholder="e.g. Oats with yoghurt"></label>
    <div class="fields"><label>kcal${number('kcal',x.kcal??'',0,99999,.01)}</label><label>Protein g${number('protein',x.protein??'',0,9999,.01)}</label><label>Servings${number('qty',x.qty||1,.01,999,.01)}</label></div>
    ${mealTiming(x.timing)}${foodExtra(x)}<label>Shopping ingredients<input maxlength="300" name="ingredients" value="${esc(x.ingredients||'')}" placeholder="Oats, yoghurt, berries"></label>
    <label class="checkbox"><input type="checkbox" name="favourite"> Save or update meal for later</label>
    ${submit(item?'Update entry':'Log food')}
    ${item?btn('remove-food','Delete entry','danger wide'):btn('meal-list','Choose from library','secondary wide')}`,data=>{
      const name=data.get('food').trim();if(!name) return $('#error').textContent='Enter a name.';
      const result={timing:data.get('timing'),...extraFoodValues(data),...(x.recipe?{recipe:x.recipe}:{}),name,kcal:+data.get('kcal'),protein:+data.get('protein'),qty:+data.get('qty'),ingredients:data.get('ingredients').trim()};
      const d=foodDay(diaryDate,true);d.mode??=food.mode;
      if(item)restoreStock(item);
      if(item)d.items[i]=chargeStock({...result});else d.items.push(chargeStock({...result}));
      if(data.has('favourite')) {food.meals=food.meals.filter(m=>m.name!==name&&(!result.barcode||m.barcode!==result.barcode));food.meals.unshift(result);}
      saveDiary();
    });
  rememberForm('food-'+diaryDate+'-'+(item?i:seed?.name||seed?.barcode||'new'));
  if(item) $('[data-action="remove-food"]').onclick=()=>modal('Remove diary entry?',`<p>${esc(item.name)} · ${diaryDate}</p>${submit('Remove food')}`,()=>{restoreStock(item);day.items.splice(i,1);saveDiary();});
}
function mealList() {
  const freq=new Map();
  for(const d of Object.values(food.days)) for(const x of d.items) freq.set(x.name,{...x,count:(freq.get(x.name)?.count||0)+1});
  const recent=[...freq.values()].sort((a,b)=>b.count-a.count).filter(x=>!food.meals.some(y=>y.name===x.name)).slice(0,12);
  const starter=[['Roast chicken breast without skin · 75 g',119,25],['Light tuna in water · 75 g drained',87,19],
    ['Baked Atlantic salmon · 75 g',155,17],['Cooked pink lentils · 179 g',190,14],['Cooked soybeans · 127 g',220,21],
    ['Natural peanut butter · 31 g',184,7],['Cooked oatmeal · 173 g',99,4],['Cooked parboiled white rice · 92 g',105,2],
    ['Salted roasted almonds · 35 g',209,8],['Banana · 126 g',110,1],['Apple · 242 g',130,1],['Kiwifruit · 148 g',90,2],['Avocado · 30 g',50,1],['Grapes · 126 g',90,0]].map(([name,kcal,protein])=>({name,kcal,protein}));
  const list=[...food.meals,...recent,...localFoods,...starter];
  const rows=(group,heading)=>group.length?'<h3 class="spaced">'+heading+'</h3>'+group.map(x=>{
    const i=list.indexOf(x);
    return `<div class="plan-item"><b>${esc(x.name)}</b><p>${x.kcal} kcal · ${x.protein} g protein per serving${localFoods.includes(x)?' · <a href="'+x.source+'" target="_blank" rel="noreferrer">Label</a>':''}</p><div class="line">
      ${btn('choose-food:'+i,'Log','toolbtn')}${btn('buy:'+i,'+ List','toolbtn')}${i<food.meals.length?btn('forget:'+i,'Unsave','toolbtn'):''}</div></div>`;
  }).join(''):'';
  modal('Food library','<label>Find a meal<input type="search" id="meal-search" placeholder="Search your foods"></label>'+rows(food.meals,'Saved meals')+rows(recent,'Frequent foods')+rows(localFoods,'South African products')+rows(starter,'Starter foods')+
    '<p class="hint">Starter values are rounded estimates from <a href="https://www.canada.ca/content/dam/hc-sc/migration/hc-sc/fn-an/alt_formats/pdf/nutrition/fiche-nutri-data/nvscf-vnqau-eng.pdf" target="_blank" rel="noreferrer">Health Canada</a> and the <a href="https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/raw-fruits-poster-text-version-accessible-version" target="_blank" rel="noreferrer">FDA fruit table</a>. Check your portion or label.</p>'+btn('food-add','Enter a new food','primary wide'));
  $('#meal-search').oninput=ev=>{
    const term=ev.target.value.trim().toLowerCase();
    dialog.querySelectorAll('.plan-item').forEach(row=>row.hidden=!row.querySelector('b').textContent.toLowerCase().includes(term));
  };
  list.forEach((x,i)=>{
    $('[data-action="choose-food:'+i+'"]').onclick=()=>editFood(NaN,x);
    $('[data-action="buy:'+i+'"]').onclick=()=>{
      for(const name of (x.ingredients||x.name).split(',').map(n=>n.trim()).filter(Boolean)) {
        if(!food.shopping.some(y=>!y.done&&y.name===name))food.shopping.push({name,done:false});
      }
      if(saveFood()){render();shoppingList();}
    };
    if(i<food.meals.length) $('[data-action="forget:'+i+'"]').onclick=()=>modal('Remove saved meal?',`<p>${esc(x.name)} · diary entries stay saved.</p>${submit('Remove from library')}`,()=>{food.meals.splice(i,1);if(saveFood())mealList();});
  });
}
function shoppingList() {
  modal('Shopping list',`<p>Use + List on a saved meal to add its ingredients.</p>
    ${shoppingSections()}
    <label>Extra item<input name="extra" maxlength="120" required></label>${submit('Add item')}${btn('meal-list','Browse meals','secondary wide')}${btn('clear-bought','Clear checked items','textbutton wide')}`,data=>{
      const name=data.get('extra').trim();if(name)food.shopping.push({name,done:false});
      if(saveFood()){render();shoppingList();}
    });
  dialog.querySelectorAll('[data-buy]').forEach(b=>b.onchange=()=>{food.shopping[+b.dataset.buy].done=b.checked;saveFood();render();});
  $('[data-action="clear-bought"]').onclick=()=>{food.shopping=food.shopping.filter(x=>!x.done);saveFood();shoppingList();};
}
async function bodyTrends() {
  const rows=await journalStore('measurements','getAll');
  modal('Body trends',`<label>Measurement<select id="body-select">${measureNames.map(n=>'<option>'+n+'</option>').join('')}</select></label><div id="body-plot"></div><p class="hint">Includes entries from your journal and nutrition diary.</p>`);
  const select=$('#body-select');
  select.onchange=()=>{
    const i=select.selectedIndex;
    plot($('#body-plot'),rows.filter(x=>x.values[i]).map(x=>({date:x.date,v:x.values[i]})),i?'cm':'kg');
  };select.onchange();
}
async function comparePhotos() {
  const keys=(await journalStore('photos','getAllKeys')).reverse();
  if(keys.length<2)return modal('Compare photos','<p>Save two photos to compare them side by side.</p>'+btn('gallery','Open photos','primary wide'));
  const dates=await Promise.all(keys.map(async k=>(await journalStore('photos','get',k)).date));
  const sorted=keys.map((k,i)=>({k,date:dates[i]})).sort((a,b)=>b.date.localeCompare(a.date));
  sorted.forEach((x,i)=>{keys[i]=x.k;dates[i]=x.date;});
  hidePhotos();
  modal('Compare photos',`<div class="compare-photos">${['Earlier','Later'].map((name,j)=>`<div><label>${name}<select>${dates.map((d,i)=>`<option value="${i}" ${i===(j?0:keys.length-1)?'selected':''}>${esc(d)} · ${keys.length-i}</option>`).join('')}</select></label><img alt="${name} progress photo"></div>`).join('')}</div>${btn('gallery','Back to photos','secondary wide')}`);
  dialog.onclose=()=>{hidePhotos();dialog.onclose=null;};
  dialog.querySelectorAll('.compare-photos select').forEach((select,i)=>{
    select.onchange=async()=>{
      const index=+select.value;
      const photo=await journalStore('photos','get',keys[index]);
      if(!select.isConnected||!dialog.open||index!==+select.value)return;
      if(photoURLs[i]) URL.revokeObjectURL(photoURLs[i]);
      photoURLs[i]=URL.createObjectURL(photo.file);
      select.closest('div').querySelector('img').src=photoURLs[i];
    };select.onchange();
  });
}
function foodAction(a,i) {
  if(a==='nutrition'){diaryDate=dateKey();return changePage(a);}
  if(a==='food-prev'||a==='food-next') {diaryDate=shiftDate(diaryDate,a==='food-prev'?-1:1);return render();}
  if(a==='food-add') return editFood(i);
  if(a==='food-plan') return foodPlan();
  if(a==='weigh') return logVitals().catch(journalError);
  if(a==='meal-list') return mealList();
  if(a==='shopping') return shoppingList();
  if(a==='body-trends') return bodyTrends().catch(journalError);
  if(a==='compare-photos') return comparePhotos().catch(journalError);
  if(a==='water') {const d=foodDay(diaryDate,true);d.water=Math.max(0,d.water+i);saveDiary();}
  if(a==='water-edit') modal('Water intake','<label>Total ml'+number('water',foodDay(diaryDate).water,0,999999)+'</label>'+submit('Update total'),data=>{foodDay(diaryDate,true).water=+data.get('water');saveDiary();});
}
