'use strict';

function photoReminder(){
  return prefs.photoPrompt&&prefs.photoMonth!==monthKey()&&prefs.photoSnooze!==monthKey()?
    '<div class="line">'+btn('gallery','Monthly progress photo','toolbtn')+btn('skip-photo','Skip month','textbutton')+'</div>':'';
}
function imageGuide(){
  return `<label>View<select name="view"><option>Front</option><option>Side</option><option>Back</option></select></label>
    <label class="checkbox"><input type="checkbox" id="photo-prompt" ${prefs.photoPrompt?'checked':''}> Monthly reminder when Repflow opens</label>
    <div class="guide-box" hidden><img alt="Photo preview"><div></div></div>
    <p class="hint">Use similar lighting and distance. Centre your body on the vertical guide with head and feet near the horizontal marks. Guides stay off the saved image.</p>`;
}
function setupGuide(){
  let url;
  $('#photo-prompt').onchange=ev=>{prefs.photoPrompt=ev.target.checked;storePrefs();render();};
  $('[name=photo]').onchange=ev=>{
    const file=ev.target.files[0];
    if(url)URL.revokeObjectURL(url);
    if(!file||!['image/jpeg','image/webp','image/png'].includes(file.type))return;
    url=URL.createObjectURL(file);photoURLs.push(url);
    $('.guide-box').hidden=false;$('.guide-box img').src=url;
  };
}
async function photoWipe(){
  hidePhotos();
  const keys=await journalStore('photos','getAllKeys'),items=[];
  for(const k of keys){
    const {date,view}=await journalStore('photos','get',k);items.push({date,view:view||'Other',k});
  }
  items.sort((a,b)=>a.date.localeCompare(b.date));
  if(items.length<2)return gallery();
  modal('Before & after',`<div class="wipe"><img alt="After"><img alt="Before"><i></i></div>
    <input type="range" id="divider" aria-label="Before and after divider" min="0" max="100" value="50">
    ${['Before','After'].map((n,j)=>`<label>${n}<select id="wipe-${j}">${items.map((x,i)=>`<option value="${i}" ${i===(j?items.length-1:0)?'selected':''}>${esc(x.date)} · ${esc(x.view)} · ${i+1}</option>`).join('')}</select></label>`).join('')}
    ${btn('gallery','Back to photos','secondary wide')}`);
  dialog.onclose=()=>{hidePhotos();dialog.onclose=null;};
  const box=$('.wipe');
  $('#divider').oninput=ev=>box.style.setProperty('--divider',ev.target.value+'%');
  for(const i of [0,1]){
    const picker=$('#wipe-'+i);
    picker.onchange=async()=>{
      const index=+picker.value;
      const {file}=await journalStore('photos','get',items[index].k);
      if(!picker.isConnected||!dialog.open||+picker.value!==index)return;
      if(photoURLs[i])URL.revokeObjectURL(photoURLs[i]);
      photoURLs[i]=URL.createObjectURL(file);box.children[1-i].src=photoURLs[i];
    };picker.onchange();
  }
}
function smoothed(rows){
  return rows.filter(x=>x.values[0]).map((x,i,list)=>{
    const recent=list.slice(0,i+1).filter(y=>y.date>=shiftDate(x.date,-6));
    return {date:x.date,v:round(recent.reduce((s,y)=>s+y.values[0],0)/recent.length),detail:'7-day average'};
  });
}
function bodyStats(rows){
  const last=i=>rows.filter(r=>r.values[i]).at(-1);
  const result=[];
  for(const [i,j,title] of [[2,1,'Chest / waist'],[3,2,'Arm / chest']]){
    const row=rows.filter(r=>r.values[i]&&r.values[j]).at(-1);
    if(row)result.push(title+' · '+round(row.values[i]/row.values[j])+' · '+row.date);
  }
  const waist=last(1),profile=prefs.body;
  if(profile?.height&&waist){
    const value=(profile.formula==='female'?76:64)-20*profile.height/waist.values[1];
    result.push('Waist / height · '+round(waist.values[1]/profile.height));
    if(profile.formula&&value>0&&value<100)result.push('RFM estimate · '+value.toFixed(1)+'% body fat · '+waist.date);
  }
  return result;
}
function phaseTimeline(){
  const phases=[];
  for(const [d,x] of Object.entries(food.days).sort(([a],[b])=>a.localeCompare(b))){
    if(!x.mode)continue;
    if(phases.at(-1)?.name===x.mode)phases.at(-1).end=d;
    else phases.push({name:x.mode,start:d,end:d});
  }
  return phases;
}
async function transformation(){
  const rows=await journalStore('measurements','getAll'),profile=prefs.body||{},phases=phaseTimeline();
  modal('Transformation',`<h3>Weight · rolling 7 days</h3><div id="smooth-plot"></div>
    ${bodyStats(rows).map(x=>'<p>'+esc(x)+'</p>').join('')||'<p>Log chest and waist together to see ratios.</p>'}
    <h3>Nutrition phases</h3>${phases.slice(-12).reverse().map(x=>`<p>${esc(x.name)} · ${x.start} to ${x.end}</p>`).join('')||'<p>Set your goal in Nutrition to start a timeline.</p>'}
    ${btn('pdf-report',icon('download')+'Download progress PDF','secondary wide')}
    <h3 class="spaced">Optional adult estimate</h3>
    <label>Height (cm)<input type="number" name="height" min="80" max="260" step=".1" value="${profile.height||''}"></label>
    <label>Relative fat mass equation<select name="formula"><option value="">Off</option><option value="male" ${profile.formula==='male'?'selected':''}>Adult male</option><option value="female" ${profile.formula==='female'?'selected':''}>Adult female</option></select></label>
    <p class="hint">The <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6054651/" target="_blank" rel="noreferrer">RFM equation</a> uses waist and height. Individual error can be substantial, especially for unusual body builds. For adults only. This estimate is unsuitable for diagnosis or setting calorie targets.</p>
    ${submit('Update ratios')}`,data=>{
      prefs.body={height:+data.get('height'),formula:data.get('formula')};storePrefs();transformation().catch(journalError);
    });
  plot($('#smooth-plot'),smoothed(rows),'kg');
  $('[data-action="pdf-report"]').onclick=()=>progressPDF(rows,phases);
}
function progressPDF(rows,phases){
  // Plain ASCII PDF with built-in Helvetica. Photos are deliberately excluded.
  const clean=s=>String(s).replaceAll('·','-').replace(/[^a-zA-Z0-9 .,%:/+-]/g,' ');
  const pages=[];
  function start(){
    pages.push('0.08 0.09 0.11 rg 0 742 595 100 re f 1 .42 .2 rg 36 773 5 38 re f 1 1 1 rg BT /F1 22 Tf 55 783 Td (REPFLOW    /    PROGRESS) Tj ET\n');
    line('Generated '+dateKey()+'    /    '+split()+'-day program',711,11);
  }
  function line(s,y,size=11){
    pages[pages.length-1]+='0.1 0.12 0.15 rg BT /F1 '+size+' Tf 38 '+y+' Td ('+clean(s)+') Tj ET\n';
  }
  start();let y=670;
  function write(s,title=false){if(y<55){start();y=670;}line(s,y,title?16:11);y-=title?32:21;}
  const stats=activityStats();
  write('Training summary',true);
  write(stats.sessions.length+' completed sessions   /   '+stats.prs.length+' records   /   '+fmtKg(stats.rows.reduce((n,r)=>n+tonnage(r),0)));
  for(const s of bodyStats(rows))write(s);
  if(prefs.body?.formula)write('RFM is a rough adult estimate with individual error. Not a diagnostic measure.');
  write('Recorded nutrition phases',true);
  for(const p of phases)write(p.start+'   -   '+p.end+'      '+p.name);
  write('Body journal',true);write('Date     /     Weight kg     /     Waist cm     /     Chest cm     /     Arm cm     /     7-day kg');
  const averages=new Map(smoothed(rows).map(x=>[x.date,x.v]));
  for(const row of rows)write([row.date,...row.values.map(v=>v??'-'),averages.get(row.date)||'-'].join('      /      '));
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+pages.map((_,i)=>(4+2*i)+' 0 R').join(' ')+'] /Count '+pages.length+' >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  pages.forEach((p,i)=>{
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>','<< /Length '+p.length+' >>\nstream\n'+p+'endstream');
  });
  let out='%PDF-1.4\n',xref='0000000000 65535 f \n';
  objects.forEach((obj,i)=>{xref+=String(out.length).padStart(10,'0')+' 00000 n \n';out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
  out+='xref\n0 '+(objects.length+1)+'\n'+xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF\n';
  downloadBlob(new Blob([out],{type:'application/pdf'}),'repflow-progress-'+dateKey()+'.pdf');
}
