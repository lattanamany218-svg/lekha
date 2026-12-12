// Offline support: the page itself is fetched fresh when online (so updates show at once), everything falls back to cache when offline.
const CACHE='lekha-v5';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!=='lekha-data').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
function put(req,r){if(r&&(r.ok||r.type==='opaque')){const cp=r.clone();caches.open(CACHE).then(c=>c.put(req,cp))}return r}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const host=new URL(req.url).hostname;if(host.endsWith('googleapis.com')&&host!=='fonts.googleapis.com')return; // never cache AI calls
  if(req.mode==='navigate'){e.respondWith(fetch(req).then(r=>put(req,r)).catch(()=>caches.match(req,{ignoreSearch:true}).then(h=>h||caches.match('index.html'))));return}
  e.respondWith(caches.match(req).then(hit=>{const net=fetch(req).then(r=>put(req,r)).catch(()=>hit);return hit||net}));
});

// Tapping a notification (or its button) opens ເລຂາ and tells the page what to do.
self.addEventListener('notificationclick',e=>{
  const n=e.notification,d=n.data||{},act=e.action||'open';n.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    const c=cs[0];
    if(c){if(d.id)c.postMessage({lekha:'nact',act,id:d.id});return c.focus&&c.focus()}
    return self.clients.openWindow(d.id?'./?nact='+encodeURIComponent(act)+'&id='+encodeURIComponent(d.id):'./');
  }));
});

// Background check (Android Chrome, installed app only; the phone decides how often).
// Reads a small copy of the open tasks that the page keeps on this phone, and notifies about due / overdue work.
self.addEventListener('periodicsync',e=>{if(e.tag==='lekha-check')e.waitUntil(lekhaCheck())});
async function lekhaCheck(){
  const c=await caches.open('lekha-data');const r=await c.match('./__lekha-state.json');if(!r)return;
  const s=await r.json();if(!s.push)return;
  const sr=await c.match('./__lekha-sent.json');const sent=sr?await sr.json():{};
  const MIN=60000,now=Date.now(),d=new Date(now),hm=('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
  if(s.dnd&&(s.dnd[0]>s.dnd[1]?(hm>=s.dnd[0]||hm<s.dnd[1]):(hm>=s.dnd[0]&&hm<s.dnd[1])))return;
  const visible=(await self.clients.matchAll({type:'window'})).some(w=>w.visibilityState==='visible');if(visible)return;
  const over=[],soon=[];
  for(const t of s.tasks||[]){
    if(t.start+t.dur*MIN<now){if(!sent['o'+t.id]){over.push(t);sent['o'+t.id]=now}}
    else if(t.start-t.lead*MIN<=now&&t.start+t.dur*MIN>=now){if(!sent['d'+t.id]){soon.push(t);sent['d'+t.id]=now}}
  }
  const day=new Date(now);day.setHours(0,0,0,0);const dk='b'+day.getTime();
  const L=s.lekha||'ເລຂາ',tm=t=>{const x=new Date(t.start);return('0'+x.getHours()).slice(-2)+':'+('0'+x.getMinutes()).slice(-2)};
  if(soon.length)await self.registration.showNotification('📞 '+L+': ໃກ້ເຖິງເວລາ '+soon.length+' ວຽກ',{body:soon.slice(0,3).map(t=>tm(t)+' '+(t.urgent?'⚡ ':'')+t.title).join('\n'),tag:'bg-soon',icon:'icons/icon-192.png',badge:'icons/icon-192.png',data:{id:soon.length===1?soon[0].id:''},actions:soon.length===1?[{action:'done',title:'ເຮັດແລ້ວ ✓'},{action:'snooze',title:'ເລື່ອນ 15 ນາທີ'}]:[]});
  if(over.length)await self.registration.showNotification('⚠️ '+L+': ມີ '+over.length+' ວຽກຄ້າງ',{body:over.slice(0,3).map(t=>(t.wait?'⏳ ລໍ '+t.wait+': ':'')+t.title).join('\n'),tag:'bg-over',icon:'icons/icon-192.png',badge:'icons/icon-192.png',data:{}});
  if(s.brief&&hm>=s.brief&&!sent[dk]){sent[dk]=now;const today=(s.tasks||[]).filter(t=>t.start>=day.getTime()&&t.start<day.getTime()+864e5);
    await self.registration.showNotification('📋 '+L+': ລາຍງານເຊົ້າ',{body:'ມື້ນີ້ '+today.length+' ວຽກ'+(today[0]?' · ທຳອິດ '+tm(today.sort((a,b)=>a.start-b.start)[0])+' '+today[0].title:''),tag:'bg-brief',icon:'icons/icon-192.png',data:{}})}
  for(const k in sent)if(now-sent[k]>14*864e5)delete sent[k];
  await c.put('./__lekha-sent.json',new Response(JSON.stringify(sent),{headers:{'Content-Type':'application/json'}}));
}
