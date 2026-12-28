'use strict';
function dayType(date){
  return food.days[date]?.dayType||(state.history.some(r=>dayOf(r)===date)||scheduledNext()?.date===date?'Training':'Rest');
}
function dayTargets(date){
  const mode=foodDay(date).mode||food.mode;
  return {...(food.targets[mode]||{}),...food.byDay?.[mode]?.[dayType(date)]};
}
function stockNeeds(x){
  const items=x.recipe?.length?x.recipe:[{name:x.name,qty:1}];
  const totals=new Map();
  for(const i of items)totals.set(i.name,round((totals.get(i.name)||0)+i.qty*x.qty));
  return [...totals].map(([name,qty])=>({name,qty}));
}
function restoreStock(x){
  for(const used of x?.usedStock||[]){
    const item=food.pantry?.find(s=>s.name===used.name&&s.batch===used.batch);
    if(item)item.qty=round(item.qty+used.qty);
  }
}
function chargeStock(x){
  delete x.usedStock;
  if(!food.autoStock)return x;
  for(const part of stockNeeds(x)){
    const item=food.pantry?.find(s=>s.name===part.name);
    if(!item||!item.qty)continue;
    item.batch??=Date.now();
    const qty=Math.min(item.qty,part.qty);
    (x.usedStock??=[]).push({name:part.name,qty,batch:item.batch});
    item.qty=round(item.qty-qty);
  }
  return x;
}
function stockAlerts(){
  if(!food.autoStock)return;
  food.shopping=food.shopping.filter(x=>!x.autoStock||x.done);
  for(const s of food.pantry||[])if(s.qty<=food.lowStock&&!food.shopping.some(x=>!x.done&&x.name.toLowerCase()===s.name.toLowerCase()))food.shopping.push({name:s.name,autoStock:true,done:false});
}
function stockroom(){
  const month=diaryDate.slice(0,7),spent=(food.expenses||[]).filter(x=>x.date.startsWith(month)).reduce((s,x)=>s+x.rand,0);
  const stock=food.pantry||[],onHand=menuFoods().filter(x=>stockNeeds({...x,qty:1}).every(n=>stock.some(s=>s.name===n.name&&s.qty>=n.qty&&(!s.expiry||s.expiry>=dateKey()))));
  const cost=menuFoods().filter(x=>x.cost!=null&&x.protein>0).sort((a,b)=>a.cost/a.protein-b.cost/b.protein);
  modal('Food & stock',`<p class="kicker">${month} · grocery purchases</p>
    <h3>${money(spent)} spent</h3><p id="budget-left"></p>
    <div class="fields"><label>Monthly limit (R)${number('limit',Number(food.monthCap||0),0,1000000,.01)}</label><label>Low stock (servings)${number('minimum',Number(food.lowStock??1),0,999,.01)}</label></div>
    <label class="checkbox"><input type="checkbox" name="auto" ${food.autoStock?'checked':''}>Deduct pantry servings as I log and list low stock</label>
    <p>0 disables the monthly limit. It tracks purchases separately from daily meal costs. New logs use matching names and measured recipe quantities. Review stock after manual restocks.</p>${submit('Save stock settings')}
    <div class="feature-grid">${btn('pantry','Pantry & prices','toolbtn')}${btn('shopping','Shopping list','toolbtn')}${btn('cheap','Lowest-cost meals','toolbtn')}${btn('prep-week','Weekly prep','toolbtn')}${btn('by-day','Training / rest','toolbtn')}${btn('restaurant','Restaurant estimate','toolbtn')}${btn('supply','Supplements','toolbtn')}${btn('phase-review','Compare phases','toolbtn')}</div>
    <h3>Available from your pantry</h3>${onHand.map((x,i)=>btn('in-stock:'+i,esc(x.name),'secondary wide')).join('')||'<p>Enter servings in Pantry & prices.</p>'}
    <h3 class="spaced">Cost per 100 g of protein</h3>${cost.map(x=>'<p>'+esc(x.name)+' · '+money(100*x.cost/x.protein)+'</p>').join('')||'<p>Save prices per serving to compare.</p>'}`,data=>{
      food.autoStock=data.has('auto');food.lowStock=+data.get('minimum');food.monthCap=+data.get('limit');
      food.shopping=food.shopping.filter(x=>!x.autoStock||x.done);
      if(saveFood()){render();stockroom();}
    });
  const el=$('#dialog [name=limit]');el.oninput=()=>$('#budget-left').textContent=+el.value?money(+el.value-spent)+' remaining':'No monthly limit';el.oninput();
  const actions={cheap:budgetMeals,'prep-week':prepWeek,'by-day':targetDays,restaurant:restaurantEntry,supply:supplies,'phase-review':phaseReport};
  for(const [id,fn] of Object.entries(actions))$('#dialog [data-action="'+id+'"]').onclick=fn;
  onHand.forEach((x,i)=>$('[data-action="in-stock:'+i+'"]').onclick=()=>editFood(-1,{...x,qty:1}));
}
function targetDays(){
  const d=foodDay(diaryDate),mode=d.mode||food.mode;
  modal('Training & rest targets',`<p>${esc(mode)} · overrides apply to this phase. Blank or zero uses your usual target.</p>
    <label>${diaryDate}<select name="type">${['Auto','Training','Rest'].map(k=>'<option '+(d.dayType===k?'selected':'')+'>'+k+'</option>').join('')}</select></label>
    <p>Auto uses a logged lift or scheduled strength workout. Current · ${esc(dayType(diaryDate))}</p>
    ${['Training','Rest'].map(kind=>'<h3>'+kind+'</h3><div class="fields">'+['kcal','protein','carbs','fat','fibre','water'].map(k=>'<label>'+k+'<input type="number" name="'+kind+k+'" value="'+Number(food.byDay?.[mode]?.[kind]?.[k]||0)+'" min="0" max="99999"></label>').join('')+'</div>').join('')}${submit('Save day targets')}`,data=>{
    const day=foodDay(diaryDate,true);if(data.get('type')==='Auto')delete day.dayType;else day.dayType=data.get('type');
    const saved=(food.byDay??={})[mode]={};
    for(const kind of ['Training','Rest']){
      saved[kind]={};for(const k of ['kcal','protein','carbs','fat','fibre','water'])if(+data.get(kind+k))saved[kind][k]=+data.get(kind+k);
    }
    saveDiary();
  });
}
function budgetMeals(){
  const targets=dayTargets(diaryDate),used=[...foodDay(diaryDate).items,...(food.planner?.[diaryDate]||[]).filter(x=>!x.logged)];
  const left=k=>Math.max(0,round((targets[k]||0)-mealTotal(used,k)));
  const list=food.meals.filter(x=>x.cost!=null&&(x.kcal||x.protein)&&!stockNeeds(x).some(n=>food.pantry?.some(s=>s.name===n.name&&s.expiry&&s.expiry<dateKey())));
  modal('Lowest-cost meals',`<p>Choose up to 12 priced foods. Compares all combinations of up to six whole servings, max three of a food. Uses your calorie range and minimum protein. Other nutrients are for review.</p>
    <div class="fields"><label>Min kcal${number('lo',Math.floor(left('kcal')*.9),0,99999)}</label><label>Max kcal${number('hi',Math.ceil(left('kcal'))||99999,0,99999)}</label><label>Min protein g${number('protein',Math.ceil(left('protein')),0,9999)}</label></div>
    ${list.map((x,i)=>'<label class="checkbox"><input type="checkbox" name="meal" value="'+i+'" '+(i<12?'checked':'')+'>'+esc(x.name)+' · '+money(x.cost)+'</label>').join('')||'<p>Save foods with serving prices first.</p>'}
    ${submit('Compare combinations')}<div id="cheapest"></div>`,data=>{
    const selected=data.getAll('meal').map(i=>list[i]),low=+data.get('lo'),high=+data.get('hi'),min=+data.get('protein');
    $('#error').textContent='';$('#cheapest').replaceChildren();
    if(!selected.length||selected.length>12||high<low)return $('#error').textContent='Check calorie range and select 1–12 foods.';
    let best=Infinity,plan=null;
    const limit=food.budget?round(food.budget-mealTotal(used,'cost')):Infinity;
    function compare(i,n,kcal,p,c,items){
      if(round(kcal)>high||round(c)>limit||c>=best)return;
      if(n&&round(kcal)>=low&&round(p)>=min){best=c;plan=items.slice();return;}
      if(n>=6)return;
      for(let j=i;j<selected.length;j++){
        const x=selected[j];
        for(let qty=1;qty<=Math.min(3,6-n);qty++){
          items.push({...x,qty,logged:false});compare(j+1,n+qty,kcal+qty*x.kcal,p+qty*x.protein,c+qty*x.cost,items);items.pop();
        }
      }
    }
    compare(0,0,0,0,0,[]);
    if(!plan)return $('#error').textContent='No match within your ranges and remaining daily budget.';
    $('#cheapest').innerHTML='<p>'+plan.map(x=>esc(x.name)+' × '+x.qty).join('<br>')+'</p><b>'+money(best)+' · '+mealTotal(plan,'kcal')+' kcal · '+mealTotal(plan,'protein')+' g protein</b>'+btn('plan-cheap','Add to weekly plan','secondary wide');
    $('[data-action=plan-cheap]').onclick=()=>{food.planner??={};(food.planner[diaryDate]??=[]).push(...plan);if(saveFood())mealWeek();};
  });
}
function prepWeek(){
  const from=monday(diaryDate),items=Array.from({length:7},(_,i)=>shiftDate(from,i)).flatMap(d=>food.planner?.[d]||[]).filter(x=>!x.logged);
  const needed=new Map();
  for(const x of items)for(const n of stockNeeds(x))needed.set(n.name,round((needed.get(n.name)||0)+n.qty));
  modal('Weekly prep','<p>Week of '+dayLabel(from)+' · outstanding servings</p>'+[...needed].map(([name,n])=>{
    const have=food.pantry?.find(x=>x.name===name)?.qty||0;
    return '<div class="plan-item"><b>'+esc(name)+'</b><p>Prep '+n+' · on hand '+have+' · short '+Math.max(0,round(n-have))+'</p></div>';
  }).join('')+'<p>'+mealTotal(items,'kcal')+' kcal · '+mealTotal(items,'protein')+' g protein · '+money(mealTotal(items,'cost'))+' known cost</p>'+btn('meal-week','Edit weekly meals','secondary wide'));
}
function restaurantEntry(){
  const list=menuFoods();
  modal('Restaurant estimate','<p>Add portions from your labels or saved meals. Review and edit the totals before logging. These are personal estimates.</p><div id="dish-rows"></div>'+btn('add-side','Add component','secondary wide')+submit('Review estimate'),()=>{
    const parts=[...dialog.querySelectorAll('.dish-row')].map(row=>({...list[+row.querySelector('select').value],qty:+row.querySelector('input').value}));
    const result={name:'Restaurant estimate',qty:1};
    for(const k of nutrients)if(parts.every(x=>x[k]!=null))result[k]=mealTotal(parts,k);
    delete result.cost;editFood(-1,result);
  });
  const add=()=>$('#dish-rows').insertAdjacentHTML('beforeend','<div class="fields dish-row"><label>Food<select>'+list.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('')+'</select></label><label>Servings'+number('qty',1,0,100,.01)+'</label></div>');
  $('[data-action=add-side]').onclick=add;add();
}
function supplies(){
  const items=food.reminders||[];
  modal('Supplement supply','<p>One serving deducted per completed daily reminder. Set remaining servings and estimated daily use.</p>'+items.map((x,i)=>'<h3>'+esc(x.name)+'</h3><div class="fields"><label>Remaining'+number('s'+i,Number(x.stock??0),0,99999,.01)+'</label><label>Daily use'+number('u'+i,Number(x.use||1),.01,999,.01)+'</label></div><div class="fields"><label>Pack R'+number('cost'+i,+x.packCost||0,0,999999,.01)+'</label><label>Servings per pack'+number('pack'+i,+x.pack||1,1,99999)+'</label></div><p>'+money((x.packCost||0)*(x.use||1)/(x.pack||1))+' per day · '+Math.floor((x.stock||0)/(x.use||1))+' full days left · restock by '+shiftDate(dateKey(),Math.floor((x.stock||0)/(x.use||1)))+'</p>').join('')+(items.length?submit('Update supply'):'')+btn('supplements','Manage reminders','secondary wide'),data=>{
    items.forEach((x,i)=>{x.stock=+data.get('s'+i);x.use=+data.get('u'+i);x.packCost=+data.get('cost'+i);x.pack=+data.get('pack'+i);});if(saveFood())supplies();
  });
}
function takeSupplement(i){
  const x=food.reminders[i];if(!x||x.done===dateKey())return;
  x.done=dateKey();if(x.stock!=null)x.stock=round(Math.max(0,x.stock-1));saveFood();render();
}
function phaseReport(){
  modal('Compare nutrition phases',phaseTimeline().map(x=>{
    const entries=Object.entries(food.days).filter(([d,v])=>d>=x.start&&d<=x.end&&v.items.length&&v.mode===x.name);
    const avg=k=>entries.length?round(entries.reduce((s,[d,v])=>s+mealTotal(v.items,k),0)/entries.length):'—';
    const weights=weighIns.filter(r=>r.date>=x.start&&r.date<=x.end);
    return '<div class="plan-item"><b>'+esc(x.name)+'</b><p>'+esc(x.start)+' to '+esc(x.end)+' · '+entries.length+' days with meals</p><p>Mean '+avg('kcal')+' kcal · '+avg('protein')+' g protein</p><p>'+(weights.length>1?'Mass change · '+round(weights.at(-1).values[0]-weights[0].values[0])+' kg':'Need two weigh-ins')+'</p></div>';
  }).join('')||'<p>Set a goal in Nutrition to start a phase.</p>');
}
