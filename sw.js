// build-pwa.js stamps each release and its explicit public file list.
const VERSION = '040a76b93050be10';
const FILES = ["index.html","app.js","style.css","model.js","training.js","demos.js","gym-tools.js","icons.js","plus.css","shield.js","unlock.js","analysis-plus.js","floor.js","weekly-food.js","dashboard.js","next.css","precision.js","compass.js","table.js","vault.js","interface.js","today.css","express.js","performance.js","restore.js","samsung.js","today.js","stock.js","extras.css","programs.js","progression.js","extras.js","meals.js","activity.js","journey.js","studio.css","sets.js","review.js","body.js","kitchen.js","transfer.js","studio.js","daily.css","daily.js","analytics.js","nutrition.js","protection.js","coach.css","coach.js","planner.js","insights.js","journal.js","manifest.webmanifest","icon-192.png","icon-512.png","maskable-512.png","install.css","install.js","backup.js","assets/anton.woff2","assets/inter.woff2","assets/push.webp","assets/pull.webp","assets/legs.webp","assets/muscle.webp"];
const REPAIR_HASHES = ["sha256-o5kTZ4omqpzreNK8ZpZ65ItQiyMXj39SMnqeEL0xhs4=","sha256-icdn6116qem2bZZxCdDDAXxrlMKT1diYgYLtIKUiyPc=","sha256-luZXjwyE8vOYqyqnvaQeAEnsuEZqF00emuQwpO6HO+I=","sha256-EEw7/nwisr4U1ECNFRAuEgYmuJKm8rFXuHS62+LT8aM=","sha256-h0C2catAAfWhmaKZxxxVh/TTWlLGw767VekmWpVUb1U=","sha256-W9WnGGHkOBbdzis9a9rBmM8DwLqM7bEgN3d0reCtR/s=","sha256-dv/9U9IiuGrJ3gw0TXZqfMHnfh5vhx3b+vwrqOIgafM=","sha256-6Bt788K8Y8w3M+FEShjxPv8KO5uBJxBUdgPxUzBBR1c=","sha256-/pON9WV0JPnF0+8M51oj9atLSwmYwG+HPRbwGKBbwDw=","sha256-FEdTx3SQX1WK33GD5eMkWRwV2N6AN9voS+TIcESOPew=","sha256-F9KBz48UpwLJ3Hzw+H8uEE28f30y1/vFknCzVNdywKg=","sha256-QC4LEDMqn77e3VIPLTFEqgxvlMzd/ebxca1QPvuqc7Y=","sha256-Fj3dYsnqxOm3Djt8xTrGEPmUGEs7SWIGEExG1arF5QA=","sha256-9CteAhyFeaYqRcaSE7S3NaUzG0LEHMZTSrKRaNg8cac=","sha256-VhhJGi5703k5z9siEn7mLNzHlixaeJEG8+8Yxq+5d94=","sha256-1HH/2dbRJCBH15tBaMSWC6trJmsbwjl9F5ANWVgGQeI=","sha256-q0xFBHbCXZhF2KdHDzwB2UWen6SJuOasHbR8Mzh/6Bg=","sha256-cfY9RpyaqKMGKyj2zzn473TdOBLt57vlR1p7BDHkGCI=","sha256-f5z7mea42TNe/ISdO93tdizOi8VzssN8GrgCIf98tuk=","sha256-UMTjJhnUhljTqLci03s5z2dVjNavcnUqrsUuoAklYGA=","sha256-8ctcujATgOw17yxHVcsfXF4iINSfK4baxBsGtcKpjNg=","sha256-9jVKAKP0iAX2lY3SZ21LxEE5x4wKajMP3rHQU7FErr8=","sha256-j0uaSxkvkdc75IV0fKhha9CuK65r6ItDbOEihgVQufQ=","sha256-Wsb4XBYDci2Kdc29oyivzf86aYswrgjD2gI+/Rjfp0w=","sha256-/vnoJTWQGAAj4YdlnJBg1/eMolQ2ErnrVbKY7ChVf78=","sha256-BaI4/lwbgn5sG6c+JGott7rpAFrEiQVzPwjIkv+Wl/M=","sha256-O1LnKzKUBSZud4IhgG5l3P3Wo6UcC4q52oe8UzB6D5Y=","sha256-OH4Ya6EhqCIJlMttwbA+nCYCyB+N8vycMjIFy0fToUg=","sha256-5qXYBJU127DaFk2tYVuziUAt9C6Lk4lX3nlYCPDfyRs=","sha256-oguvDQufKR0er3ieJDAe3D+aVwyrQpARSnADE0bxiOY=","sha256-FPVCOHb++e4Lkdpk7hzefyi4jxrC1+g9mCA9hNOLHH0=","sha256-bX6IpfYzaCAPB07MKmIlHNp+2/YuY6rz1644cfGwqfg=","sha256-HQxC9jHX//F0n23rTaZAcGUbD5WqLCdk3ATkqH0nGL8=","sha256-H9cnheAts9UAeqs+kEqCPDBnondZFVSvRSdAjmYHegY=","sha256-N3CJ9/MDPRmmE8pKcOTZEHj0WbC0gYhqQ0BQ33yyKbM=","sha256-8aO5lswRdrqAJZr8xeo8dKYSqgDLllEWfm53O+tgSAk=","sha256-ghOP2YRfGp/n8t5npK7S6V05H4+MXbkso+35o+Ord+g=","sha256-JyJjFRlIGnW0ytzAFOi4FoQNOdoIILWPfCxSdtkN3QI=","sha256-76Boy2OpELXVYkBD6/iluojsAOczTSBQioKdV+OkOxs=","sha256-FURs6liuLqbR/Z5TLMrrJWJpD3qL9a6oXa1QR61cWjk=","sha256-ukzVhrGX4wtATPl2wVjLXWiLKZzITLUWxA2m5JuJ2AU=","sha256-4L5kB/apBaGDSizsOvQAUdIeV+hRUfPx3+Osih3HFBY=","sha256-PDbGKcHoT8G5hX6kQU0q2IdrhMS5VaD/CPBF62XlRpw=","sha256-ywd7jic7Df57+xyr9+ssINit+5eB0EDhqCcTZ5HzE/I=","sha256-pzuaTmcnC4sczuagmvUm7gdnbsHKMBqVNTLV55+PBQ4=","sha256-+simvHIAqRFlPGKbtqQE5+1b8wbGquFP/t7uyLChljg=","sha256-QYekPkmS2juw77p6qCLRb3yiPIpJLcReDvm8NMcFJGU=","sha256-wU6fl6P4GY/voXHFuxuPvajMOGR4rw0td4Q4Gqh0oas=","sha256-qsBP3FR9b6glKtsEcqNofYe7+gwWffJWHkh5UrYEMj0=","sha256-qHFBdkbCXCJENRPIOiK0xuEnUQnQBHB0CAm0j3JCZI0=","sha256-3CJGfCVRXLnYtFexNPg47GPLfL/OkEgIQLyoDB7AxnI=","sha256-A8mL4QM3261yVuqcYqanwn4zp0ENV1dZfuPmCSDbuKA=","sha256-PXgGfsXOsC8/QMhM7oJ2gS09vh73GDMi41OpBb6xXKM=","sha256-j6KfULS3YEVVyzLwu8PBwwsXxX+D9fYE9pHMK2mAkcM=","sha256-Sb2/Aq2Kln1LeAnGjvh+XeNQgBZmLKcJgmN8mbIrlG4=","sha256-qZITK4o46UzfMgRbd7LtMEP3aFlralbO/sOivmRq1KA=","sha256-nYj+0+Vmst+BveqnU3qWreQj13JDnXcMVPmtpOj9KNg=","sha256-TKCmWBQ8v1Yb5xSYhC+7zgpcO9uKHNxAx/1iOzBoi94=","sha256-a51G/zCN6dv2EugFR2wv2JGN5gc/r2qaQkfexClKFpM=","sha256-WGjuU0fmr7URD8RT/41n2mPafPwm+K9IyGUXekVzGkU=","sha256-VH4gCE3Yx5CBDtnVESUzCHY+GEPq9wH8shGebzFwdPw=","sha256-51i5mahW1ToLefP7HaKRLqKOBpyFJhi9OS3snAOMZD8=","sha256-qrqp0MwOYDT03E+BdFBXyrfDVFFVjpnSZ/fXvxw6XCM=","sha256-66vgdPeQQ2s572x2bCPrlbefJXM2SET5HfG2cuZYmxU=","sha256-xnJaNqTpSz9oMQJcE+suTo7KOWvNT8KuurDd4YKkMtw="];
const ROOT = new URL('./', self.location.href).href;
const PREFIX = 'repflow:' + ROOT + ':';
const CACHE = PREFIX + VERSION;
const files = new Set(FILES.map(file=>new URL(file, ROOT).href));
const home = new URL('index.html', ROOT).href;

