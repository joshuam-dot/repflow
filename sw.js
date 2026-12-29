// build-pwa.js stamps each release and its explicit public file list.
const VERSION = '9dc20ed6b656c3cd';
const FILES = ["index.html","app.js","style.css","model.js","training.js","demos.js","gym-tools.js","icons.js","plus.css","shield.js","unlock.js","analysis-plus.js","floor.js","weekly-food.js","dashboard.js","next.css","precision.js","compass.js","table.js","vault.js","interface.js","today.css","express.js","performance.js","restore.js","samsung.js","today.js","stock.js","extras.css","programs.js","progression.js","extras.js","meals.js","activity.js","journey.js","studio.css","sets.js","review.js","body.js","kitchen.js","transfer.js","studio.js","daily.css","daily.js","analytics.js","nutrition.js","protection.js","coach.css","coach.js","planner.js","insights.js","journal.js","manifest.webmanifest","icon-192.png","icon-512.png","maskable-512.png","install.css","install.js","backup.js","assets/anton.woff2","assets/inter.woff2","assets/push.webp","assets/pull.webp","assets/legs.webp","assets/muscle.webp"];
const ROOT = new URL('./', self.location.href).href;
const PREFIX = 'repflow:' + ROOT + ':';
const CACHE = PREFIX + VERSION;
const files = new Set(FILES.map(file=>new URL(file, ROOT).href));
const home = new URL('index.html', ROOT).href;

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
