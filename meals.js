'use strict';
function mealTiming(selected){
  return '<label>When<select name="timing">'+['','Breakfast','Lunch','Dinner','Snack','Pre-workout','Post-workout'].map(x=>'<option value="'+x+'" '+(selected===x?'selected':'')+'>'+(x||'Any time')+'</option>').join('')+'</select></label>';
}
function fastFood(){
  modal('Quick entry',`<p>${diaryDate}</p><div class="fields"><label>Calories${number('kcal','',0,99999,.01)}</label><label>Protein (g)${number('protein','',0,9999,.01)}</label></div>${mealTiming()}${submit('Log totals')}`,data=>{
    const d=foodDay(diaryDate,true);d.mode??=food.mode;
    d.items.push({name:'Quick entry',timing:data.get('timing'),kcal:+data.get('kcal'),protein:+data.get('protein'),qty:1});saveDiary();
  });
}
function shoppingSections(){
  const list=menuFoods(),sections=new Map();
  food.shopping.forEach((x,i)=>{
    const name=x.name.split(' × ')[0].toLowerCase();
    const group=list.find(y=>y.name.toLowerCase()===name)?.group||
      (/onion|apple|banana|tomato|spinach|fruit|carrot/.test(name)?'Produce':/yog|milk|cheese/.test(name)?'Dairy':/chicken|beef|egg|fish/.test(name)?'Protein':'Other');
    if(!sections.has(group))sections.set(group,[]);
    sections.get(group).push('<label class="checkbox"><input type="checkbox" data-buy="'+i+'" '+(x.done?'checked':'')+'>'+esc(x.name)+(x.servings?' · '+Number(x.servings)+' servings':'')+'</label>');
  });
  return [...sections].map(([name,rows])=>'<h3>'+esc(name)+'</h3>'+rows.join('')).join('');
}
function priceTrends(){
  const list=(food.expenses||[]).filter(x=>x.qty).sort((a,b)=>a.date.localeCompare(b.date));
  return '<h3>Price per serving</h3>'+([...new Set(list.map(x=>x.name))].map(name=>{
    const prices=list.filter(x=>x.name===name).map(x=>x.rand/x.qty);
    return '<p>'+esc(name)+' · '+prices.map(money).join(' → ')+'</p>';
  }).join('')||'<p>Log servings purchased with an expense to compare prices.</p>');
}
const mealTotal=(items,k)=>round(items.reduce((s,x)=>s+(x[k]||0)*x.qty,0));
function foodTools(){
  const d=foodDay(diaryDate),yesterday=foodDay(shiftDate(diaryDate,-1)),month=diaryDate.slice(0,7);
  const targets=dayTargets(diaryDate);
  const length=new Date(+month.slice(0,4),+month.slice(5),0).getDate();
  const logs=Object.entries(food.days).filter(([k,v])=>k.startsWith(month)&&v.items.length);
  const items=logs.flatMap(([k,v])=>v.items);
  const budget=Number(food.budget)||0;
  const remain=k=>round((targets[k]||0)-mealTotal(d.items,k));
  const soon=(food.pantry||[]).filter(x=>x.expiry&&x.expiry<=shiftDate(dateKey(),3)).sort((a,b)=>a.expiry.localeCompare(b.expiry));
  const list=menuFoods();
  modal('Meal planning & budget',`<p class="kicker">${diaryDate} · ${esc(d.mode||food.mode)}</p>
    <h3>Remaining targets</h3><p>${nutrients.filter(k=>k!=='cost'&&targets[k]).map(k=>remain(k)+' '+k+(k==='kcal'?'':' g')).join(' · ')||'Add personal targets in Nutrition.'}</p>
    <div class="feature-grid">${btn('fast-food','Quick entry','toolbtn')}${btn('copy-day','Copy yesterday','toolbtn','',!yesterday.items.length)}${btn('repeat-day','Repeat on days','toolbtn','',!d.items.length)}${btn('batch-yield','Raw ↔ cooked','toolbtn')}${btn('meal-week','Weekly meals','toolbtn')}${btn('pantry','Pantry & prices','toolbtn')}</div>
    <h3 class="spaced">Estimated food cost</h3><p>Diary · ${money(mealTotal(d.items,'cost'))} today · ${money(mealTotal(items,'cost'))} in ${month}. ${logs.length?'Forecast '+money(mealTotal(items,'cost')/logs.length*length)+' at the average of '+logs.length+' logged days.':''} ${items.some(x=>x.cost==null)?'Partial prices.':''}</p>
    <label>Daily budget (R) · 0 for no limit${number('budget',budget,0,99999,.01)}</label><p id="monthly-budget"></p>
    <label>Meals left today${number('count',3,1,8)}</label><div id="per-meal" class="tip"></div>
    ${submit('Suggest saved foods')}<div id="suggested"></div>
    <h3 class="spaced">Pantry dates · next 3 days</h3>
    ${soon.map((x,i)=>{
      const use=list.filter(y=>y.name===x.name||y.recipe?.some(z=>z.name===x.name));
      return '<p>'+esc(x.name)+' · '+esc(x.expiry)+'</p>'+(x.expiry<dateKey()?'<p>Past recorded date · excluded</p>':use.map(y=>btn('use-soon:'+i+':'+list.indexOf(y),esc(y.name),'toolbtn')).join(''));
    }).join('')||'<p>No upcoming dates saved.</p>'}`,data=>{
      food.budget=+data.get('budget');if(!saveFood())return;
      const plan=mealSuggestions(diaryDate,+data.get('count'));
      const out=$('#suggested');
      out.innerHTML=plan.length?'<div class="plan-item">'+plan.map(x=>'<p>'+esc(x.name)+' × '+x.qty+'</p>').join('')+'<b>'+mealTotal(plan,'kcal')+' kcal · '+mealTotal(plan,'protein')+' g protein · '+money(mealTotal(plan,'cost'))+(plan.some(x=>x.cost==null)?' partial':'')+'</b><p>Approximate match from your foods. Review quantities, ingredients and prices.</p>'+btn('use-suggestions','Add to weekly plan','secondary wide')+'</div>':'<p>Budget saved. Set a calorie or protein goal, save foods with serving prices and check remaining targets and budget.</p>';
      if(plan.length)$('[data-action=use-suggestions]').onclick=()=>{
        food.planner??={};(food.planner[diaryDate]??=[]).push(...plan);if(saveFood())mealWeek();
      };
      out.scrollIntoView({block:'nearest'});
    });
  const update=()=>{
    const limit=+$('#dialog [name=budget]').value,n=+$('#dialog [name=count]').value||1;
    $('#monthly-budget').textContent=limit?money(limit*length)+' monthly budget · '+money(limit-mealTotal(d.items,'cost'))+' left today':'No spending cap';
    $('#per-meal').textContent='Per remaining meal · '+(nutrients.filter(k=>targets[k]).map(k=>round(Math.max(0,remain(k))/n)+' '+k).join(' · ')||'Set targets first');
  };
  $('#dialog [name=budget]').oninput=$('#dialog [name=count]').oninput=update;update();
  $('[data-action=copy-day]').onclick=()=>{if(d.items.length&&!confirm('Add yesterday’s meals to the current diary?'))return;const dest=foodDay(diaryDate,true);dest.mode??=food.mode;dest.items.push(...structuredClone(yesterday.items).map(chargeStock));saveDiary();};
  $('[data-action=repeat-day]').onclick=()=>repeatMenu(d.items);
  $('[data-action=batch-yield]').onclick=yieldCalculator;
  dialog.querySelectorAll('[data-action^="use-soon:"]').forEach(b=>b.onclick=()=>editFood(-1,list[+b.dataset.action.split(':')[2]]));
}
function mealSuggestions(date,count){
  const day=foodDay(date),goals=dayTargets(date);
  const used=[...day.items,...(food.planner?.[date]||[]).filter(x=>!x.logged)];
  const plan=[],stock=food.pantry||[];
  const allowed=food.meals.filter(x=>(x.kcal||x.protein)&&(!food.budget||x.cost!=null)&&!stock.some(s=>s.expiry&&s.expiry<dateKey()&&(s.name===x.name||x.recipe?.some(z=>z.name===s.name))));
  for(let i=count;i>0;i--){
    const left=k=>Math.max(0,(goals[k]||0)-mealTotal(used,k));
    if(!(left('kcal')||left('protein'))||goals.kcal&&!left('kcal'))break;
    let best,score=Infinity;
    for(const x of allowed)for(const qty of [.5,1,1.5,2]){
      if(food.budget&&round(mealTotal(used,'cost')+x.cost*qty)>food.budget||goals.kcal&&x.kcal*qty>left('kcal'))continue;
      if(!(x.kcal&&left('kcal')||x.protein&&left('protein')))continue;
      const loss=['kcal','protein','carbs','fat','fibre'].reduce((s,k)=>s+(goals[k]?Math.abs((x[k]||0)*qty-left(k)/i)/goals[k]:0),0)+Number(plan.some(y=>y.name===x.name))*.1;
      if(loss<score){best={...x,qty,logged:false};score=loss;}
    }
    if(!best)break;
    plan.push(best);used.push(best);
  }
  return plan;
}
function repeatMenu(items){
  modal('Repeat meals',`<p>Copy this diary to selected days after ${diaryDate}. Meals stay planned until you log them.</p>
    ${days.map((x,i)=>'<label class="checkbox"><input name="weekday" type="checkbox" value="'+i+'">'+x+'</label>').join('')}
    <label>Weeks${number('weeks',1,1,12)}</label>${submit('Add to meal plan')}`,data=>{
    const picks=data.getAll('weekday').map(Number);if(!picks.length)return $('#error').textContent='Choose at least one day.';
    food.planner??={};
    for(let i=1;i<=+data.get('weeks')*7;i++){
      const date=shiftDate(diaryDate,i);if(!picks.includes((localDay(date).getDay()+6)%7))continue;
      (food.planner[date]??=[]).push(...items.map(x=>({...x,logged:false})));
    }
    if(saveFood())mealWeek();
  });
}
function yieldCalculator(){
  modal('Raw ↔ cooked',`<p>Use measured weights for the same batch, without containers. This converts portion mass only.</p>
    <div class="fields"><label>Raw (g)${number('raw','',.01,100000,.01)}</label><label>Cooked (g)${number('cooked','',.01,100000,.01)}</label></div>
    <label>Portion (g)${number('portion',100,.01,100000,.01)}</label><label>Portion measured<select name="type"><option>Cooked</option><option>Raw</option></select></label>
    ${submit('Convert portion')}<p class="tip" id="converted"></p>`,data=>{
      const ratio=+data.get('raw')/+data.get('cooked'),cooked=data.get('type')==='Cooked';
      $('#converted').textContent=round(+data.get('portion')*(cooked?ratio:1/ratio))+' g '+(cooked?'raw':'cooked');
    });
}
