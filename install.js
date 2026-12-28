(() => {
  const banner = document.getElementById('pwa-banner');
  const standalone = matchMedia('(display-mode: standalone)');
  let promptEvent, installed = standalone.matches, dismissed = false;
  let status = 'Saving for offline use…';
  let registration;
  function refresh() {
    banner.hidden = installed || dismissed;
    document.querySelectorAll('[data-install]').forEach(button => {
      button.hidden = installed;
    });
    document.querySelectorAll('[data-offline]').forEach(el => {
      el.textContent = status;
    });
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
    ${installed ? '' : '<button type="button" class="primary wide" data-install>Install Repflow</button>'}
    <h3 class="spaced">Training split</h3>`;
  document.addEventListener('click', async event=>{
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
  function ready() {
    if(registration?.waiting&&!document.getElementById('waiting-update')) {
      const notice=document.createElement('aside');
      notice.id='waiting-update';notice.className='wrap line';
      notice.innerHTML='<span>Update ready · close all Repflow windows, then reopen.</span>'+btn('hide-update',icon('x',16),'icon','Dismiss update');
      notice.querySelector('button').onclick=()=>notice.hidden=true;
      main.before(notice);
    }
    status = registration?.waiting ? 'Ready offline · Close all Repflow windows to update' : 'Ready offline';
    refresh();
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
        worker?.addEventListener('statechange', ()=>{
          if (worker.state === 'installed' && registration.active) ready();
          if (worker.state === 'redundant' && !registration.active) unavailable();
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
