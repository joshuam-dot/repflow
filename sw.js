// build-pwa.js stamps each release and its explicit public file list.
const VERSION = 'ed7be27616b270ff';
const FILES = ["index.html","app.js","style.css","model.js","training.js","demos.js","gym-tools.js","icons.js","plus.css","shield.js","unlock.js","analysis-plus.js","floor.js","weekly-food.js","dashboard.js","next.css","precision.js","compass.js","table.js","vault.js","interface.js","today.css","express.js","performance.js","restore.js","samsung.js","today.js","stock.js","extras.css","programs.js","progression.js","extras.js","meals.js","activity.js","journey.js","studio.css","sets.js","review.js","body.js","kitchen.js","transfer.js","studio.js","daily.css","daily.js","analytics.js","nutrition.js","protection.js","coach.css","coach.js","planner.js","insights.js","journal.js","manifest.webmanifest","icon-192.png","icon-512.png","maskable-512.png","install.css","install.js","backup.js","assets/anton.woff2","assets/inter.woff2","assets/push.webp","assets/pull.webp","assets/legs.webp","assets/muscle.webp"];
const REPAIR_HASHES = ["sha256-o5kTZ4omqpzreNK8ZpZ65ItQiyMXj39SMnqeEL0xhs4=","sha256-520tMkMaBzjTFACp4bHDNaIWa9MvRfWwtLMA9MgARew=","sha256-luZXjwyE8vOYqyqnvaQeAEnsuEZqF00emuQwpO6HO+I=","sha256-EEw7/nwisr4U1ECNFRAuEgYmuJKm8rFXuHS62+LT8aM=","sha256-BZl4Bt1P6FgIwTtREqy7K9BLF0DbYHpFmrCHhawOZGA=","sha256-W9WnGGHkOBbdzis9a9rBmM8DwLqM7bEgN3d0reCtR/s=","sha256-97Am32fs7y8F192ng5o7DV0u3Wq0yTu514dfGJx4CmQ=","sha256-6Bt788K8Y8w3M+FEShjxPv8KO5uBJxBUdgPxUzBBR1c=","sha256-ef+6VQAKTfzTFtmkXDgLQSc2dsKoII8Wa1oeCp5R3Lg=","sha256-FEdTx3SQX1WK33GD5eMkWRwV2N6AN9voS+TIcESOPew=","sha256-F9KBz48UpwLJ3Hzw+H8uEE28f30y1/vFknCzVNdywKg=","sha256-+y3yK337sKQjbjiqX2JrWBqP623VLOaEGMg8d5+B7cM=","sha256-+C3q0LERz2thpRqOQkgZ1iv0nv4PdSALhNxJRuUgibU=","sha256-9CteAhyFeaYqRcaSE7S3NaUzG0LEHMZTSrKRaNg8cac=","sha256-6/EbNOEh5rEOWbMnEblN0XRV6q39GvVjecSkKQRGeTo=","sha256-1HH/2dbRJCBH15tBaMSWC6trJmsbwjl9F5ANWVgGQeI=","sha256-dSxKcrulr5lehWMbbkj575UZTuzkFRJoqYXjY//sBRA=","sha256-IEiFeo+X7g+OPMVe8aWmsqRpPP+JMo0T5J+OgQNAFlM=","sha256-f5z7mea42TNe/ISdO93tdizOi8VzssN8GrgCIf98tuk=","sha256-UMTjJhnUhljTqLci03s5z2dVjNavcnUqrsUuoAklYGA=","sha256-z3Y0kSXHTFoxWZLLYj6egMKvXAOjVHGxExJia2CwI9Y=","sha256-9jVKAKP0iAX2lY3SZ21LxEE5x4wKajMP3rHQU7FErr8=","sha256-o11gCaA4kCZ49uqqToLvXW7XSYP/tI80Fzzk5hlZbIU=","sha256-Wsb4XBYDci2Kdc29oyivzf86aYswrgjD2gI+/Rjfp0w=","sha256-/vnoJTWQGAAj4YdlnJBg1/eMolQ2ErnrVbKY7ChVf78=","sha256-BaI4/lwbgn5sG6c+JGott7rpAFrEiQVzPwjIkv+Wl/M=","sha256-F+EUI9nTRF8TUFyjzHOTbXO4TspX1sShDRoRsskgdKM=","sha256-OH4Ya6EhqCIJlMttwbA+nCYCyB+N8vycMjIFy0fToUg=","sha256-5qXYBJU127DaFk2tYVuziUAt9C6Lk4lX3nlYCPDfyRs=","sha256-LEuJGZC/ykIi+/U5wZBAIXxBksZLM3rL/qvlwTB2RpU=","sha256-8BnjF/pOwO1KG2ix/zmh9cxlBLhFVzfw6HV+tW2Unc0=","sha256-+RGE+6ncnx8LSpVJ48Nbt6EezzlZ5rzkiaydEzzPxns=","sha256-HQxC9jHX//F0n23rTaZAcGUbD5WqLCdk3ATkqH0nGL8=","sha256-j7cKJABPl7PxRAJH9V2MnZy5rjO5uPgeP85fkYlwMMs=","sha256-N3CJ9/MDPRmmE8pKcOTZEHj0WbC0gYhqQ0BQ33yyKbM=","sha256-8aO5lswRdrqAJZr8xeo8dKYSqgDLllEWfm53O+tgSAk=","sha256-1vTN1FreznnQMdpS9Tl3sPCuGW4JxGIu8MG34gxY1f8=","sha256-JyJjFRlIGnW0ytzAFOi4FoQNOdoIILWPfCxSdtkN3QI=","sha256-76Boy2OpELXVYkBD6/iluojsAOczTSBQioKdV+OkOxs=","sha256-FURs6liuLqbR/Z5TLMrrJWJpD3qL9a6oXa1QR61cWjk=","sha256-m20x5pNeZT7d0Qed7SvV25C5bg67s4yVAjnHAfxjQxY=","sha256-4L5kB/apBaGDSizsOvQAUdIeV+hRUfPx3+Osih3HFBY=","sha256-PDbGKcHoT8G5hX6kQU0q2IdrhMS5VaD/CPBF62XlRpw=","sha256-lNdvkEa6sW/vIuuGxDT66iEVu/OhBUxXitWcQdjVqoE=","sha256-pzuaTmcnC4sczuagmvUm7gdnbsHKMBqVNTLV55+PBQ4=","sha256-+simvHIAqRFlPGKbtqQE5+1b8wbGquFP/t7uyLChljg=","sha256-CQBqbjinMyD9hnXmbLLvlQ+NSQMMawarb/3YOJCS0qw=","sha256-wU6fl6P4GY/voXHFuxuPvajMOGR4rw0td4Q4Gqh0oas=","sha256-YQg2JmFoxfCfCsKxYq0bt/kuKQGsfe+RDlFnIfRwUCQ=","sha256-qHFBdkbCXCJENRPIOiK0xuEnUQnQBHB0CAm0j3JCZI0=","sha256-3CJGfCVRXLnYtFexNPg47GPLfL/OkEgIQLyoDB7AxnI=","sha256-A8mL4QM3261yVuqcYqanwn4zp0ENV1dZfuPmCSDbuKA=","sha256-PXgGfsXOsC8/QMhM7oJ2gS09vh73GDMi41OpBb6xXKM=","sha256-j6KfULS3YEVVyzLwu8PBwwsXxX+D9fYE9pHMK2mAkcM=","sha256-Sb2/Aq2Kln1LeAnGjvh+XeNQgBZmLKcJgmN8mbIrlG4=","sha256-qZITK4o46UzfMgRbd7LtMEP3aFlralbO/sOivmRq1KA=","sha256-nYj+0+Vmst+BveqnU3qWreQj13JDnXcMVPmtpOj9KNg=","sha256-Pm9jRNMtzKe57q4saQmHG3qV69RjDG+ciBuLQ1CjDS8=","sha256-a51G/zCN6dv2EugFR2wv2JGN5gc/r2qaQkfexClKFpM=","sha256-WGjuU0fmr7URD8RT/41n2mPafPwm+K9IyGUXekVzGkU=","sha256-VH4gCE3Yx5CBDtnVESUzCHY+GEPq9wH8shGebzFwdPw=","sha256-51i5mahW1ToLefP7HaKRLqKOBpyFJhi9OS3snAOMZD8=","sha256-qrqp0MwOYDT03E+BdFBXyrfDVFFVjpnSZ/fXvxw6XCM=","sha256-66vgdPeQQ2s572x2bCPrlbefJXM2SET5HfG2cuZYmxU=","sha256-xnJaNqTpSz9oMQJcE+suTo7KOWvNT8KuurDd4YKkMtw="];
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
