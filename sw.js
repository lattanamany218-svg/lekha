// Offline support: the page itself is fetched fresh when online (so updates show at once), everything falls back to cache when offline.
const CACHE='lekha-v4';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
function put(req,r){if(r&&(r.ok||r.type==='opaque')){const cp=r.clone();caches.open(CACHE).then(c=>c.put(req,cp))}return r}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const host=new URL(req.url).hostname;if(host.endsWith('googleapis.com')&&host!=='fonts.googleapis.com')return; // never cache AI calls
  if(req.mode==='navigate'){e.respondWith(fetch(req).then(r=>put(req,r)).catch(()=>caches.match(req).then(h=>h||caches.match('index.html'))));return}
  e.respondWith(caches.match(req).then(hit=>{const net=fetch(req).then(r=>put(req,r)).catch(()=>hit);return hit||net}));
});
