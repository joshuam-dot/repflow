'use strict';

const localFoods=[
 ['Bokomo Weet-Bix Original · 40 g',592,5,25,1.1,4.8,'https://bokomo.co.za/our-products/weet-bix/products/weet-bix-original/'],
 ['Tusk Super Maize Meal · dry 100 g',1445,7.4,74,.86,3.55,'https://www.tusksupermaize.co.za/products/'],
 ['BB Wholewheat Brown Bread · 100 g',1014,9.1,40,3.5,12,'https://foodservices.premierfmcg.com/OurProducts/BBWholewheatBrownBread'],
 ['BB Sliced Brown Bread · 100 g',990,8.5,43,3.2,7.8,'https://foodservices.premierfmcg.com/OurProducts/BBBrownSlicedBread'],
 ['Blue Ribbon Classic Brown · 100 g',959,5.6,42,2.2,8.5,'https://foodservices.premierfmcg.com/OurProducts/ClassicBrownBread']
].map(([name,kj,protein,carbs,fat,fibre,source])=>({name,kcal:Math.round(kj/4.184),protein,carbs,fat,fibre,source}));
const macros=['carbs','fat','fibre'],nutrients=['kcal','protein',...macros,'cost'];
const money=n=>'R'+Number(n).toFixed(2);
function kitchenLinks(){
  return '<div class="analysis-links kitchen">'+[['scan','Scan product'],['recipe','Recipe & prep'],['meal-week','Meal planner'],['pantry','Pantry & costs'],['supplements','Supplements']].map(([a,n])=>btn(a,n,'toolbtn')).join('')+'</div>'+dueItems();
}
function foodExtra(x){
  return `<div class="fields">${macros.map((k,i)=>`<label>${['Carbs','Fat','Fibre'][i]} g<input type="number" name="${k}" min="0" step=".01" max="9999" inputmode="decimal" value="${x[k]??''}"></label>`).join('')}</div>
    <label>Price per serving (R)<input type="number" inputmode="decimal" name="cost" min="0" max="99999" step=".01" value="${x.cost??''}"></label>
    <label>Barcode<input name="barcode" inputmode="numeric" pattern="[0-9]{6,18}" value="${esc(x.barcode||'')}" maxlength="18"></label>
    <label>Food group<select name="group">${['Other','Protein','Grain','Dairy','Fruit','Vegetable','Fat'].map(g=>'<option '+(x.group===g?'selected':'')+'>'+g+'</option>').join('')}</select></label>`;
}
function extraFoodValues(data){
  const extra={barcode:data.get('barcode'),group:data.get('group')};
  for(const key of [...macros,'cost'])if(data.get(key)!=='')extra[key]=+data.get(key);
  return extra;
}
function scanFood(){
  const supported=!!window.BarcodeDetector;
  modal('Find a barcode',`<p>Search saved products on this device. For a new code, enter label details once and save the food.</p>
    ${supported?'<label>Take a barcode photo<input type="file" accept="image/*" capture="environment" id="barcode-image"></label>':'<p>Camera scanning is unavailable in this browser. Enter the number below.</p>'}
    <label>Barcode digits<input name="barcode" pattern="[0-9]{6,18}" inputmode="numeric" maxlength="18" required></label>${submit('Find product')}`,data=>{
      const barcode=data.get('barcode'),item=food.meals.find(x=>x.barcode===barcode);
      editFood(NaN,item||{barcode});$('[name=favourite]').checked=!item;
    });
  if(supported)$('#barcode-image').onchange=async ev=>{
    if(!ev.target.files.length)return;
    try{
      const pic=await createImageBitmap(ev.target.files[0]);
      const found=await new BarcodeDetector().detect(pic);pic.close();
      const match=found.find(x=>/^[0-9]{6,18}$/.test(x.rawValue));
      if(!match)throw Error();
      if(ev.target.isConnected)$('[name=barcode]').value=match.rawValue;
    }catch{if(ev.target.isConnected)$('#error').textContent='Could not read this image. Type the code below.';}
  };
}
function menuFoods(){
  const list=[...food.meals,...localFoods];
  for(const d of Object.values(food.days))for(const x of d.items)if(!list.some(y=>y.name===x.name))list.push(x);
  return list;
}
function recipeBuilder(){
  const list=menuFoods();
  modal('Recipe & meal prep',`<label>Recipe name<input name="recipe" maxlength="70" required></label>
    <p>Use servings from your library or diary. Log other ingredients once to make them available here.</p>
    <div id="recipe-rows"></div>${btn('more-ingredient','Add ingredient','secondary wide')}
    <div class="fields"><label>Portions${number('portions',4,1,200)}</label><label>Batches${number('batches',1,1,50)}</label></div>
    <div id="prep"></div>${submit('Save as meal')}`,data=>{
      const name=data.get('recipe').trim();
      if(!name||food.meals.some(x=>x.name===name))return $('#error').textContent='Use a unique recipe name.';
      const {per,ingredients}=calculate();
      food.meals.unshift({name,qty:1,...per,ingredients:ingredients.map(x=>x.item.name).join(', '),recipe:ingredients.map(x=>({name:x.item.name,qty:x.qty/+data.get('portions')}))});
      saveDiary();
    });
  function calculate(){
    const portions=+$('[name=portions]').value||1,batches=+$('[name=batches]').value||1;
    const ingredients=[...dialog.querySelectorAll('.ingredient')].map(row=>({item:list[+row.querySelector('select').value],qty:+row.querySelector('input').value}));
    const per={};
    for(const key of nutrients)if(ingredients.every(x=>x.item[key]!=null))per[key]=round(ingredients.reduce((s,x)=>s+x.item[key]*x.qty,0)/portions);
    $('#prep').innerHTML=`<p class="tip">Each of ${batches*portions} portions · ${per.kcal} kcal · ${per.protein} g protein<br>${macros.map(k=>k+' '+(per[k]!=null?per[k]+' g':'—')).join(' · ')}<br>${per.cost!=null?money(per.cost)+' / portion':'Add ingredient prices to calculate cost'}</p>
      ${ingredients.map(x=>'<p>'+esc(x.item.name)+' × '+round(x.qty*batches)+'</p>').join('')}<p class="hint">A dash means some ingredient labels lack this value.</p>`;
    return {ingredients,per};
  }
  function add(){
    const row=document.createElement('div');row.className='line ingredient';
    row.innerHTML=`<select aria-label="Ingredient">${list.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('')}</select>${number('amount',1,.01,999,.01,'aria-label="Servings per batch" class="small-num"')}${btn('remove-ingredient','×','icon','Remove ingredient')}`;
    row.querySelector('button').onclick=()=>{if($('#recipe-rows').children.length>1){row.remove();calculate();}};
    $('#recipe-rows').append(row);calculate();
  }
  $('[data-action="more-ingredient"]').onclick=add;
  dialog.querySelector('form').oninput=calculate;add();
}
function mealWeek(offset=0){
  const start=shiftDate(monday(diaryDate),7*offset),list=menuFoods();
  food.planner??={};
  const dates=Array.from({length:7},(_,i)=>shiftDate(start,i));
  const planned=dates.flatMap(d=>food.planner[d]||[]);
  const cost=planned.reduce((s,x)=>s+(x.cost||0)*x.qty,0);
  modal('Weekly meals',`<div class="line">${btn('meal-back','‹','toolbtn','Previous week')}<b>${dayLabel(start)} – ${dayLabel(dates.at(-1))}</b>${btn('meal-next','›','toolbtn','Next week')}</div>
    <p>Planned cost · ${money(cost)} ${planned.some(x=>x.cost==null)?'· partial prices':''}</p>
    ${dates.map((d,i)=>`<div class="plan-item"><h3>${dayLabel(d)}</h3>${(food.planner[d]||[]).map((x,j)=>`<div class="line"><span>${esc(x.name)} × ${x.qty}</span>${btn('meal-log:'+i+':'+j,x.logged?'Logged':'Log','toolbtn','Log meal on '+d,!!x.logged||d>dateKey())}${btn('meal-remove:'+i+':'+j,'×','icon','Remove planned meal')}</div>`).join('')}</div>`).join('')}
    <label>Day<select name="meal-date">${dates.map(d=>'<option value="'+d+'" '+(d===diaryDate?'selected':'')+'>'+dayLabel(d)+'</option>').join('')}</select></label>
    <label>Meal<select name="meal">${list.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('')}</select></label><label>Portions${number('servings',1,.01,99,.01)}</label>
    ${submit('Add to plan')}${btn('shop-week','List missing ingredients','secondary wide')}`,data=>{
      (food.planner[data.get('meal-date')]??=[]).push({...list[+data.get('meal')],qty:+data.get('servings')});
      saveFood();mealWeek(offset);
    });
  $('[data-action="meal-back"]').onclick=()=>mealWeek(offset-1);
  $('[data-action="meal-next"]').onclick=()=>mealWeek(offset+1);
  $('[data-action="shop-week"]').onclick=()=>{
    const quantities=new Map();
    for(const x of planned.filter(x=>!x.logged))for(const part of x.recipe||(x.ingredients||x.name).split(',').map(n=>({name:n.trim(),qty:1})))quantities.set(part.name,(quantities.get(part.name)||0)+x.qty*part.qty);
    for(const [key,qty] of quantities){
      const need=round(qty-(food.pantry?.find(x=>x.name===key)?.qty||0));
      const name=key+' × '+need;
      if(need>0&&!food.shopping.some(x=>x.name===name&&!x.done))food.shopping.push({name,done:false});
    }
    saveFood();render();shoppingList();
  };
  dialog.querySelectorAll('[data-action^="meal-log:"],[data-action^="meal-remove:"]').forEach(b=>b.onclick=()=>{
    const [a,i,j]=b.dataset.action.split(':'),d=dates[i],x=food.planner[d][j];
    if(a==='meal-remove')food.planner[d].splice(j,1);
    else if(!x.logged){const day=foodDay(d,true);day.mode??=food.mode;day.items.push(chargeStock({...x}));x.logged=true;}
    saveFood();render();mealWeek(offset);
  });
}
function pantry(){
  const list=menuFoods(),stock=food.pantry??=[];
  const ranked=list.filter(x=>x.cost!=null&&x.protein>0).sort((a,b)=>a.cost/a.protein-b.cost/b.protein);
  const expenses=food.expenses??=[];
  const spent=expenses.filter(x=>x.date.startsWith(diaryDate.slice(0,7))).reduce((s,x)=>s+x.rand,0);
  modal('Pantry & costs',`<p>Groceries · ${diaryDate.slice(0,7)} · ${money(spent)}</p>
    <label>Product<select name="stock">${list.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('')}</select></label>
    <label>Servings on hand${number('stockQty',1,0,9999,.01)}</label>
    <label>Expiry date<input type="date" name="expiry"></label>
    <label>Servings purchased (for price history)<input type="number" name="purchased" min=".01" step=".01" max="99999"></label>
    <label>Optional grocery expense on ${diaryDate} (R)<input type="number" name="expense" step=".01" min="0" max="99999"></label>
    ${submit('Update inventory')}<p class="hint">Configure automatic deductions in Food & stock. Set serving prices when saving meals to rank them by cost per gram of protein.</p>
    ${stock.map((x,i)=>`<div class="line plan-item">${esc(x.name)} · ${x.qty} ${esc(x.expiry||'')}${btn('stock-edit:'+i,'Edit','toolbtn')}</div>`).join('')}
    <h3>Best value per gram of protein</h3>${ranked.slice(0,6).map(x=>'<p>'+esc(x.name)+' · '+money(x.cost/x.protein)+'/g · '+money(x.cost)+' per serving</p>').join('')||'<p>No priced meals yet.</p>'}
    <h3>Available swaps</h3>
    ${list.filter(x=>x.group&&x.group!=='Other'&&!stock.some(y=>y.name===x.name&&y.qty>0)).map(x=>{
      const alt=list.find(y=>y.name!==x.name&&y.group===x.group&&stock.some(z=>z.name===y.name&&z.qty>0));
      return alt?'<p>'+esc(x.name)+' → '+esc(alt.name)+'</p>':'';
    }).join('')||'<p>Save foods in the same group to find alternatives in stock.</p>'}
    <p class="hint">Compare labels before swapping. Foods in a group can have different nutrients and allergens.</p>
    ${priceTrends()}<h3>Purchases</h3>${expenses.map((x,i)=>`<div class="line plan-item">${esc(x.name)} · ${x.date} · ${money(x.rand)} ${x.qty?money(x.rand/x.qty)+'/serving':''}${btn('expense-remove:'+i,'×','icon','Remove purchase')}</div>`).join('')}`,data=>{
      const x=list[+data.get('stock')],qty=+data.get('stockQty');
      food.pantry=stock.filter(y=>y.name!==x.name);
      if(qty||food.autoStock)food.pantry.push({name:x.name,qty,batch:Date.now(),expiry:data.get('expiry')});
      if(+data.get('expense'))expenses.push({name:x.name,qty:+data.get('purchased'),rand:+data.get('expense'),date:diaryDate});
      saveFood();pantry();
    });
  stock.forEach((x,i)=>$('[data-action="stock-edit:'+i+'"]').onclick=()=>{
    const at=list.findIndex(y=>y.name===x.name);
    if(at<0){stock.splice(i,1);saveFood();return pantry();}
    $('[name=stock]').value=at;$('[name=stockQty]').value=x.qty;$('[name=expiry]').value=x.expiry||'';dialog.scrollTop=0;
  });
  expenses.forEach((x,i)=>$('[data-action="expense-remove:'+i+'"]').onclick=()=>{if(confirm('Remove this purchase?')){expenses.splice(i,1);saveFood();pantry();}});
}
function supplementList(){
  const list=food.reminders??=[];
  modal('Supplement reminders',`<p>Daily reminders appear in Repflow when open. Choose your own schedule.</p>
    ${list.map((x,i)=>`<div class="line plan-item">${esc(x.name)} · ${x.time}${btn('remind-delete:'+i,'Remove','toolbtn')}</div>`).join('')}
    <label>Name<input name="item" maxlength="60" required></label><label>Time<input type="time" name="time" required value="08:00"></label>${submit('Save reminder')}`,data=>{
      list.push({name:data.get('item'),time:data.get('time')});saveDiary();
    });
  list.forEach((x,i)=>$('[data-action="remind-delete:'+i+'"]').onclick=()=>{list.splice(i,1);saveFood();render();supplementList();});
}
function dueItems(){
  const now=new Date().toTimeString().slice(0,5);
  return '<div class="daily-tasks">'+(food.reminders||[]).map((x,i)=>x.time<=now&&x.done!==dateKey()?btn('taken:'+i,icon('check',15)+esc(x.name)+' · '+x.time+' · Done','toolbtn'):'').join('')+photoReminder()+'</div>';
}
