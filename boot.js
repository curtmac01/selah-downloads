// Selah on the web. This page loads the same Selah page the Mac and iPhone apps use (app.html.gz),
// hands it what this browser saved last time, then shows it. shim.js stands in for the native app.
(async()=>{
 const say=t=>{const el=document.getElementById('bootText');if(el)el.textContent=t};
 if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
 navigator.storage?.persist?.().catch(()=>{});
 const open=()=>new Promise((ok,no)=>{
  const q=indexedDB.open('selah.web',1);
  q.onupgradeneeded=()=>{for(const n of ['kv','translations','commentaries','gallery'])q.result.createObjectStore(n)};
  q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)
 });
 const read=(db,store,key)=>new Promise(ok=>{
  const r=key===undefined?db.transaction(store).objectStore(store).getAll():db.transaction(store).objectStore(store).get(key);
  r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(key===undefined?[]:null)
 });
 const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
 async function app(){
  const res=await fetch('app.html.gz',{cache:'no-cache'});
  if(!res.ok)throw Error('app '+res.status);
  const bytes=new Uint8Array(await res.arrayBuffer());
  // Some hosts decompress on the way; only unpack when the bytes are still gzip.
  if(bytes[0]!==0x1f||bytes[1]!==0x8b)return new TextDecoder().decode(bytes);
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text()
 }
 try{
  let study=null,translations=[];
  try{const db=await open();[study,translations]=await Promise.all([read(db,'kv','study'),read(db,'translations')]);db.close()}catch{}
  // Each browser gets its own random credential for the Study AI relay, like each app install does.
  // A copy posted as plain files (no relay) uses the reader's own key instead.
  const relay=document.querySelector('meta[name="selah-relay"]')?.content!=='off',pared=!!document.querySelector('meta[name="selah-pared"]');
  let id='';
  if(relay){
   let token=localStorage.getItem('selah.web.device')||'';
   if(!/^[a-f0-9]{64}$/.test(token)){token=hex(crypto.getRandomValues(new Uint8Array(32)));localStorage.setItem('selah.web.device',token)}
   id=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))
  }
  const [html,shim,css]=await Promise.all([app(),fetch('shim.js').then(r=>r.text()),fetch('web.css').then(r=>r.text())]);
  window.__selahWeb={study:typeof study==='string'?study:null,translations:Array.isArray(translations)?translations:[],id,relay,pared};
  const head='<meta charset="utf-8">',at=html.indexOf(head);
  if(at<0)throw Error('Unexpected page');
  const page=html.slice(0,at+head.length)
   +'<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#121a24"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png">'
   +'<script>'+shim+'<\/script>'+html.slice(at+head.length)+'<style id="web112">'+css+'</style>';
  document.open();document.write(page);document.close()
 }catch(e){
  say('Selah couldn’t open. Check your connection and try again.');
  const b=document.createElement('button');b.textContent='Try Again';b.onclick=()=>location.reload();
  document.getElementById('boot')?.append(b)
 }
})();
