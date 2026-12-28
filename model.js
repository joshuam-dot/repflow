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
    const choice = state.choices[slot+'@'+selectedWeek] || 0;
    const main = {...base, name: choices[choice], choices, slot, id: slot + '-' + choice};
    const extras = state.accessories.filter(a => a.slot === slot && a.from <= week && (!a.until || week < a.until));
    return [main, ...extras].map(e => ({...e, step: state.steps[e.id] ?? e.step}));
  });
}
function records(state, id, week) {
  let previous, current;
  for (const entry of state.history) {
    if (entry.id !== id) continue;
    if (entry.week === week) current = entry;
    if (entry.week < week && (!previous || entry.week > previous.week)) previous = entry;
  }
  return {previous, current};
}
function logResult(state, ex, day, week, weights, reps, hold = false) {
  clearDraft(state,ex,week);
  // A variation chosen in an earlier week must never hide an existing log.
  if (ex.choices?.length > 1) state.choices[ex.slot+'@'+week] = ex.choices.indexOf(ex.name);
  const entry = {id: ex.id, name: ex.name, muscle: ex.muscle, day, week, split: state.split, weights, reps, hold, time: Date.now()};
  const pos = state.history.findIndex(r => r.id === ex.id && r.week === week);
  if (pos < 0) state.history.push(entry);
  else state.history[pos] = entry;
}
// Only finished lifts inform future targets. In-progress sets survive app restarts.
function draftSets(state,ex,week) {
  return state.drafts?.[ex.id+'@'+week] || [];
}
function clearDraft(state,ex,week) {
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
  if (ex.choices?.length>1) state.choices[ex.slot+'@'+week]=ex.choices.indexOf(ex.name);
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
      const kg=row.weights[i];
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
if (typeof module !== 'undefined') module.exports = {plans, fresh, workout, logResult, recommendation, records, calendar, trackSet, draftSets, trainingStats};

