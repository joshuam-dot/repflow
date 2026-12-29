(() => {
  const version='56ed66668dec289a';
  const offlineHint='Go online to check for updates.';
  const banner = document.getElementById('pwa-banner');
  const standalone = matchMedia('(display-mode: standalone)');
  let promptEvent, installed = standalone.matches, dismissed = false;
  let status = 'Saving for offline use…';
  let registration,report,checking=false,repairing=false,checkText='',copyText='',inspection=0;
  function refresh() {
    banner.hidden = installed || dismissed;
    document.querySelectorAll('[data-install]').forEach(button => {
      button.hidden = installed;
    });
    document.querySelectorAll('[data-offline]').forEach(el => {
      el.textContent = status;
    });
    const panel=document.getElementById('app-status');
    if(!panel)return;
    const waiting=registration?.waiting;
    panel.querySelector('[data-count]').textContent=report?report.saved+' of '+report.total+' app files saved':'File count unavailable';
    panel.querySelector('[data-copy-result]').textContent=copyText;
    panel.querySelector('[data-update-result]').textContent=waiting?'Update ready. Save any unfinished entries, close every Repflow window and tab, then reopen the app.':
      registration?.installing?'Downloading an update…':!navigator.onLine?offlineHint:!registration?'Reopen online to enable updates.':checkText||'Updates download automatically when available.';
    panel.querySelector('[data-check-update]').disabled=checking||repairing||!!waiting||!!registration?.installing||!registration;
    panel.querySelector('[data-check-copy]').disabled=repairing||!registration?.active;
    const repair=panel.querySelector('[data-repair-copy]');
    repair.hidden=!report||report.saved===report.total||!!waiting;
    repair.disabled=repairing||checking||!navigator.onLine;
  }
  window.addEventListener('beforeinstallprompt', event=>{
    event.preventDefault();
    promptEvent = event;
    refresh();
  });
  window.addEventListener('appinstalled', ()=>{
    installed = true;
    promptEvent = null;
    if (dialog.open && document.getElementById('install-help')) dialog.close();
    refresh();
    toast('Repflow installed');
  });
  window.repflowSettings = () => `<h3>Repflow on this device</h3>
    <p data-offline>${status}</p>
    <button type="button" class="secondary wide" data-app-status>Updates &amp; offline files</button>
    ${installed ? '' : '<button type="button" class="primary wide" data-install>Install Repflow</button>'}
    <h3 class="spaced">Training split</h3>`;
  document.addEventListener('click', async event=>{
    if(document.getElementById('privacy-screen'))return;
    if(event.target.closest('[data-app-status]'))return statusPanel();
    if (event.target.closest('[data-hide-install]')) {
      dismissed = true;
      refresh();
    }
    if (!event.target.closest('[data-install]')) return;
    if (promptEvent) {
      const active = promptEvent;
      promptEvent = null;
      await active.prompt();
      return;
    }
    modal('Install Repflow', `<div id="install-help">
      <p>Open this page in Chrome on Android. Tap <strong>⋮</strong>, then <strong>Install and create shortcut</strong> or <strong>Add to Home screen</strong>. Choose <strong>Install</strong>.</p>
      <p class="tip" data-offline>${status}</p>
      <p>Wait for “Ready offline” before leaving Wi-Fi. Use Settings to set up private cloud backups or export your log.</p>
      ${btn('close','Got it','primary wide')}</div>`);
  });
  window.repflowAppStatus=statusPanel;
  function statusPanel(){
    modal('App status',`<section id="app-status">
      <p>Running version<br><code>${version}</code></p>
      <div class="plan-item"><h3 data-offline></h3>
        <p data-count></p><p role="status" data-copy-result></p>
        <button type="button" class="secondary wide" data-check-copy>Check offline files</button>
        <button type="button" hidden class="primary wide" data-repair-copy>Download missing files</button>
      </div>
      <div class="plan-item"><h3>App updates</h3><p role="status" data-update-result></p>
        <button type="button" class="secondary wide" data-check-update>Check for updates</button>
      </div>
      <p class="hint">These checks cover app files. Your workout log and cloud backups are separate. Keep browser storage intact.</p>
      ${btn('vault','Security &amp; backups','textbutton wide')+btn('settings','Back to Settings','secondary wide')}
    </section>`);
    const panel=document.getElementById('app-status');
    panel.querySelector('[data-check-copy]').onclick=()=>inspectCopy();
    panel.querySelector('[data-repair-copy]').onclick=()=>inspectCopy(true);
    panel.querySelector('[data-check-update]').onclick=checkUpdate;
    refresh();
    if(registration?.active&&!repairing)inspectCopy();
  }
  function inspectWorker(worker,repair){
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const finish=data=>{
        clearTimeout(timer);
        channel.port1.close();
        if(data?.version===version&&Number.isInteger(data.total)&&data.total>0&&Number.isInteger(data.saved)&&data.saved>=0&&data.saved<=data.total)resolve(data);
        else reject();
      };
      const timer=setTimeout(()=>finish(null),repair?30000:8000);
      channel.port1.onmessage=e=>finish(e.data);
      try{worker.postMessage({type:'repflow-offline',version,repair},[channel.port2]);}catch{finish(null);}
    });
  }
  async function inspectCopy(repair=false){
    if(!registration?.active||repairing)return;
    const request=++inspection;
    repairing=repair;
    copyText=repair?'Downloading missing files…':'Checking this version…';
    refresh();
    try{
      const result=await inspectWorker(registration.active,repair);
      if(request!==inspection)return;
      report=result;
      const complete=result.saved===result.total;
      status=complete?'Ready offline':'Offline copy incomplete';
      if(registration.waiting)status+=' · Update ready';
      copyText=complete?(repair?'Missing files restored.':'All expected files are present.'):
        registration.waiting?'Save your work and finish the update.':repair?'Could not restore this version. Check your connection and look for an update.':'Connect to the internet to download missing files.';
    }catch{
      if(request!==inspection)return;
      report=null;status='Offline copy unverified';
      copyText='Save your work, then close and reopen Repflow online to retry.';
    }finally{
      if(request===inspection){repairing=false;refresh();}
    }
  }
  async function checkUpdate(){
    if(!registration||checking||repairing)return;
    if(!navigator.onLine){refresh();return;}
    checking=true;checkText='Checking for updates…';refresh();
    try{
      await registration.update();
      checkText=registration.installing?'Downloading an update…':'No newer version found.';
    }catch{checkText='Could not check for updates. Try again online.';}
    finally{checking=false;refresh();}
  }
  window.addEventListener('online',()=>{if(!checking)checkText='';refresh();});
  window.addEventListener('offline',refresh);
  function ready() {
    if(registration?.waiting&&!document.getElementById('waiting-update')) {
      const notice=document.createElement('aside');
      notice.id='waiting-update';notice.className='wrap line';
      notice.innerHTML='<span>Update ready · save your work, then close all Repflow windows and reopen.</span>'+btn('hide-update',icon('x',16),'icon','Dismiss update');
      notice.querySelector('button').onclick=()=>notice.hidden=true;
      main.before(notice);
    }
    if(!registration?.waiting)document.getElementById('waiting-update')?.remove();
    inspectCopy();
  }
  function unavailable() {
    status = 'Offline copy unavailable. Reopen online to retry.';
    refresh();
  }
  async function register() {
    if (!('serviceWorker' in navigator)) return unavailable();
    try {
      registration = await navigator.serviceWorker.register('./sw.js', {scope:'./', updateViaCache:'none'});
      const observe = () => {
        const worker = registration.installing;
        refresh();
        worker?.addEventListener('statechange', ()=>{
          if (worker.state === 'installed' && registration.active) ready();
          if (worker.state === 'redundant'){
            if(!registration.active)return unavailable();
            checkText='Update download failed. The current version stays available.';
            refresh();
          }
        });
      };
      registration.addEventListener('updatefound', observe);
      observe();
      await navigator.serviceWorker.ready;
      ready();
    } catch { unavailable(); }
  }
  refresh();
  register();
})();
