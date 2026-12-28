'use strict';
// Local-only WebAuthn PRF. The original PIN and recovery code remain valid.
async function deviceProof(id,salt){
  const result=await navigator.credentials.get({publicKey:{
    challenge:crypto.getRandomValues(new Uint8Array(32)),timeout:60000,userVerification:'required',
    allowCredentials:[{id:decodeBytes(id),type:'public-key',transports:['internal']}],
    extensions:{prf:{eval:{first:decodeBytes(salt)}}}
  }});
  const value=result?.getClientExtensionResults().prf?.results?.first;
  if(!value||encodeBytes(result.rawId)!==id)throw Error();
  return encodeBytes(await crypto.subtle.digest('SHA-256',value));
}
function enrolUnlock(){
  const entry=lockSettings();
  if(!entry)return setupPrivacy();
  if(!entry.device&&(!window.PublicKeyCredential||location.protocol!=='https:'))return modal('Device unlock','<p>Use the installed HTTPS version with a supported device. PIN unlock is still available.</p>');
  modal('Device unlock','<p>Android may offer biometrics or your device screen lock. A compatible passkey with PRF support is required. Your PIN remains available. The passkey may sync through your credential provider.</p><label>Current PIN'+pinInput+'</label>'+submit(entry.device?'Disable device unlock':'Create and verify passkey'),async f=>{
    const form=dialog.querySelector('form');
    if(!await tryPin(entry,f.get('pin'),false,$('#error')))return;
    form.querySelector('input').value='';
    try{
      if(entry.device)delete entry.device;
      else{
        const cred=await navigator.credentials.create({publicKey:{
          challenge:crypto.getRandomValues(new Uint8Array(32)),rp:{name:'Repflow'},
          user:{id:crypto.getRandomValues(new Uint8Array(32)),name:'Repflow on this device',displayName:'Repflow'},
          pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
          authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'preferred'},
          timeout:60000,extensions:{prf:{}}
        }});
        if(!cred?.getClientExtensionResults().prf?.enabled)throw Error();
        const id=encodeBytes(cred.rawId),salt=encodeBytes(crypto.getRandomValues(new Uint8Array(32)));
        entry.device={id,salt,digest:await deviceProof(id,salt)};
      }
      if(!form.isConnected||!dialog.open||lockSettings()?.salt!==entry.salt)return;
      localStorage.setItem(lockKey,JSON.stringify(entry));securityEvent('Device unlock settings updated');
      privacyDesk();
    }catch{if(form.isConnected)$('#error').textContent='Cancelled or unsupported passkey. Keep using your PIN.';}
  });
}
function addDeviceUnlock(cover,entry){
  if(!entry.device)return;
  const button=document.createElement('button');button.textContent='Use device unlock';button.type='button';button.className='secondary wide';
  cover.append(button);
  button.onclick=async()=>{
    button.disabled=true;
    try{
      const d=entry.device,proof=await deviceProof(d.id,d.salt);
      if(proof!==d.digest||lockSettings()?.device?.digest!==proof||!cover.isConnected||document.hidden)throw Error();
      lastTouch=Date.now();cover.close();cover.remove();document.documentElement.classList.remove('private');
      securityEvent('Unlocked with device verification');receiveHealth();resumeScreen();
    }catch{cover.querySelector('p').textContent='Use your PIN or try device unlock again.';}
    finally{button.disabled=false;}
  };
}
