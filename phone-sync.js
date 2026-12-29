'use strict';
// Device pairing is deliberately outside all exportable Repflow records.
const phoneSync=(()=>{
  let running=false,notice='',pairing=false;
  const names=['steps','sleep','resting','pulse','workBpm','kg','active','km'];
  function keyStore(mode,value){
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('repflow-samsung-local',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('links');
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('links',mode==='read'?'readonly':'readwrite');
        const store=tx.objectStore('links');
        const req=mode==='read'?store.get('phone'):mode==='clear'?store.clear():store.put(value,'phone');
        tx.oncomplete=()=>{db.close();resolve(req.result);};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
  }
  const snapshot=()=>prefs.phoneHealth;
  const live=()=>!$('#privacy-screen')&&!$('#rf-conflict')&&!document.hidden&&!document.body.inert;
  function last(){
    const s=snapshot();
    return s?.last?'Last sync · '+new Date(s.last).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Waiting for Samsung readings';
  }
  function advice(){
    const s=snapshot(),today=dateKey();
    if(!s?.tips||!s.link||!(s.last>Date.now()-36*3600000))return '';
    const baseline=(fn,start)=>{
      const samples=Array.from({length:7},(_,i)=>fn(shiftDate(today,-start-i))).filter(Number.isFinite);
      return samples.length>=3?samples.reduce((a,b)=>a+b,0)/samples.length:null;
    };
    const sleep=d=>food.days[d]?.sleep,steps=d=>prefs.walkSteps?.[d];
    const rest=baseline(sleep,1),activity=baseline(steps,2),yesterday=shiftDate(today,-1);
    const short=rest&&sleep(today)>0&&sleep(today)<=rest-1;
    const busy=activity>0&&steps(yesterday)>activity*1.3;
    if(!short&&!busy)return '';
    const reason=[short?'Sleep was at least an hour below your recent average':'',busy?'Yesterday’s steps were over 30% above your recent average':''].filter(Boolean);
    return reason.join('. ')+'. Review lighter options in Today’s plan if needed.';
  }
  function banner(){
    if(!snapshot()?.link&&!notice)return '';
    const tip=advice();
    return `<section id="phone-status" class="line"><div><b>Samsung Health</b><small>${esc(snapshot()?.link?last():'')}</small>${notice?'<small role="status">'+esc(notice)+'</small>':''}${tip?'<p>'+esc(tip)+'</p>':''}</div>${btn('health-import','Manage','textbutton')}</section>`;
  }
  function paint(){
    if(!dialog.open&&!$('#privacy-screen')&&page==='workout'){
      const prior=$('#phone-status');
      if(prior)prior.outerHTML=banner();else main.insertAdjacentHTML('afterbegin',banner());
    }
  }
  function controls(){
    const s=snapshot();
    return s?.link?`<div class="plan-item" id="sync-tools"><b>${esc(last())}</b>
      <p>${esc(notice||'Use the Repflow Sync shortcut to refresh.')} ${s.kept?Number(s.kept)+' differing manual values protected.':''}</p>
      <label class="checkbox"><input type="checkbox" id="sync-tips" ${s.tips?'checked':''}> Recovery suggestions from sleep and steps</label>
      <p class="hint">Compares today’s sleep and yesterday’s activity with at least three earlier days. Never changes your program.</p>
      ${btn('unlink-phone','Disconnect this browser','secondary wide')}</div>`:'';
  }
  async function disconnect(){
    await keyStore('clear');
    if(prefs.phoneHealth){delete prefs.phoneHealth.link;delete prefs.phoneHealth.tips;storePrefs();}
    notice='';paint();
  }
  function bind(){
    const box=$('#sync-tips');
    if(!box)return;
    box.onchange=()=>{
      const s=snapshot(),old=s.tips;s.tips=box.checked;
      if(!storePrefs()){s.tips=old;box.checked=!!old;$('#error').textContent='Could not save this preference.';}
      else render();
    };
    $('#dialog [data-action=unlink-phone]').onclick=async()=>{
      if(!confirm('Remove this browser’s decryption key? Existing readings stay. Also tap Stop automatic sync in Repflow Health to end Android reads.'))return;
      try{await disconnect();render();samsungPanel();toast('Browser disconnected. Stop sync in the helper too.');}
      catch{$('#error').textContent='Could not remove the key. Stop sync in Repflow Health.';}
    };
  }
  function field(p,d,date,k){
    return k==='sleep'?d.days[date]?.sleep:k==='steps'?p.walkSteps?.[date]:p.healthDays?.[date]?.[k];
  }
  // Automatically synced values stay out of personal cloud snapshots, even
  // after disconnect. A subsequent manual correction belongs to the user.
  function localOnly(pack){
    const settings=structuredClone(pack.settings),nutrition=structuredClone(pack.nutrition);
    // Sleep provenance travels with the diary even on nutrition-only restores.
    for(const day of Object.values(nutrition.days)){
      if(day.phoneSleep!=null&&day.sleep===day.phoneSleep)delete day.sleep;
      delete day.phoneSleep;
    }
    for(const [date,values] of Object.entries(settings.phoneHealth?.owned||{})){
      if(!/^\d{4}-\d\d-\d\d$/.test(date))continue;
      for(const k of Object.keys(values)){
        if(field(settings,nutrition,date,k)!==values[k])continue;
        if(k==='steps')delete settings.walkSteps[date];
        else if(Object.hasOwn(healthMetrics,k))delete settings.healthDays[date][k];
      }
      if(settings.healthDays?.[date]&&!Object.keys(settings.healthDays[date]).length)delete settings.healthDays[date];
    }
    delete settings.phoneHealth;
    return {...pack,settings,nutrition};
  }
  async function unpack(packet,key){
    if(!/^[a-f0-9-]{36}$/.test(packet.id)||packet.rfAuto!==1||packet.iv?.length!==16||typeof packet.payload!=='string'||packet.payload.length>24000)throw Error();
    const iv=decodeBytes(packet.iv);
    if(iv.length!==12)throw Error();
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:utf8.encode('repflow-sync-v1/'+packet.id)},key,decodeBytes(packet.payload));
    const data=JSON.parse(new TextDecoder().decode(plain)),age=Date.now()-data.time;
    if(!Number.isSafeInteger(data.time)||age< -60000||age>172800000||!Number.isInteger(data.mask)||data.mask<1||data.mask>255||
      (data.mask&16)&&!(data.mask&8)||data.rows?.length>14)throw Error();
    const rows=healthRows(data),first=shiftDate(dateKey(),-16);
    for(const x of rows){
      if(x.date<first)throw Error();
      for(const [k,v] of Object.entries(x))if(k!=='date'&&v!=null){
        const bit=k==='minutes'||['light','deep','rem'].includes(k)?1:names.indexOf(k);
        if(bit<0||!(data.mask&(1<<bit)))throw Error();
      }
    }
    return {rows,time:data.time,mask:data.mask};
  }
  function merge(next,diary,data,id,tips){
    const s=next.phoneHealth??={owned:{}};
    s.owned??={};s.link=id;s.tips=tips;s.stamp=data.time;s.kept=0;
    let count=0;
    for(const row of data.rows){
      const date=row.date,prior=s.owned[date]??={};
      for(const [name,n] of Object.entries(row)){
        if(name==='date'||n==null)continue;
        const k=name==='minutes'?'sleep':name,v=k==='sleep'?round(n/60):n;
        const old=field(next,diary,date,k);
        if(old===v)continue;
        const previous=k==='sleep'?diary.days[date]?.phoneSleep:prior[k];
        if(previous!=null?old!==previous:old!=null){s.kept++;continue;}
        if(k==='sleep'){
          const day=diary.days[date]??={items:[],water:0};
          day.sleep=day.phoneSleep=v;
        }
        else if(k==='steps')(next.walkSteps??={})[date]=v;
        else ((next.healthDays??={})[date]??={})[k]=v;
        if(k!=='sleep')prior[k]=v;
        count++;
      }
    }
    if(data.rows.length)s.last=data.time;
    next.healthRevision=diary.healthRevision=Math.max(Date.now(),(next.healthRevision||0)+1,(diary.healthRevision||0)+1);
    return count;
  }
  async function apply(packet,pairKey,tips,panel){
    if(running||!live())throw Error();
    running=true;let linked=false;
    try{
      const prev=await keyStore('read');
      if(!pairKey&&(!prev||prev.id!==packet.id||snapshot()?.link!==packet.id))throw Error();
      const key=pairKey||prev.key,data=await unpack(packet,key);
      if(!pairKey&&data.mask!==prev.mask)throw Error();
      if(snapshot()?.link===packet.id&&data.time<=snapshot().stamp){
        notice='Already up to date.';return;
      }
      if(!live()||!currentStorage([coachKey,foodKey])||localError)throw Error();
      await deviceQueue;
      const start=JSON.stringify([prefs,food]),p=structuredClone(prefs),d=structuredClone(food);
      const count=merge(p,d,data,packet.id,pairKey?tips:!!snapshot().tips);
      const entries=await encodeEntries([[coachKey,JSON.stringify(p)],[foodKey,JSON.stringify(d)]]);
      if(pairKey){await keyStore('write',{key,id:packet.id,mask:data.mask});linked=true;}
      try{
        if(!live()||devicePending||JSON.stringify([prefs,food])!==start||
          (pairKey?(!panel.isConnected||!dialog.open):snapshot()?.link!==packet.id))throw Error();
        transactionalWrite(entries);
      }catch(err){
        if(linked)await keyStore(prev?'write':'clear',prev);
        throw err;
      }
      Object.assign(prefs,p);Object.assign(food,d);
      notice=data.rows.length?(count?count+' readings updated.':'No changed readings.'):'Paired. No readings yet.';
      if(p.phoneHealth.kept)notice+=' Manual values kept.';
      if(Date.now()-data.time>3600000)notice+=' Using an earlier snapshot.';
      if(!dialog.open&&!$('#privacy-screen'))render();
      refreshMass();
    }finally{running=false;paint();}
  }
  function receive(packet,pair){
    if(!pair){
      apply(packet).catch(()=>{notice='Sync unavailable. Check pairing, the phone clock or other open windows.';paint();});
      return;
    }
    const expires=Date.now()+300000;
    modal('Pair Repflow Sync',`<p>Only continue if you just started pairing in Repflow Health. Use your usual Chrome profile. This replaces any previous phone key.</p>
      <p>Automatically import your selected Samsung categories on shortcut launch. New readings and corrections to synced entries are saved here. Manual entries are protected. Personal cloud backups exclude automatic readings.</p>
      <label>One-time key from Repflow Health<input name="pairKey" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" required maxlength="48" placeholder="Paste or type your 32-character key"></label>
      <p class="hint">If you tapped Copy pairing key, press and hold the field above and choose Paste.</p>
      <label class="checkbox"><input name="tips" type="checkbox"> Show optional recovery suggestions</label>
      <p class="hint">The key stays in this browser. After pairing, return to Repflow Health to add the shortcut and optionally enable daily refresh.</p>${submit('Pair and import')}`,async form=>{
      if(pairing||!live())return;
      const input=$('#dialog [name=pairKey]'),value=form.get('pairKey').replace(/[\s-]/g,'');
      if(!/^[a-f0-9]{32}$/i.test(value))return $('#error').textContent='Use the 32 hexadecimal characters shown by the helper.';
      input.value='';pairing=true;
      const panel=input.form;
      try{
        const bytes=Uint8Array.from(value.match(/../g),x=>parseInt(x,16));
        const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);bytes.fill(0);
        if(Date.now()>expires||!panel.isConnected||!dialog.open)throw Error();
        await apply(packet,key,form.has('tips'),panel);
        if(panel.isConnected&&dialog.open){dialog.close();render();toast('Paired. Add the Repflow Sync shortcut in the helper.');}
      }catch{if(panel.isConnected)$('#error').textContent='Unable to pair. Check the key, connection to this browser profile and available storage. Start pairing again if expired.';}
      finally{pairing=false;}
    });
  }
  return {receive,banner,controls,bind,disconnect,localOnly};
})();
