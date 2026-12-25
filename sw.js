// Keeps Selah opening without a connection. build.mjs stamps the version, so each new build replaces the old files.
const VERSION="selah-web-f59d48f1ac82";
const FILES=['./','index.html','boot.js','shim.js','web.css','app.html.gz','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 // Study AI, audio and anything from another site always go to the network.
 if(e.request.method!=='GET'||url.origin!==location.origin||url.pathname.endsWith('/media'))return;
 e.respondWith(fetch(e.request).then(res=>{
  if(res.ok){const copy=res.clone();caches.open(VERSION).then(c=>c.put(e.request,copy))}
  return res
 }).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))))
});
