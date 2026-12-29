// build-pwa.js stamps each release and its explicit public file list.
const VERSION = '64fe72a7ddbce16c';
const FILES = ["index.html","app.js","style.css","model.js","training.js","demos.js","gym-tools.js","icons.js","plus.css","shield.js","unlock.js","analysis-plus.js","floor.js","weekly-food.js","dashboard.js","next.css","precision.js","compass.js","table.js","vault.js","interface.js","today.css","express.js","performance.js","restore.js","samsung.js","today.js","stock.js","extras.css","programs.js","progression.js","extras.js","meals.js","activity.js","journey.js","studio.css","sets.js","review.js","body.js","kitchen.js","transfer.js","studio.js","daily.css","daily.js","analytics.js","nutrition.js","protection.js","coach.css","coach.js","planner.js","insights.js","journal.js","manifest.webmanifest","icon-192.png","icon-512.png","maskable-512.png","install.css","install.js","backup.js","assets/anton.woff2","assets/inter.woff2","assets/push.webp","assets/pull.webp","assets/legs.webp","assets/muscle.webp","phone-sync.js"];
const REPAIR_HASHES = ["sha256-b+7pfMLjoNe5+2h98HPdsgrJq8VUmDyhSMYE9dZZ6EY=","sha256-sC9BpCYvMRembizsq5Pb9vc/IaXp+hEYy0g0nNc98u8=","sha256-81EqaFIkltc09JWy7n126YAM5tGPm1zjLEb4tMClueA=","sha256-/2Kv3gfNtvIiorOdR7muAfQxKQZLXJoVBqnmTuqg4D4=","sha256-d9jsgIPQVKn6ZWarlQNcDUKuqFVNg5Wo1NPwkUplqMA=","sha256-W9WnGGHkOBbdzis9a9rBmM8DwLqM7bEgN3d0reCtR/s=","sha256-p3UgVtG/CV5kH2wJSAKW3CkD0E1CvwozShYkB3E6PB4=","sha256-6Bt788K8Y8w3M+FEShjxPv8KO5uBJxBUdgPxUzBBR1c=","sha256-88oIG/VJy6dlumfPEOyTIDA0agrY9NPsUJGCxWZOCXo=","sha256-DM2sQbaguUBl1KBjUoD2zu/dykIbDG519NFe9sprOYU=","sha256-F9KBz48UpwLJ3Hzw+H8uEE28f30y1/vFknCzVNdywKg=","sha256-uRzfdoz9TabFSpPkFvy9g2KuKCRIEDgTLfHY6jYl9Hc=","sha256-d3suTTYMnwcbVbcPRL4/KyEP653Vgi2Zeyv6iW439KU=","sha256-9CteAhyFeaYqRcaSE7S3NaUzG0LEHMZTSrKRaNg8cac=","sha256-uP7zK6wTCm7nNPaZuoq3+ttk4m7fhxLSvUuQWo1l4xo=","sha256-1HH/2dbRJCBH15tBaMSWC6trJmsbwjl9F5ANWVgGQeI=","sha256-f8ecSKGCik88dHcGQdN0DnHzcPJG5xfv4fFvTjo45UA=","sha256-gJK4wZ22gQ27rTNyATUl1FHrh9MBMaJAJFUikgLSR7I=","sha256-f5z7mea42TNe/ISdO93tdizOi8VzssN8GrgCIf98tuk=","sha256-yVg4Ep2p2acN+afUSken0dxaJ9Q0Natp7f9jh0bg998=","sha256-GInAHXg0hXdffVKNHdz0T4vTCiqq1CHXwtIqAbkpaAY=","sha256-3pOIQFvG76xjPgtMtUxcUO9hXzh0TqOpSgnvdhEa9ws=","sha256-9MIgWPZE14fygfgsni2hwWDkxyI0GsQEs2t03R806Lw=","sha256-64L1vxbnzjzUvGZDvgJ/l60DJRlKb6eYQdpNCY9H3aM=","sha256-/vnoJTWQGAAj4YdlnJBg1/eMolQ2ErnrVbKY7ChVf78=","sha256-AG1y1obwkDykzCHELApsGljt8QMU1QlXgvfHvLSLNKc=","sha256-vBV2Kj5Xo9PMAKzrRBm+C7ti5VfUqFMU7XyAM0Ef8WI=","sha256-OH4Ya6EhqCIJlMttwbA+nCYCyB+N8vycMjIFy0fToUg=","sha256-LHBtxNw28UOpzw5Syma2Lyd1OLr9zZnFRzgcAxO+ICY=","sha256-CmINSFLeaS1ruYrOSGz3wJgBswTHy9heISGZBH/kQe4=","sha256-PR295G+7/Rsr9iN/+rjYHmnlLtMM0wjcTiehkCcB9nI=","sha256-KR6uO7gbmWB/0FhmhFBChivLauwmuYpXFCgjPpc+Unc=","sha256-HQxC9jHX//F0n23rTaZAcGUbD5WqLCdk3ATkqH0nGL8=","sha256-nYaFg7Cpuz7+di3NW8z0BbgebIlfkCo3OE+ssFqqnJ4=","sha256-N3CJ9/MDPRmmE8pKcOTZEHj0WbC0gYhqQ0BQ33yyKbM=","sha256-rxHdWhPHjUG6Ff3bj6vV5N1MTMtahkhLcZi3WbgAsWY=","sha256-bzGuhn4Z7QL3zfj8MuN8MrD610r2p4qx5Un97QUrid0=","sha256-1s3Y8FIhuwoLUa+YFdZbroszlWjXio5fph2ioqWCRyw=","sha256-76Boy2OpELXVYkBD6/iluojsAOczTSBQioKdV+OkOxs=","sha256-FURs6liuLqbR/Z5TLMrrJWJpD3qL9a6oXa1QR61cWjk=","sha256-u3QBAJmDZwJBubWC/Z3QqcEZm/rbzr4PHB9XWGoMEVI=","sha256-4L5kB/apBaGDSizsOvQAUdIeV+hRUfPx3+Osih3HFBY=","sha256-dHv3JTjHxBU2dI/LRMYmssPgu9MdIFJv+8B14CzAWtY=","sha256-QlnOyDWU0UBR2DudHMuzooM+J7U/6OqazGOugIpV9KM=","sha256-J4SO5ArEmkJ+PIPLCWhAzrenxyLpMeZMRW//fQf7rmA=","sha256-u6fmBSHvoXRMyve35lpThNny5ldGM4DUvac+zX2Gd1M=","sha256-LRqigoE2/qeKCsc9nRozVqy6+E7gqfeM9/9vckRtjh0=","sha256-tlkp8yfY89XcIrOr3zO0t8GzBE5Zs2Lh4izA66mANGo=","sha256-zUhMwQEuJH7r4ZbcbvjkuriIDnjfrOEobatLOr7WxSE=","sha256-qHFBdkbCXCJENRPIOiK0xuEnUQnQBHB0CAm0j3JCZI0=","sha256-mSxr+vIqfTYplhbl1FXU34Js2a1jfg59cPc2PkFp0PE=","sha256-A8mL4QM3261yVuqcYqanwn4zp0ENV1dZfuPmCSDbuKA=","sha256-PXgGfsXOsC8/QMhM7oJ2gS09vh73GDMi41OpBb6xXKM=","sha256-j6KfULS3YEVVyzLwu8PBwwsXxX+D9fYE9pHMK2mAkcM=","sha256-Sb2/Aq2Kln1LeAnGjvh+XeNQgBZmLKcJgmN8mbIrlG4=","sha256-qZITK4o46UzfMgRbd7LtMEP3aFlralbO/sOivmRq1KA=","sha256-nYj+0+Vmst+BveqnU3qWreQj13JDnXcMVPmtpOj9KNg=","sha256-uL1Z5b4xA3/F43wwi/URSA41ZZ/kel2G8LSJMGHRISI=","sha256-Bur04nAN0VO/mbWjD7yNSwKRa1YOnk+0AdAuAh+uPxw=","sha256-WGjuU0fmr7URD8RT/41n2mPafPwm+K9IyGUXekVzGkU=","sha256-VH4gCE3Yx5CBDtnVESUzCHY+GEPq9wH8shGebzFwdPw=","sha256-51i5mahW1ToLefP7HaKRLqKOBpyFJhi9OS3snAOMZD8=","sha256-qrqp0MwOYDT03E+BdFBXyrfDVFFVjpnSZ/fXvxw6XCM=","sha256-66vgdPeQQ2s572x2bCPrlbefJXM2SET5HfG2cuZYmxU=","sha256-xnJaNqTpSz9oMQJcE+suTo7KOWvNT8KuurDd4YKkMtw=","sha256-AWCEw7MzMAiWksrGR2tyoIFE3jzfMXgLe5bQn/4n3yE="];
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
  url.hash = '';
  const key = url.href === ROOT ? home : url.href;
  if (!files.has(key)) return;
  event.respondWith((async()=>{
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    return hit || fetch(request);
  })());
});
