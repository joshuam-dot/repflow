'use strict';

const muscles = ['Chest', 'Shoulders', 'Triceps', 'Back', 'Biceps', 'Quads', 'Hamstrings', 'Calves', 'Abs'];
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const calendar = {3: [0, -1, 1, -1, 2, -1, -1], 6: [0, 1, 2, 3, 4, 5, -1]};
const titles = ['Push', 'Pull', 'Legs'];
const groups = [['Chest', 'Shoulders', 'Triceps'], ['Back', 'Biceps', 'Rear delts'], ['Quads', 'Hamstrings', 'Glutes', 'Calves']];

// The Dysfunctional Lifters Handbook, printed pages 71–74. First choice is the default.
function exercise(name, muscle, low, high = low, step = 2.5, sets = 3, alternatives = []) {
  return {name, muscle, low, high, step, sets, alternatives};
}
const bench = exercise('Bench Press', 0, 8, 10);
const fly = exercise('Chest Fly', 0, 10, 12, 1, 3, ['Dumbbell Chest Fly', 'Machine Chest Fly']);
const lateral = exercise('Lateral Raise', 1, 12, 12, 1);
const deadlift = exercise('Barbell Deadlift', 3, 6, 8, 2.5, 3, ['Bent-Over Row']);
const pulldown = exercise('Lat Pulldown', 3, 8, 10, 2.5, 3, ['Pull-Up']);
const row = exercise('Seated Cable Row', 3, 10, 12);
const face = exercise('Face Pull', 1, 12, 12, 1);
const curl = exercise('Barbell Biceps Curl', 4, 10, 12, 1);
const squat = exercise('Back Squat', 5, 8, 10);
const calf = exercise('Standing Calf Raise', 7, 12, 15, 2.5, 4);
// Append only. A variation's index is part of its permanent workout history ID.
const substitutes = {
  'Bench Press':['Dumbbell Chest Press','Machine Chest Press'],
  'Seated Overhead Shoulder Press':['Seated Dumbbell Shoulder Press','Machine Shoulder Press'],
  'Lateral Raise':['Cable Lateral Raise','Machine Lateral Raise'],
  'Triceps Cable Extension':['Dumbbell Triceps Extension','Rope Pushdown'],
  'Barbell Deadlift':['Dumbbell Deadlift'], 'Deadlift':['Dumbbell Deadlift'],
  'Lat Pulldown':['Machine Lat Pulldown'],
  'Seated Cable Row':['Seated Machine Row','Dumbbell Row'],
  'Face Pull':['Banded Face Pull','Reverse Dumbbell Fly'],
  'Barbell Biceps Curl':['Dumbbell Curl','Cable Curl'],
  'Back Squat':['Goblet Squat','Hack Squat'],
  'Romanian Deadlift':['Dumbbell Romanian Deadlift'],
  'Leg Press':['Dumbbell Lunge','Hack Squat'],
  'Leg Curl':['Seated Leg Curl'],
  'Standing Calf Raise':['Leg Press Calf Raise','Seated Calf Raise'],
  'Overhead Shoulder Press':['Dumbbell Shoulder Press','Machine Shoulder Press'],
  'Triceps Pushdown':['Rope Pushdown','Dumbbell Triceps Extension'],
  'Calf Raise':['Leg Press Calf Raise','Seated Calf Raise'],
  'Incline Dumbbell Press':['Incline Bench Press','Machine Chest Press'],
  'Dumbbell Shoulder Press':['Overhead Shoulder Press','Machine Shoulder Press'],
  'Skull Crusher':['Dumbbell Skull Crusher','Triceps Pushdown'],
  'Barbell Row':['Dumbbell Row','Seated Cable Row'],
  'Chin-Up':['Underhand Lat Pulldown','Pull-Up'],
  'Hammer Curl':['Rope Curl','Dumbbell Curl'],
  'Dumbbell Lunges':['Reverse Dumbbell Lunge','Leg Press'],
  'Leg Extension':['Single Leg Extension','Goblet Squat'],
  'Seated Calf Raise':['Standing Calf Raise','Leg Press Calf Raise']
};
const plans = {
  3: [
    [bench, exercise('Seated Overhead Shoulder Press', 1, 8, 10), fly, lateral, exercise('Triceps Cable Extension', 2, 10, 12, 1)],
    [deadlift, pulldown, row, face, curl],
    [squat, exercise('Romanian Deadlift', 6, 8, 10), exercise('Leg Press', 5, 10, 12, 2.5, 3, ['Dumbbell Lunge']), exercise('Leg Curl', 6, 10, 12), calf]
  ],
  6: [
    [bench, exercise('Overhead Shoulder Press', 1, 8, 10), fly, exercise('Triceps Pushdown', 2, 10, 12, 1)],
    [exercise('Deadlift', 3, 6, 8, 2.5, 3, ['Barbell Row']), pulldown, row, curl],
    [squat, exercise('Leg Curl', 6, 10, 12, 2.5, 3, ['Romanian Deadlift']), exercise('Leg Press', 5, 10, 12), exercise('Calf Raise', 7, 12, 15, 2.5, 4)],
    [exercise('Incline Dumbbell Press', 0, 8, 10, 1), exercise('Dumbbell Shoulder Press', 1, 8, 10, 1), lateral, exercise('Skull Crusher', 2, 10, 12, 1)],
    [exercise('Barbell Row', 3, 8, 10), exercise('Chin-Up', 3, 8, 10, 1), face, exercise('Hammer Curl', 4, 10, 12, 1)],
    [exercise('Romanian Deadlift', 6, 8), exercise('Dumbbell Lunges', 5, 10, 10, 1), exercise('Leg Extension', 5, 12), exercise('Seated Calf Raise', 7, 15, 15, 2.5, 4)]
  ]
};
for(const e of new Set(Object.values(plans).flat(2))) {
  e.alternatives=[...new Set([...e.alternatives,...(substitutes[e.name]||[])])];
}
function fresh() {
  return {version: 1, split: 3, positions: {3: [1, 0], 6: [1, 0]}, history: [], accessories: [], choices: {}, steps: {}};
}
const round = n => Math.round(n * 100) / 100;
function recommendation(ex, result) {
  if (!result) return null;
  const kg = Math.min(...result.weights);
  const reps = Math.min(...result.reps);
  const uniform = result.weights.every(w => w === kg);
  const goal = (weight, count, why) => ({kg: round(weight), reps: count, why});
  if (!uniform) return goal(kg, ex.low, 'Mixed weights • start at the lightest load');
  if (reps < ex.low) return goal(Math.max(0, kg - ex.step), ex.low, 'Below range • ease back');
  if (result.hold) return goal(kg, Math.min(reps, ex.high), 'Repeat this effort');
  if (reps >= ex.high) {
    if (kg && ex.step > kg * .1 + .00001) return goal(kg, ex.high, 'Step above 10% • choose a smaller increase');
    return goal(kg + ex.step, ex.low, 'Top of range • add weight');
  }
  return goal(kg, reps + 1, 'Keep weight • build reps');
}
function workout(state, day, week) {
  const split = state.split;
  return plans[split][day].flatMap((base, i) => {
    const slot = [split, day, i].join('-');
    const choices = [base.name, ...base.alternatives];
    const selectedWeek = Math.max(0, ...Object.keys(state.choices)
      .filter(k=>k.startsWith(slot+'@')).map(k=>Number(k.split('@')[1])).filter(w=>w<=week));
    const usual = state.choices[slot+'@'+selectedWeek] || 0;
    const pinned = choices.findIndex((_,j)=>state.drafts?.[slot+'-'+j+'@'+week] ||
      state.history.some(h=>h.id===slot+'-'+j && h.week===week));
    const choice = pinned>=0 ? pinned : state.swaps?.[slot+'@'+week] ?? usual;
    const name=choices[choice];
    const step=choice && /Dumbbell|Rope|Curl|Lateral Raise|Pull-Up/.test(name)?1:base.step;
    const main = {...base, name, choices, usual, step, slot, id: slot + '-' + choice};
    const extras = state.accessories.filter(a => a.slot === slot && a.from <= week && (!a.until || week < a.until));
    return [main, ...extras].flatMap(e=>{
      const change=state.revisions?.filter(x=>x.id===e.id&&x.w<=week).sort((a,b)=>b.w-a.w)[0];
      const logged=state.history.find(h=>h.id===e.id&&h.week===week);
      if(change&&week<change.w+change.pause&&!logged&&!state.drafts?.[e.id+'@'+week])return [];
      return [{...e,...(change?{low:change.low,high:change.high}:{}),sets:logged?.weights.length??change?.sets??e.sets,step:change?.step??state.steps[e.id]??e.step}];
    });
  });
}
function workingResult(r) {
  if(!r?.methods)return r;
  const use=r.weights.map((_,i)=>i).filter(i=>!['skip','drop','extra'].includes(r.methods[i]?.kind));
  return use.length?{...r,weights:use.map(i=>r.weights[i]),reps:use.map(i=>r.reps[i])}:null;
}
function records(state, id, week) {
  let previous, current;
  for (const entry of state.history) {
    if(entry.id!==id&&(!state.links?.[id]||state.links[entry.id]!==state.links[id]))continue;
    if(entry.id===id&&entry.week===week)current=entry;
    const earlier=entry.week<week||entry.week===week&&entry.day<Number(id[2]);
    if(earlier&&workingResult(entry)&&(!previous||entry.week>previous.week||entry.week===previous.week&&entry.day>previous.day))previous=entry;
  }
  return {previous, current};
}
function logResult(state, ex, day, week, weights, reps, hold = false) {
  clearDraft(state,ex,week);
  // A variation chosen in an earlier week must never hide an existing log.
  if (ex.choices?.length > 1 && state.swaps?.[ex.slot+'@'+week]==null) state.choices[ex.slot+'@'+week] = ex.choices.indexOf(ex.name);
  const entry = {id: ex.id, name: ex.name, muscle: ex.muscle, day, week, split: state.split, weights, reps, hold, time: Date.now()};
  const pos = state.history.findIndex(r => r.id === ex.id && r.week === week);
  if(typeof stampResult==='function')stampResult(entry,pos<0?null:state.history[pos]);
  if(pos<0&&typeof loadRule==='function' && loadRule(ex,week).mode==='assisted')entry.loadMode='assisted';
  if(pos>=0&&state.history[pos].loadMode)entry.loadMode=state.history[pos].loadMode;
  if(pos>=0&&state.history[pos].restBefore)entry.restBefore=state.history[pos].restBefore.slice(0,reps.length);
  if (pos < 0) state.history.push(entry);
  else state.history[pos] = entry;
}
// Only finished lifts inform future targets. In-progress sets survive app restarts.
function draftSets(state,ex,week) {
  return state.drafts?.[ex.id+'@'+week] || [];
}
function clearDraft(state,ex,week) {
  if(state.draftRest)delete state.draftRest[ex.id+'@'+week];
  if(state.pendingMethods)delete state.pendingMethods[ex.id+'@'+week];
  if (!state.drafts) return;
  delete state.drafts[ex.id+'@'+week];
  if (!Object.keys(state.drafts).length) delete state.drafts;
}
function trackSet(state,ex,day,week,kg,reps,hold=false) {
  if (records(state,ex.id,week).current || !Number.isFinite(kg) || kg<0 || kg>2000 ||
      !Number.isInteger(reps) || reps<0 || reps>999) throw Error('Invalid working set');
  const sets=[...draftSets(state,ex,week),[kg,reps]];
  if(sets.length===ex.sets) {
    logResult(state,ex,day,week,sets.map(s=>s[0]),sets.map(s=>s[1]),hold);
    return true;
  }
  if (ex.choices?.length>1 && state.swaps?.[ex.slot+'@'+week]==null) state.choices[ex.slot+'@'+week]=ex.choices.indexOf(ex.name);
  state.drafts ??= {};
  state.drafts[ex.id+'@'+week]=sets;
  return false;
}
function trainingStats(rows) {
  const weeks=new Map();
  let best=null,sets=0,reps=0;
  for (const row of rows) {
    const point=weeks.get(row.week) || {week:row.week,sets:0,kg:0,reps:0};
    row.reps.forEach((count,i)=>{
      if (!count) return;
      const kg=row.loadMode==='assisted'?0:row.weights[i];
      sets++; reps+=count;
      point.sets++;
      point.kg=Math.max(point.kg,kg);
      point.reps=Math.max(point.reps,count);
      if(!best || kg>best.kg || (kg===best.kg && count>best.reps)) best={kg,reps:count,week:row.week};
    });
    weeks.set(row.week,point);
  }
  return {sets,reps,best,points:[...weeks.values()].sort((a,b)=>a.week-b.week)};
}
// Compute the fewest plates on ONE side. Integer hundredths keep fractional plates exact.
// Keep the entire calculation in the plate's native unit. The legacy
// result key "kg" is the numeric total in that unit.
function plateLoad(total,bar,available,u='kg') {
  const max=u==='lb'?4409.25:2000;
  if (![total,bar].every(x=>Number.isFinite(x)&&x>=0&&x<=max)||total<bar) return null;
  const sizes=[...new Set(available.map(n=>Math.round(n*100)))].filter(n=>n>=25&&n<=(u==='lb'?5500:5000)).sort((a,b)=>b-a);
  if(!sizes.length) return null;
  const goal=Math.round((total-bar)*100)/2;
  const step=sizes.reduce((a,b)=>{while(b) [a,b]=[b,a%b];return a;});
  const end=Math.ceil((goal+sizes.at(-1))/step);
  const count=Array(end+1).fill(Infinity),last=[];
  count[0]=0;
  for(let i=1;i<=end;i++) for(const plate of sizes) {
    const prev=i-plate/step;
    if(prev>=0 && count[prev]+1<count[i]) {
      count[i]=count[prev]+1;last[i]=plate;
    }
  }
  let low=Math.floor(goal/step),high=Math.ceil(goal/step);
  while(!Number.isFinite(count[low]))low--;
  while(!Number.isFinite(count[high]))high++;
  function load(i) {
    const kg=round(bar+2*i*step/100),plates=[];
    while(i>0){plates.push(last[i]/100);i-=last[i]/step;}
    return {kg,plates};
  }
  return low===high?[load(low)]:[load(low),load(high)];
}
function liftMilestones(history,id,week) {
  const logs=history.filter(r=>r.id===id&&r.week<=week).sort((a,b)=>a.week-b.week);
  const current=logs.at(-1);
  const best=trainingStats(current?[current]:[]).best;
  const prior=trainingStats(logs.slice(0,-1)).best;
  const record=!!(!current?.loadMode&&current?.week===week && best && prior &&
    (best.kg>prior.kg || (best.kg===prior.kg&&best.reps>prior.reps)));
  const recent=logs.slice(-3);
  const flat=recent.length===3 && recent.every((r,i)=>
    !r.hold && r.week===current.week-2+i && r.reps.length===current.reps.length &&
    r.weights.every(kg=>kg===current.weights[0]) && r.reps.every(n=>n>0) &&
    r.reps.reduce((a,b)=>a+b,0)===current.reps.reduce((a,b)=>a+b,0) &&
    Math.max(...r.reps)===Math.max(...current.reps) && Math.min(...r.reps)===Math.min(...current.reps));
  return {record,best,prior,plateau:flat && current.week>=week-1};
}
if (typeof module !== 'undefined') module.exports = {plans, fresh, workout, logResult, recommendation, workingResult, records, calendar, trackSet, draftSets, trainingStats,plateLoad,liftMilestones};