// Only inspect this worker's version. A repair never replaces saved files
// or imports a missing file from a different release.
async function offlineReport(repair) {
  const urls=[...files];
  let cache=await caches.has(CACHE)?await caches.open(CACHE):null;
  const missing=async()=>cache?await cache.keys().then(keys=>{
    const saved=new Set(keys.map(r=>r.url));
    return urls.filter(url=>!saved.has(url));
  }):urls;
  let gaps=await missing();
  if(repair&&gaps.length){
    try{
      cache??=await caches.open(CACHE);
      await cache.addAll(gaps.map(url=>new Request(url,{
        cache:'reload',credentials:'same-origin',redirect:'error',integrity:REPAIR_HASHES[urls.indexOf(url)]
      })));
    }catch{ /* Leave the usable offline files in place. */ }
    gaps=await missing();
  }
  return {version:VERSION,saved:urls.length-gaps.length,total:urls.length};
}
self.addEventListener('message',event=>{
  const port=event.ports[0];
  if(!port||!event.source?.url?.startsWith(ROOT)||event.data?.type!=='repflow-offline')return;
  const repair=event.data.repair===true&&event.data.version===VERSION;
  event.waitUntil(offlineReport(repair).then(report=>port.postMessage(report),()=>port.postMessage(null)));
});

self.addEventListener('install', event => {
  // An incomplete fetch leaves the previous version active.
  event.waitUntil((async()=>{
    const cache = await caches.open(CACHE);
    await cache.addAll([...files].map(url => new Request(url, {cache:'reload', credentials:'same-origin', redirect:'error'})));
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window'});
    const existing=windows.find(client=>client.url.startsWith(ROOT));
    if(existing) return existing.focus();
    return self.clients.openWindow(ROOT);
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(ROOT)) return;
  const url = new URL(request.url);
  url.search = '';
  const key = url.href === ROOT ? home : url.href;
  if (!files.has(key)) return;
  event.respondWith((async()=>{
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    return hit || fetch(request);
  })());
});
