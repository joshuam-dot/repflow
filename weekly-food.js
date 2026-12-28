'use strict';
// Search a bounded set of whole-serving menus. Existing meals are always preserved.
function pricedKitchen(){
  const unitCost=name=>{
    const quotes=(food.prices||[]).filter(x=>x.name.toLowerCase()===name.toLowerCase()&&x.qty>0).map(x=>x.rand/x.qty);
    if(quotes.length)return Math.min(...quotes);
    return food.meals.find(x=>x.name===name)?.cost;
  };
  return menuFoods().map(x=>{
    const ingredients=stockNeeds({...x,qty:1});
    const cost=ingredients.every(z=>unitCost(z.name)!=null)?round(ingredients.reduce((s,z)=>s+z.qty*unitCost(z.name),0)):x.cost;
    return {...x,qty:1,cost,logged:false,usedStock:undefined};
  }).filter(x=>x.kcal>0&&Number.isFinite(x.protein)&&Number.isFinite(x.cost)&&x.cost>=0);
}
function pantryInfo(x,date,stock=food.pantry||[]){
  const parts=stockNeeds(x);
  const amounts=parts.map(z=>stock.find(s=>s.name===z.name&&s.qty>=z.qty&&(!s.expiry||s.expiry>=date)));
  return {ready:amounts.every(Boolean),soon:amounts.some(s=>s?.expiry&&s.expiry<=shiftDate(date,3))};
}
function stockIdeas(){
  const menu=menuFoods().filter(x=>pantryInfo({...x,qty:1},dateKey()).ready).sort((a,b)=>Number(pantryInfo({...b,qty:1},dateKey()).soon)-Number(pantryInfo({...a,qty:1},dateKey()).soon));
  return menu.slice(0,6).map(x=>'<p>'+esc(x.name)+' · '+Number(x.kcal)+' kcal · '+Number(x.protein)+' g protein'+(pantryInfo({...x,qty:1},dateKey()).soon?' · use soon':'')+'</p>').join('')||'<p>Update your pantry to see meals you can make now.</p>';
}
function proteinValue(limit=100){
  const list=pricedKitchen().filter(x=>x.protein>0&&x.cost>0&&x.cost<=limit).sort((a,b)=>a.cost/a.protein-b.cost/b.protein);
  return list.slice(0,6).map(x=>'<p>'+esc(x.name)+' · '+money(x.cost*100/x.protein)+' per 100 g protein · '+round(Math.floor(limit/x.cost)*x.protein)+' g for up to '+money(limit)+'</p>').join('')||'<p>Save serving prices and protein values to compare foods.</p>';
}
function plannedTraining(start){
  const dates=new Map();
  for(let x=scheduledNext(),n=0;x&&n<60&&x.date<=shiftDate(start,6);n++,x=advanceDate(x))dates.set(x.date,nameOfDay(x.d));
  return dates;
}
function pantryUse(stock,x,date,shopping){
  for(const z of stockNeeds(x)){
    const s=stock.find(s=>s.name===z.name&&(!s.expiry||s.expiry>=date)),used=Math.min(s?.qty||0,z.qty);
    if(s)s.qty=round(s.qty-used);
    if(z.qty>used)shopping.set(z.name,round((shopping.get(z.name)||0)+z.qty-used));
  }
}
function weekMenu(menu,budget,start,pantryOnly){
  const stock=structuredClone(food.pantry||[]),shopping=new Map(),training=plannedTraining(start);
  const plan=[],frequency=new Map();
  let remaining=budget,missingPrice=false;
  for(let i=0;i<7;i++){
    const d=shiftDate(start,i),day=foodDay(d),kind=day.dayType||(training.has(d)?'Training':dayType(d)),mode=day.mode||food.mode;
    const goals={...(food.targets[mode]||{}),...food.byDay?.[mode]?.[kind]};
    const planned=(food.planner?.[d]||[]).filter(x=>!x.logged),base=day.items.concat(planned);
    remaining=round(remaining-mealTotal(base,'cost'));
    if(base.some(x=>x.cost==null))missingPrice=true;
    plan.push({d,kind,goals,base,planned,items:[]});
  }
  for(const [i,row] of plan.entries()){
    const {d,goals,base,planned}=row;
    for(const x of planned)pantryUse(stock,x,d,shopping);
    if(!goals.kcal)continue;
    const calories=goals.kcal-mealTotal(base,'kcal'),protein=Math.max(0,(goals.protein||0)-mealTotal(base,'protein'));
    if(calories<=0)continue;
    const ceiling=remaining/(7-i),eligible=menu.filter(x=>x.cost<=ceiling&&(!pantryOnly||pantryInfo(x,d,stock).ready));
    const candidates=eligible.sort((a,b)=>Number(pantryInfo(b,d,stock).soon)-Number(pantryInfo(a,d,stock).soon)||(frequency.get(a.name)||0)-(frequency.get(b.name)||0)||a.cost/Math.max(1,a.protein)-b.cost/Math.max(1,b.protein)).slice(0,10);
    const current=[];let best=Infinity;
    const urgency=candidates.map(x=>pantryInfo(x,d,stock).soon);
    function search(j,n,k,p,c,bonus){
      if(k>calories*1.05||round(c)>ceiling)return;
      const distance=Math.abs(calories-k)/goals.kcal+Math.max(0,protein-p)/Math.max(1,goals.protein||1)+c/Math.max(1,ceiling)*.12-bonus;
      if(n&&distance<best){
        const trial=pantryOnly?structuredClone(stock):[],missing=new Map();
        if(pantryOnly)for(const x of current)pantryUse(trial,x,d,missing);
        if(!missing.size){best=distance;row.items=current.slice();}
      }
      if(n>=7)return;
      for(let a=j;a<candidates.length;a++){
        const x=candidates[a];
        for(let qty=1;qty<=Math.min(3,7-n);qty++){
          if(c+qty*x.cost>ceiling+.001||k+qty*x.kcal>calories*1.05)break;
          current.push({...x,qty});search(a+1,n+qty,k+qty*x.kcal,p+qty*x.protein,c+qty*x.cost,bonus+(urgency[a] ? .04 : 0)+.008/(1+(frequency.get(x.name)||0)));current.pop();
        }
      }
    }
    search(0,0,0,0,0,0);
    for(const x of row.items){pantryUse(stock,x,d,shopping);frequency.set(x.name,(frequency.get(x.name)||0)+1);}
    remaining=round(remaining-mealTotal(row.items,'cost'));
  }
  return {plan,shopping,remaining,missingPrice};
}
function mealAuto(){
  const list=pricedKitchen(),month=monthKey(),day=new Date().getDate(),days=new Date(new Date().getFullYear(),new Date().getMonth()+1,0).getDate();
  const spend=(food.expenses||[]).filter(x=>x.date.startsWith(month)&&x.date<=dateKey()).reduce((a,b)=>a+b.rand,0);
  modal('Plan seven days',`<div class="plan-item"><b>Groceries · ${money(spend)} so far</b><p>Month-end forecast · ${money(spend/day*days)} at this pace, based on recorded purchases.</p></div>
    <details class="checklist"><summary>What can I eat now?</summary>${stockIdeas()}</details>
    <details class="checklist"><summary>Protein value · R100</summary>${proteinValue()}</details>
    <p>Use saved prices and your own training and rest targets. Review a seven-day plan before adding anything. Existing meals stay in place.</p>
    <label>Start<input type="date" name="start" required min="${dateKey()}" value="${dateKey()}"></label>
    <label>Weekly serving budget (R)${number('budget',Number(food.weekLimit)||Number(food.budget)*7||700,.01,999999,.01)}</label>
    <label class="checkbox"><input type="checkbox" name="pantry">Use only available pantry stock for new meals</label>
    <details class="checklist"><summary>Choose eligible foods · ${list.length}</summary>${list.map((x,i)=>'<label class="checkbox"><input type="checkbox" name="pick" value="'+i+'" checked>'+esc(x.name)+' · '+money(x.cost)+'</label>').join('')}</details>
    ${list.length?submit('Build a preview'):'<p>Save at least one food with a serving price first.</p>'}
    ${btn('food-plan','Your nutrition targets','secondary wide')+btn('market','Groceries & prices','secondary wide')+btn('takeaway-plus','Estimate restaurant or takeaway','secondary wide')}`,f=>{
      const menu=f.getAll('pick').map(i=>list[i]),budget=+f.get('budget'),start=f.get('start');
      if(!menu.length)return $('#error').textContent='Choose foods to include.';
      const {plan,shopping,remaining,missingPrice}=weekMenu(menu,budget,start,f.has('pantry'));
      const ready=plan.some(x=>x.items.length),prep=new Map();
      for(const row of plan)for(const x of row.items){
        const k=shiftDate(start,Math.floor(msDays(start,row.d)/3)*3)+' · '+x.name;
        prep.set(k,(prep.get(k)||0)+x.qty);
      }
      modal('Review weekly plan',`<p class="kicker">${money(budget-remaining)} / ${money(budget)} · known serving costs</p>
        <p>${remaining<0?'Already over budget. ':''}${missingPrice?'Some existing meals lack prices. ':''}These are partial meal suggestions, including items already booked. Review gaps, portions, allergens and prices before saving. Pantry servings still count toward value.</p>
        ${plan.map(x=>{
          const total=x.base.concat(x.items);
          return '<div class="plan-item"><b>'+dayLabel(x.d)+' · '+esc(x.kind)+'</b><p>'+x.items.map(m=>esc(m.name)+' × '+m.qty).join('<br>')+'</p><p>'+mealTotal(total,'kcal')+' / '+(+x.goals.kcal||'—')+' kcal · '+mealTotal(total,'protein')+' / '+(+x.goals.protein||'—')+' g protein</p>'+(!x.goals.kcal?'<p>Set a calorie target first.</p>':mealTotal(total,'kcal')<x.goals.kcal*.9||mealTotal(total,'protein')<(x.goals.protein||0)?'<p>Below target · adjust before using.</p>':'')+'</div>';
        }).join('')}
        <h3>Prep schedule</h3>${[...prep].map(([k,n])=>'<p>'+esc(k)+' × '+n+'</p>').join('')}
        <h3>Shopping after pantry</h3>${[...shopping].map(([k,n])=>'<p>'+esc(k)+' × '+n+' servings</p>').join('')||'<p>No extra items.</p>'}
        ${ready?'<label class="checkbox"><input type="checkbox" name="shop" checked>Add missing ingredients to shopping</label>'+submit('Add meals & save schedule'):''}
        ${btn('meal-auto','Adjust preview','secondary wide')}`,v=>{
        food.planner??={};food.weekLimit=budget;food.prepSchedule??={};
        for(const x of plan)(food.planner[x.d]??=[]).push(...x.items);
        for(const [name,n] of prep)(food.prepSchedule[name.slice(0,10)]??=[]).push({name:name.slice(13),qty:n});
        if(v.has('shop'))for(const [name,n] of shopping){
          const existing=food.shopping.find(x=>x.name===name&&!x.done);
          if(existing)existing.servings=n;else food.shopping.push({name,servings:n,done:false});
        }
        if(saveFood()){render();jointCalendar(Math.round(msDays(monday(diaryDate),monday(start))/7));}
      });
  });
}
