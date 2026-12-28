'use strict';

// Extra set information is keyed by the same lift and program week as drafts.
const detailId=(e,w=week())=>e.id+'@'+w;
function methodLabel(m) {
  if(!m)return '';
  return m.kind==='sides'?'L '+displayLoad(m.left)+' '+unit()+' × '+m.lr+' · R '+displayLoad(m.right)+' '+unit()+' × '+m.rr:
    ({extra:'Extra',amrap:'AMRAP',skip:'Skipped',drop:'Drop set',fail:'Failed'})[m.kind]||'';
}
function extendedSummary(r) {
  return r.weights.map((kg,i)=>{
    const m=r.methods[i],label=methodLabel(m);
    return m?.kind==='skip'||m?.kind==='sides'?label:(label?label+' ':'')+displayLoad(kg)+' × '+r.reps[i];
  }).join(' · ');
}
function validMethods(value,count) {
  if(!Array.isArray(value)||value.length>count)throw Error('Invalid method count');
  return value.map(m=>{
    if(m==null)return null;
    if(!['skip','drop','amrap','sides','fail','extra'].includes(m.kind))throw Error('Invalid method');
    const clean={kind:m.kind};
    if(m.kind==='sides')for(const field of ['left','right','lr','rr']){
      const v=m[field],kg=field.length>2;
      if(!Number.isFinite(v)||v<0||v>(kg?2000:999)||!kg&&!Number.isInteger(v))throw Error('Invalid side');
      clean[field]=v;
    }
    return clean;
  });
}
function setControls(e,i) {
  return `<div class="kg-keys">${(prefs.pounds?[2.5,5,10]:[1.25,2.5,5]).map(k=>btn('add-load:'+k,'+'+k+' '+unit(),'toolbtn')).join('')}</div>
    <details class="set-extra"><summary>Set type · Standard</summary>
    <label>Record as<select name="method"><option value="">Standard</option><option value="skip">Skipped · equipment or time</option>
    <option value="fail">Failed · 0 reps</option><option value="amrap">AMRAP · log actual reps</option><option value="drop">Drop set · reduced load</option><option value="sides">Left and right</option></select></label>
    <label id="skip-entry" hidden>Reason<select name="skipWhy"><option>Equipment busy</option><option>Short on time</option><option>Fatigue</option><option>Discomfort</option><option>Other</option></select></label>
    <div id="side-entry" hidden>${['Left','Right'].map((side,j)=>`<div class="fields"><label>${side} ${unit()}${number(side.toLowerCase(),'',0,displayLoad(2000),.01,'disabled')}</label><label>Reps${number(j?'rr':'lr',e.low,0,999,1,'disabled')}</label></div>`).join('')}</div>
    <p class="hint">Skipped sets and drop sets do not set progression targets. Failed sets count as misses. For separate sides, enable independent progression under Load options or use the lower load and reps. Volume counts both sides.</p></details>`;
}
function bindMethods(e) {
  const field=$('[name="method"]');field.dataset.factor=e?pairFactor(e):1;
  field.onchange=()=>{
    const kind=field.value,side=kind==='sides';
    $('.set-extra summary').textContent='Set type · '+field.selectedOptions[0].textContent.split(' · ')[0];
    $('#skip-entry').hidden=kind!=='skip';$('#side-entry').hidden=!side;
    $('#side-entry').querySelectorAll('input').forEach(el=>{el.disabled=!side;if(side&&!el.value)el.value=$('#live-kg').value?round(+$('#live-kg').value/(+field.dataset.factor||1)):'';});
    $('#live-kg').disabled=side||kind==='skip';
    $('#live-reps').disabled=side||kind==='skip'||kind==='fail';
    $('.kg-keys').hidden=$('#live-kg').disabled;
    $('.quick-reps').hidden=$('#live-reps').disabled;
    $('.live-inputs').hidden=side||kind==='skip';
  };
}
function storeLiveSet(e,data) {
  const kind=data.get('method'),k=detailId(e),n=draftSets(state,e,week()).length;
  let kg=readLoad(e,+data.get('kg')),reps=+data.get('reps'),method=kind?{kind}:null;
  if(kind==='sides'){
    for(const key of ['left','right','lr','rr'])method[key]=key.length>2?inputLoad(+data.get(key)):+data.get(key);
    kg=Math.min(method.left,method.right);reps=Math.min(method.lr,method.rr);
  }
  if(!checkLoad(e,kind==='sides'?[method.left,method.right]:[kg]))return null;
  const methods=state.pendingMethods?.[k]||[];
  if(kind==='skip'){(prefs.skipWhy??={})[k+'-'+n]=data.get('skipWhy');storePrefs();}
  methods[n]=method;
  const finished=trackSet(state,e,day(),week(),kg,reps,data.has('hold'));
  if(finished){
    if(methods.some(Boolean))records(state,e.id,week()).current.methods=methods;
    if(state.pendingMethods)delete state.pendingMethods[k];
  } else if(methods.some(Boolean)) (state.pendingMethods??={})[k]=methods;
  pulse();
  return finished;
}
function checkLoad(e,weights) {
  const ref=trainingStats(state.history.filter(x=>x.id===e.id&&x.week<=week())).best?.kg||draftSets(state,e,week())[0]?.[0];
  const max=Math.max(...weights);
  return !(max>=500||ref&&max>Math.max(ref*1.75,ref+15))||confirm('Check '+max+' kg for '+e.name+(ref?' (previous '+ref+' kg)':'')+'. Save this weight?');
}
function editSpecial(r) {
  if(!r?.methods)return '';
  return `<details class="set-extra"><summary>Special set details</summary>${r.methods.map((m,i)=>m?`<label>Set ${i+1}<select name="method${i}">${['standard','skip','fail','amrap','drop','sides','extra'].map(t=>'<option '+(t===m.kind?'selected':'')+'>'+t+'</option>').join('')}</select></label>
    <div class="fields">${['left','lr','right','rr'].map((f,j)=>`<label>${['Left '+unit(),'L reps','Right '+unit(),'R reps'][j]}${number(f+i,j%2?m[f]??r.reps[i]:displayLoad(m[f]??r.weights[i]),0,j%2?999:displayLoad(2000),j%2?1:.01)}</label>`).join('')}</div>`:'').join('')}<p class="hint">Side fields apply only to left/right sets and override the single weight and reps values. Choose standard to use the regular values.</p></details>`;
}
function updateMethods(r,data) {
  if(!r.methods)return;
  r.methods=r.methods.map((m,i)=>{
    if(!m)return null;
    const kind=data.get('method'+i)||m.kind;
    if(kind==='standard')return null;
    if(kind==='sides'){
      const x={kind};for(const f of ['left','lr','right','rr']) x[f]=f.length>2?inputLoad(+data.get(f+i)):+data.get(f+i);
      r.weights[i]=Math.min(x.left,x.right);r.reps[i]=Math.min(x.lr,x.rr);return x;
    }
    if(kind==='skip')r.weights[i]=0;
    if(['skip','fail'].includes(kind))r.reps[i]=0;
    return {kind};
  });
  if(!r.methods.some(Boolean))delete r.methods;
}
function plateChange(from,bar,sizes,to) {
  if(from===''||!Number.isFinite(+from)||+from>2000)return '';
  const prev=boundedPlates(+from,bar,sizes,prefs.plateCounts);
  if(prev?.length!==1||prev[0].kg!==+from)return '<p>Check the starting load against your bar and plates.</p>';
  const a=prev[0].plates;let i=0;
  while(i<a.length&&a[i]===to[i])i++;
  function group(values){
    return [...new Set(values)].map(n=>values.filter(v=>v===n).length+' × '+n+' kg').join(', ');
  }
  const steps=[a.length>i?'Remove '+group(a.slice(i).reverse()):'',to.length>i?'Add '+group(to.slice(i)):''].filter(Boolean);
  return '<p class="hint">Per side · '+(steps.join(' then ')||'No change')+'</p>';
}
function equipmentType(name){
  if(/dumbbell|goblet/i.test(name))return 'Dumbbells';
  if(/banded/i.test(name))return 'Bands';
  if(/pull-up|chin-up/i.test(name))return 'Pull-up bar';
  if(/machine|leg curl|leg extension|hack squat|calf raise|leg press/i.test(name))return 'Machines';
  if(/cable|rope|pulldown|pushdown|face pull/i.test(name))return 'Cables';
  if(/barbell|bench press|deadlift|back squat|bent-over|skull crusher|overhead/i.test(name))return 'Barbell';
  return 'Other';
}
const equipment=['Barbell','Dumbbells','Machines','Cables','Bands','Pull-up bar','Other'];
function gymSetup() {
  const g=gymProfile();
  if(!g)return coaching();
  modal('Equipment · '+g.name,'<p>These choices rank the handbook alternatives for the same movement. Adjust the suggested equipment for each lift as needed.</p>'+
    equipment.map(t=>`<label class="checkbox"><input type="checkbox" name="kit" value="${t}" ${(!g.kit||g.kit.includes(t))?'checked':''}>${t}</label>`).join('')+submit('Save equipment'),data=>{
      g.kit=data.getAll('kit');storePrefs();dialog.close();render();
    });
}
function swapOptions(e) {
  const g=gymProfile(),kit=g?.kit||equipment;
  const choices=e.choices.map((name,j)=>({name,j,type:g?.types?.[name]||equipmentType(name)})).sort((a,b)=>Number(kit.includes(b.type))-Number(kit.includes(a.type)));
  const preferred=prefs.rememberSwaps&&prefs.swapMemory?.[(prefs.gym||'default')+'-'+e.slot];
  if(Number.isInteger(preferred))choices.sort((a,b)=>Number(b.j===preferred&&kit.includes(b.type))-Number(a.j===preferred&&kit.includes(a.type)));
  const match=choices.find(x=>kit.includes(x.type)&&x.name!==e.name);
  return `<p class="hint">${muscles[e.muscle]} · ${esc(g?.name||'All equipment')} · ${match?'Suggested alternative · '+esc(match.name):'No listed alternative matches this equipment. Try your exercise library.'}</p>`+
    choices.map(({name,j,type})=>btn('pick-swap:'+j,(preferred===j?'★ ':'')+esc(name)+(name===e.name?icon('check'):'')+' · '+esc(type)+(kit.includes(type)?'':' (unavailable)'),'secondary wide',name,name===e.name)).join('');
}
function warmCheck(e,kg,index) {
  const k=detailId(e)+'-'+kg+'-'+index;
  return `<label class="checkbox"><input type="checkbox" data-warm="${k}" ${prefs.warm?.[k]?'checked':''}>Warm-up ${index}</label>`;
}
document.addEventListener('change',ev=>{
  const k=ev.target.dataset.warm;
  if(k){(prefs.warm??={})[k]=ev.target.checked;storePrefs();pulse();}
});
function liftLibrary() {
  const list=prefs.library||[];
  modal('Exercise library',`<p>Reuse a movement as an accessory. Instructions and images stay on this device.</p>${btn('new-move','Create exercise','primary wide')}
  ${list.map((x,i)=>`<div class="plan-item"><h3>${esc(x.name)}</h3><p>${muscles[x.muscle]} · ${x.sets} × ${x.low}–${x.high}</p><p>${esc(x.note)}</p><div class="line">${btn('attach-move:'+i,'Add to workout','toolbtn')}${btn('new-move:'+i,'Edit','toolbtn')}${x.image?btn('move-image:'+x.key,'Image','toolbtn'):''}</div></div>`).join('')}`);
}
function editMove(i) {
  const x=prefs.library?.[i]||{};
  modal('Custom exercise',`<label>Name<input maxlength="60" required name="name" value="${esc(x.name||'')}"></label>
    <label>Muscle<select name="muscle">${muscles.map((m,j)=>`<option value="${j}" ${j===x.muscle?'selected':''}>${m}</option>`).join('')}</select></label>
    <div class="fields"><label>Sets${number('sets',x.sets||3,1,10)}</label><label>Min${number('low',x.low||8,1,999)}</label><label>Max${number('high',x.high||10,1,999)}</label></div>
    <label>Instructions<textarea maxlength="600" name="note">${esc(x.note||'')}</textarea></label>
    <label>Optional image<input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label>${submit('Save exercise')}`,async data=>{
      const name=data.get('name').trim(),file=data.get('image'),key=x.key||String(Date.now());
      if(!name||+data.get('low')>+data.get('high'))return $('#error').textContent='Check name and reps.';
      if(file.size){
        if(file.size>10000000||!['image/jpeg','image/webp','image/png'].includes(file.type))return $('#error').textContent='Choose an image under 10 MB.';
        try{await journalStore('illustrations','put',file,key);}catch{return journalError();}
      }
      const move={name,key,note:data.get('note'),muscle:+data.get('muscle'),sets:+data.get('sets'),low:+data.get('low'),high:+data.get('high'),image:!!file.size||!!x.image};
      prefs.library??=[];
      if(x.key)prefs.library[i]=move;else prefs.library.push(move);
      storePrefs();render();liftLibrary();
    });
}
function attachMove(i){
  const x=prefs.library[i];accessory();
  for(const field of ['name','muscle','sets','low','high'])dialog.querySelector('[name='+field+']').value=x[field];
  dialog.querySelector('form').dataset.move=x.key;
}
async function moveImage(k){
  try{
    const file=await journalStore('illustrations','get',k);if(!file)return helper('Image unavailable','<p>This image stays on the original device.</p>');
    const url=URL.createObjectURL(file);
    helper('Exercise image','<img class="move-img" src="'+url+'" alt="Exercise illustration">').addEventListener('close',()=>URL.revokeObjectURL(url));
  } catch {journalError();}
}
function moveInfo(e){
  const item=prefs.library?.find(x=>x.key===prefs.moveKeys?.[e.id]);
  return item?'<p class="hint">'+esc(item.note)+'</p>'+(item.image?btn('move-image:'+item.key,'View illustration','textbutton'):''):'';
}
