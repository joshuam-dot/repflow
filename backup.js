'use strict';
// Backups run only after the owner connects this device. No credentials in app exports.
(() => {
  const api = 'https://api.github.com/repos/joshuam-dot/repflow-backups';
  const file = '/contents/workouts.json';
  // GitHub defaults to the signed-in account. A forced owner can block the form entirely.
  const setup = 'https://github.com/settings/personal-access-tokens/new?name=Repflow+phone&expires_in=365&contents=write';
  const encoder = new TextEncoder(), decoder = new TextDecoder();
  let db, link, timer, busy=false, problem='', conflict=false, retry=5000, queued=false, checkRemote=false;
  const date = time => new Date(time).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const failure = message => Object.assign(new Error(message),{public:true});
  const message = err => err.public ? err.message : 'Unable to connect. Check your connection and try again.';
  const digest = async text => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text)))));
  // Switching days alone should not write another commit.
  const fingerprint = data => digest(JSON.stringify({...data,positions:null,split:null}));
  const toBase64 = text => {
    const bytes=encoder.encode(text);
    let raw='';
    for(let i=0;i<bytes.length;i+=8192) raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(raw);
  };
  async function storage(mode,value) {
    if(!db) db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('repflow-private-backup',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('credentials');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('credentials',mode==='read'?'readonly':'readwrite');
      const s=tx.objectStore('credentials');
      const req=mode==='read'?s.get('link'):mode==='remove'?s.delete('link'):s.put(value,'link');
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function protect(token) {
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(token));
    return {key,iv,data,session:crypto.randomUUID()};
  }
  async function reveal(record) {
    return decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv},record.key,record.data));
  }
  async function request(token, path='', body, raw=false) {
    const response=await fetch(api+path,{
      method:body?'PUT':'GET',cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',
        ...(body?{'Content-Type':'application/json'}:{})},
      signal:AbortSignal.timeout(25000),body:body?JSON.stringify(body):undefined
    });
    if(response.status===404 && path===file && !body) return null;
    if(response.status===409 || response.status===422) throw failure('The cloud copy changed. Review it before continuing.');
    if(response.status===404) throw failure('No access to repflow-backups. In Chrome, sign in as joshuam-dot and select only repflow-backups when creating the token.');
    if(response.status===401) throw failure('GitHub rejected the token. Reconnect with a new token from joshuam-dot.');
    if(response.status===403) throw failure('GitHub denied access. Check that repflow-backups has Contents permission set to Read and write.');
    if(!response.ok) throw Error('Network');
    return response.json();
  }
  async function verify(token) {
    const repo=await request(token);
    if(repo.private!==true || repo.full_name!=='joshuam-dot/repflow-backups' || repo.archived || repo.fork)
      throw failure('Backup stopped. A private Repflow backup repository is required.');
  }
  function status() {
    if(problem) return problem;
    if(!link) return 'Off · Saved on this device';
    if(busy) return 'Backing up…';
    if(queued) return navigator.onLine?'Changes queued':'Offline · Changes queued';
    return link.time?'Last backup · '+date(link.time):link.sha?'Cloud copy verified':'Connected · Waiting for first backup';
  }
  function health() {
    if(!link?.time)return status();
    if(problem||busy||queued)return status()+' · Last success '+date(link.time);
    return 'Last success · '+date(link.time)+(Date.now()-link.time>7*86400000?' · over a week ago':'');
  }
  function paint() {
    document.querySelectorAll('[data-health]').forEach(el=>{el.textContent=health();});
    document.querySelectorAll('[data-cloud-status]').forEach(el=>{el.textContent=status();});
    const button=document.getElementById('cloud-state');
    if(button) {
      button.hidden=!link && !problem;
      button.textContent=problem?'Backup needs attention':busy?'Backing up…':queued?'Backup queued':'Backed up';
      button.classList.toggle('attention',!!problem);
    }
  }
  function changed(delay=1400) {
    clearTimeout(timer);
    if(!link || conflict) return;
    if(!storageOK) {problem='Local storage unavailable. Export your log now.';paint();return;}
    queued=true;
    paint();
    if(navigator.onLine) timer=setTimeout(upload,delay);
  }
  async function upload(){
    if(busy || !link || conflict || !storageOK) return;
    const active=link;
    busy=true; problem=''; paint();
    let retryLater=false;
    try {
      const snapshot=localStorage.getItem(key);
      if(!snapshot) throw failure('No saved workouts on this device. Use Restore to recover your backup.');
      const clean=validate(JSON.parse(snapshot));
      const hash=await fingerprint(clean);
      const saved=await storage('read');
      if(!saved || saved.session!==active.session) {
        link=saved; queued=false;
        if(saved) throw failure('Connection changed. Reopen Repflow before uploading.');
        return;
      }
      if(active.hash!==hash || checkRemote) {
        const token=await reveal(active);
        await verify(token);
        if(active!==link) return;
        if(active.hash===hash) {
          const current=await request(token,file);
          if(current?.sha!==active.sha) throw failure('The cloud copy changed. Review it before continuing.');
        } else {
          const result=await request(token,file,{message:'Save Repflow workouts',content:toBase64(JSON.stringify(clean)),...(active.sha?{sha:active.sha}:{})});
          if(!result?.content?.sha) throw Error('No confirmation');
          if(active!==link || (await storage('read'))?.session!==active.session) return;
          const updated={...active,hash,sha:result.content.sha,time:Date.now()};
          await storage('write',updated);
          link=updated;
        }
        checkRemote=false;
      }
      retry=5000;
      queued=localStorage.getItem(key)!==snapshot;
    } catch(err) {
      problem=message(err);
      conflict=!!err.public;
      retryLater=!conflict;
    } finally {
      busy=false; paint();
      if(retryLater) { changed(retry); retry=Math.min(retry*2,300000); }
      else if(queued && !conflict) changed();
    }
  }
  function panel() {
    return `<h3 class="spaced">Cloud backup</h3>
      <p data-cloud-status aria-live="polite">${status()}</p>
      ${btn('cloud',link?'Manage cloud backup':'Set up cloud backup','secondary wide')}`;
  }
  function manage() {
    if(!link) return connect();
    modal('Cloud backup',`<p data-cloud-status aria-live="polite">${status()}</p>
      <p>Changes are saved automatically to your private GitHub repository. Open Repflow online after an offline session to finish uploading.</p>
      ${btn('cloud-save','Back up now','primary wide')}
      ${btn('cloud-review','Review cloud copy','secondary wide')}
      ${btn('cloud-history','Earlier backups','secondary wide')}
      ${btn('cloud-connect','Reconnect GitHub','secondary wide')}
      ${btn('cloud-disconnect','Disconnect this device','danger wide')}`);
  }
  function connect() {
    modal('Set up cloud backup',`
      <p>Sign in to GitHub in Chrome as <strong>joshuam-dot</strong>. Your private backup includes both plans, lifts, ratings, goals, supersets and accessories. Photos, nutrition, check-ins, measurements and exercise notes stay on your device.</p>
      <a class="token-link" href="https://github.com/joshuam-dot/repflow-backups" target="_blank" rel="noopener noreferrer">Check access to repflow-backups</a>
      <p class="hint">If you see 404, check your GitHub account in Chrome. Switch to joshuam-dot before continuing.</p>
      <ol class="cloud-steps">
        <li>Tap <strong>Create GitHub token</strong>. Check that <strong>Resource owner</strong> is <strong>joshuam-dot</strong>.</li>
        <li>Choose <strong>Only select repositories</strong> and select only <strong>repflow-backups</strong>.</li>
        <li>Allow <strong>Contents · Read and write</strong> and required metadata only. Generate the token and paste it here. Never send it in chat.</li>
      </ol>
      <a class="token-link" href="${setup}" target="_blank" rel="noopener noreferrer">Create GitHub token</a>
      <label>Fine-grained token<input id="cloud-token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="github_pat_…"></label>
      <p class="hint">Stored on this device for automatic uploads. Renew when it expires. You can disconnect in Settings.</p>
      ${submit('Connect and check backups')}`,async()=>{
        const input=$('#cloud-token');
        const token=input.value.trim();
        input.value='';
        await operation(async()=>{
          if(!/^github_pat_[a-zA-Z0-9_]{20,}$/.test(token)) throw failure('Use a fine-grained token created for repflow-backups only.');
          await verify(token);
          const remote=await request(token,file);
          const next=await protect(token);
          if(!dialog.open || !input.isConnected) return;
          if(remote) {
            await review(next,remote);
            return;
          }
          await enable(next);
        });
      });
  }

  async function enable(next) {
    if(!storageOK) throw failure('Local storage unavailable. Export your log before connecting.');
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(state));
    await storage('write',next);
    link=next; problem=''; conflict=false; checkRemote=false; retry=5000;
    manage();
    changed(0);
  }
  async function review(record, latest, revision) {
    const token=await reveal(record);
    const path=file+(revision?'?ref='+encodeURIComponent(revision):'');
    const snapshot=await request(token,path,undefined,true);
    let data;
    try { data=validate(snapshot); } catch { throw failure('This backup cannot be read. Your local log is unchanged.'); }
    const id=await fingerprint(data);
    const same=id===await fingerprint(validate(state));
    if(!dialog.open) return;
    modal(revision?'Review earlier backup':'Review cloud copy',`
      ${historyDiff(data)}<p class="tip">Cloud · ${data.history.length} lifts · ${data.accessories.length} accessories<br>
      This device · ${state.history.length} lifts · ${state.accessories.length} accessories</p>
      <p>${same?'Your saved lifts match.':'Restoring replaces the workouts on this device. Export a local backup first if you want to keep both.'}</p>
      ${same && !revision ? btn('cloud-match','Connect matching log','primary wide') : btn('cloud-restore',revision?'Restore as latest backup':'Restore cloud copy','primary wide')}
      ${!same && !revision && state.history.length ? btn('cloud-replace','Use this device’s log instead','secondary wide') : ''}
      ${btn('backup','Export local backup','secondary wide')}
      ${btn('close','Cancel','secondary wide')}`);
    const next={...record,sha:latest.sha,hash:revision?null:id,time:revision?null:record.sha===latest.sha?record.time:null};
    const match=$('[data-action="cloud-match"]');
    if(match) match.onclick=()=>operation(()=>enable(next));
    const restore=$('[data-action="cloud-restore"]');
    if(restore) restore.onclick=()=>modal('Replace local workouts?',`<p>Load ${data.history.length} lifts and both plans from this backup? ${revision?'The selected version will also become your latest cloud copy.':''}</p>${submit('Confirm restore')}`,()=>{
      operation(async()=>{
        archiveWorkouts(localStorage.getItem(key),JSON.stringify(data));
        localStorage.setItem(key,JSON.stringify(data));
        stopClock(); state=data; storageOK=true; filter=''; render();
        await enable(next);
      });
    });
    const replace=$('[data-action="cloud-replace"]');
    if(replace) replace.onclick=()=>modal('Replace cloud copy?',`<p>Make your ${state.history.length} local lifts the latest backup? The old cloud copy stays in earlier backups.</p>${submit('Confirm upload')}`,()=>operation(()=>enable(next)));
  }
  async function operation(work) {
    if(busy) { $('#error').textContent='Backup in progress. Try again in a moment.';return; }
    busy=true;
    paint();
    clearTimeout(timer);
    const form=$('dialog form');
    form.classList.add('working');
    $('#error').textContent='Checking GitHub…';
    try {
      await work();
      if(form.isConnected) $('#error').textContent='';
    } catch(err) {
      if(form.isConnected) $('#error').textContent=message(err);
    } finally {
      busy=false;
      form.classList.remove('working');
      paint();
      if(queued && !conflict) changed(100);
    }
  }
  async function remoteReview(sha) {
    const token=await reveal(link);
    await verify(token);
    const latest=await request(token,file);
    if(!latest) throw failure('No backups yet. Choose Back up now.');
    if(!sha) return review(link,latest);
    return review(link,latest,sha);
  }
  async function historyList() {
    const token=await reveal(link);
    await verify(token);
    const versions=await request(token,'/commits?path=workouts.json&per_page=12');
    if(!versions.length) throw failure('No backups yet.');
    if(!dialog.open) return;
    modal('Earlier backups',`<p>Choose a saved version to review before restoring.</p>`+
      versions.map((v,i)=>btn('cloud-version:'+i,(i?'':'Latest · ')+date(v.commit.committer.date),'secondary wide')).join(''));
    versions.forEach((v,i)=>{
      $('[data-action="cloud-version:'+i+'"]').onclick=()=>operation(()=>remoteReview(i?v.sha:undefined));
    });
  }
  document.addEventListener('click', event=>{
    const action=event.target.closest('[data-action]')?.dataset.action;
    if(action==='cloud') return manage();
    if(action==='cloud-connect') return connect();
    if(action==='cloud-save') {
      if(conflict) return operation(()=>remoteReview());
      checkRemote=true;
      if(!navigator.onLine) { changed(); return; }
      changed(0);
    }
    if(action==='cloud-review') return operation(()=>remoteReview());
    if(action==='cloud-history') return operation(historyList);
    if(action==='cloud-disconnect') modal('Disconnect this device?',`
      <p>Automatic uploads will stop. Local workouts and previous cloud backups will remain. You can also revoke the token in GitHub settings.</p>${submit('Disconnect')}`,()=>operation(async()=>{
        await storage('remove');
        link=null; conflict=queued=false; problem=''; dialog.close(); toast('Disconnected');
      }));
  });
  window.repflowCloud={changed,panel,health};
  const indicator=document.createElement('button');
  indicator.id='cloud-state';
  indicator.dataset.action='cloud';
  indicator.hidden=true;
  document.querySelector('header').after(indicator);
  window.addEventListener('online',()=>changed(100));
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible' && queued) changed(100);
  });
  storage('read').then(saved=>{
    link=saved;
    if(link) changed(100);else paint();
  }).catch(()=>{
    problem='Unable to open backup settings on this device.';
    paint();
  });
})();
