'use strict';
function marketDesk(){
  const items=food.combos||[],waste=(food.waste||[]).filter(x=>x.date.startsWith(diaryDate.slice(0,7))).reduce((s,x)=>s+x.rand,0);
  modal('Kitchen & prices',`<p class="kicker">${diaryDate} · saved prices in rand</p>
    <div class="feature-grid">${[['prices','Price book'],['batch','Prep containers'],['basket','Meal combos'],['waste','Waste · '+money(waste)],['calendar','Food & training'],['supply-plus','Supplement costs']].map(([a,n])=>btn(a,n,'toolbtn')).join('')}</div>
    <h3 class="spaced">Favourite combinations</h3>
    ${items.map((x,i)=>'<div class="plan-item"><b>'+esc(x.name)+'</b><p>'+mealTotal(x.items,'kcal')+' kcal · '+mealTotal(x.items,'protein')+' g protein</p>'+btn('combo:'+i,'Log on '+diaryDate,'primary wide')+btn('forget-combo:'+i,'Remove favourite','textbutton wide')+'</div>').join('')||'<p>Save a group of foods to log together in one tap.</p>'}
    ${btn('recipe','Build a recipe','secondary wide')+btn('meal-week','Plan your week','secondary wide')+btn('pantry','Pantry & replacements','secondary wide')}`);
  const actions={prices:priceBook,batch:prepBoxes,basket:comboBuilder,waste:foodWaste,calendar:()=>jointCalendar(),'supply-plus':supplies};
  for(const [k,fn] of Object.entries(actions))$('#dialog [data-action="'+k+'"]').onclick=fn;
  items.forEach((x,i)=>{
    $('[data-action="combo:'+i+'"]').onclick=()=>{
      const day=foodDay(diaryDate,true);day.mode??=food.mode;
      day.items.push(...x.items.map(y=>chargeStock({...y})));saveDiary();
    };
    $('[data-action="forget-combo:'+i+'"]').onclick=()=>{items.splice(i,1);saveFood();marketDesk();};
  });
}
function priceBook(){
  const stores=['Checkers','Shoprite','Pick n Pay','Woolworths','SPAR','Food Lover’s Market'],prices=food.prices||[];
  const selected=food.shopping.filter(x=>!x.done).map(x=>x.name.trim().toLowerCase()),all=[...new Set(prices.map(x=>x.name.toLowerCase()))],basket=selected.length?[...new Set(selected)]:all;
  const totals=stores.map(shop=>{
    const costs=basket.map(n=>prices.find(x=>x.shop===shop&&x.name.toLowerCase()===n)).filter(Boolean);
    return {shop,total:costs.reduce((a,x)=>a+x.rand/x.qty,0),count:costs.length};
  }).filter(x=>x.count).sort((a,b)=>b.count-a.count||a.total-b.total);
  modal('Price book',`<p>Compare one serving per ${selected.length?'unchecked shopping item':'saved product'}. Use matching product names and serving sizes. Only complete baskets can win. Prices come from your entries.</p>
    ${totals.map((x,i)=>'<p class="plan-item">'+(i===0&&x.count===basket.length?'★ Cheapest complete basket · ':'')+x.shop+' · '+money(x.total)+' · '+x.count+'/'+basket.length+'</p>').join('')}
    <label>Product<input name="product" list="produce" required maxlength="70"></label>
    <datalist id="produce">${[...new Set([...menuFoods(),...food.shopping,...prices].map(x=>x.name))].map(n=>'<option value="'+esc(n)+'"></option>').join('')}</datalist>
    <label>Supermarket<select name="shop">${stores.map(x=>'<option>'+x+'</option>').join('')}</select></label>
    <div class="fields"><label>Pack price R${number('rand','',.01,99999,.01)}</label><label>Servings${number('qty',1,.01,99999,.01)}</label></div>${submit('Save price')}
    ${all.map(n=>{
      const matches=prices.filter(x=>x.name.toLowerCase()===n).sort((a,b)=>a.rand/a.qty-b.rand/b.qty);
      return '<div class="plan-item"><b>'+esc(matches[0].name)+'</b>'+matches.map((x,i)=>'<p>'+(i?'':'★ ')+esc(x.shop)+' · '+money(x.rand/x.qty)+' / serving · '+esc(x.date)+' '+btn('del-price:'+prices.indexOf(x),'Remove','textbutton')+'</p>').join('')+'</div>';
    }).join('')}`,f=>{
    const name=f.get('product').trim(),shop=f.get('shop');
    if(!name)return $('#error').textContent='Enter the name used on your shopping list.';
    food.prices=prices.filter(x=>x.name.toLowerCase()!==name.toLowerCase()||x.shop!==shop);
    food.prices.push({name,shop,qty:+f.get('qty'),rand:+f.get('rand'),date:dateKey()});if(saveFood())priceBook();
  });
  prices.forEach((x,i)=>$('[data-action="del-price:'+i+'"]').onclick=()=>{prices.splice(i,1);saveFood();priceBook();});
}
function foodChoices(items){
  return items.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('');
}
function prepBoxes(){
  const items=menuFoods().filter(x=>x.recipe?.length);
  if(!items.length)return recipeBuilder();
  modal('Prep containers',`<label>Recipe<select name="meal">${foodChoices(items)}</select></label>
    <div class="fields"><label>Containers${number('boxes',4,1,100)}</label><label>Servings in each${number('size',1,.01,99,.01)}</label></div>
    <label>Optional total cooked weight (g)<input type="number" name="grams" min="1" max="100000"></label>
    <div id="portion-report"></div>${submit('Plan one container per day from '+diaryDate)}`,f=>{
    food.planner??={};
    for(let i=0;i<+f.get('boxes');i++)(food.planner[shiftDate(diaryDate,i)]??=[]).push({...items[+f.get('meal')],qty:+f.get('size'),logged:false});
    if(saveFood())jointCalendar();
  });
  const form=$('#dialog form');
  form.oninput=()=>{
    const f=new FormData(form),item=items[+f.get('meal')],qty=+f.get('size'),n=+f.get('boxes');
    $('#portion-report').innerHTML='<div class="plan-item">Each · '+(f.get('grams')?round(+f.get('grams')/n)+' g · ':'')+round(qty*item.kcal)+' kcal · '+round(qty*item.protein)+' g protein</div><h3>Whole batch</h3>'+stockNeeds({...item,qty:n*qty}).map(x=>'<p>'+esc(x.name)+' × '+x.qty+'</p>').join('');
  };form.oninput();
}
function comboBuilder(){
  const list=menuFoods();
  modal('Meal combos','<label>Favourite name<input maxlength="60" name="title" required></label><p>Tick foods and set portions per meal.</p>'+list.map((x,i)=>'<div class="line"><label class="checkbox"><input type="checkbox" name="add" value="'+i+'">'+esc(x.name)+'</label>'+number('q'+i,1,.01,999,.01,'class="small-num" aria-label="Servings"')+'</div>').join('')+submit('Save favourite'),f=>{
    const items=f.getAll('add').map(i=>({...list[i],qty:+f.get('q'+i),usedStock:undefined}));
    if(!items.length)return $('#error').textContent='Choose at least one food.';
    (food.combos??=[]).push({name:f.get('title'),items});if(saveFood())marketDesk();
  });
}
function foodWaste(){
  const stock=(food.pantry||[]).filter(x=>x.qty>0);
  modal('Food waste','<p>Discarding portions deducts stock and tracks the estimated loss.</p>'+(stock.length?'<label>Pantry item<select name="waste">'+foodChoices(stock)+'</select></label><label>Servings discarded'+number('qty',1,.01,99999,.01)+'</label><label>Value per serving R'+number('cost','',0,99999,.01)+'</label>'+submit('Record waste'):btn('pantry','Add pantry stock','secondary wide'))+(food.waste||[]).slice(-20).reverse().map(x=>'<p>'+esc(x.date)+' · '+esc(x.name)+' · '+money(x.rand)+'</p>').join(''),f=>{
    const x=stock[+f.get('waste')],qty=+f.get('qty');
    if(qty>x.qty)return $('#error').textContent='Only '+x.qty+' servings in stock.';
    (food.waste??=[]).push({name:x.name,qty,rand:round(qty*+f.get('cost')),date:diaryDate});x.qty=round(x.qty-qty);if(saveFood())marketDesk();
  });
  const input=$('#dialog [name=waste]');
  if(input){input.onchange=()=>{const name=stock[+input.value].name;$('#dialog [name=cost]').value=menuFoods().find(y=>y.name===name)?.cost??'';};input.onchange();}
}
function jointCalendar(offset=0){
  const start=shiftDate(monday(diaryDate),offset*7),training=allTraining(),available=menuFoods().filter(x=>stockNeeds({...x,qty:1}).every(p=>food.pantry?.some(s=>s.name===p.name&&s.qty>=p.qty)));
  const planned=new Map();
  for(let x=scheduledNext(),i=0;x&&i<60&&x.date<=shiftDate(start,6);i++,x=advanceDate(x))planned.set(x.date,nameOfDay(x.d));
  const swaps=[];let due=0,met=0;
  const days=Array.from({length:7},(_,i)=>{
    const d=shiftDate(start,i),items=foodDay(d).items,plan=food.planner?.[d]||[],sets=training.filter(x=>dayOf(x)===d).reduce((a,r)=>a+successfulSets(r),0);
    const hits=plan.filter(x=>x.logged).length;
    if(d<=dateKey()){due+=plan.length;met+=hits;}
    const suggestions=plan.filter(x=>!x.logged&&stockNeeds(x).some(p=>!food.pantry?.some(y=>y.name===p.name&&y.qty>=p.qty))).map(x=>{
      const alt=available.filter(y=>y.name!==x.name).sort((a,b)=>Math.abs(a.protein-x.protein*x.qty)-Math.abs(b.protein-x.protein*x.qty))[0];
      if(!alt)return '';
      const j=swaps.push({plan,x,alt})-1;
      return btn('swap-meal:'+j,'Swap '+esc(x.name)+' for '+esc(alt.name)+' · '+alt.protein+' g protein','secondary wide');
    }).join('');
    return '<div class="plan-item"><b>'+esc(dayLabel(d))+' · '+(sets?sets+' sets':planned.get(d)||dayType(d))+'</b><p>Meals logged from plan · '+hits+'/'+plan.length+'</p><p>Plan → diary · '+mealTotal(plan,'kcal')+' → '+mealTotal(items,'kcal')+' kcal<br>'+mealTotal(plan,'protein')+' → '+mealTotal(items,'protein')+' g protein</p>'+dayContext(d)+suggestions+'</div>';
  }).join('');
  modal('Food & training','<div class="line">'+btn('earlier','‹','toolbtn')+'<b>'+start+'</b>'+btn('later-week','›','toolbtn')+'</div><p>'+(due?Math.round(met*100/due)+'% of planned meals logged through today.':'No planned meals due yet.')+' Swaps use one available serving with similar protein. Check ingredients and allergens first.</p>'+days);
  $('[data-action=earlier]').onclick=()=>jointCalendar(offset-1);$('[data-action=later-week]').onclick=()=>jointCalendar(offset+1);
  swaps.forEach(({plan,x,alt},j)=>$('[data-action="swap-meal:'+j+'"]').onclick=()=>{
    plan[plan.indexOf(x)]={...alt,qty:1,logged:false};if(saveFood())jointCalendar(offset);
  });
}
