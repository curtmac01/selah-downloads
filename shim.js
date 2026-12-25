// Selah on the web: stands in for the Mac and iPhone apps, so the shared Selah page runs in a browser.
// It runs before the page's own scripts. Study data, translations, commentaries and pictures stay in this
// browser (IndexedDB). Study AI goes through the Selah relay on the same site when it's there (relay), or
// straight to OpenAI, Claude or Gemini with the reader's own key, kept only in this browser (static).
(()=>{
 const W=window.__selahWeb||{},relay=W.relay!==false;
 // The whole app: the Mac layout on a computer-sized window, the iPhone layout (with audio) on phones and small windows.
 // A pared-down build (meta selah-pared) keeps only the Bible, audio, Study AI and Settings.
 const pared=!!W.pared,mac=!pared&&matchMedia('(min-width:900px)').matches;
 window.selahWeb=true;window.selahNT=false;window.selahCancel16=true;
 if(!mac)window.selahPhone=true;
 document.documentElement.classList.add('web112',relay?'relay112':'own112',...(mac?[]:['phone']),...(pared?['pared112']:[]));
 window.selahStored=W.study||null;
 window.selahTranslations=W.translations||[];
 if(relay&&/^[a-f0-9]{64}$/.test(W.id||''))window.selahDeviceID=W.id;
 const token=()=>localStorage.getItem('selah.web.device')||'';
 const base=new URL('./',document.baseURI||location.href).href;

 // One small database for everything the apps keep as files.
 let dbp;
 const db=()=>dbp||(dbp=new Promise((ok,no)=>{
  const q=indexedDB.open('selah.web',1);
  q.onupgradeneeded=()=>{for(const n of ['kv','translations','commentaries','gallery'])q.result.createObjectStore(n)};
  q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)
 }));
 const tx=async(store,write,job)=>{
  const d=await db();
  return new Promise((ok,no)=>{const t=d.transaction(store,write?'readwrite':'readonly'),r=job(t.objectStore(store));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error||Error('Storage unavailable'))})
 };
 const put=(store,key,value)=>tx(store,true,s=>s.put(value,key));
 const get=(store,key)=>tx(store,false,s=>s.get(key));
 const del=(store,key)=>tx(store,true,s=>s.delete(key));
 const keys=store=>tx(store,false,s=>s.getAllKeys());
 const delPrefix=async(store,prefix)=>{for(const k of await keys(store))if(String(k).startsWith(prefix))await del(store,k)};

 // Files: saving goes to Downloads, opening uses the browser's file picker.
 function download(name,blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true
 }
 function choose(accept,asBase64){
  return new Promise(ok=>{
   const f=document.createElement('input');f.type='file';f.accept=accept;let done=false;
   const finish=v=>{if(!done){done=true;ok(v)}};
   f.addEventListener('cancel',()=>finish(''));
   f.onchange=async()=>{
    const file=f.files[0];if(!file)return finish('');
    if(!asBase64)return finish(await file.text());
    if(file.size>25e6)return finish('');
    const r=new FileReader();r.onload=()=>finish(String(r.result).split(',')[1]||'');r.onerror=()=>finish('');r.readAsDataURL(file)
   };
   f.click()
  })
 }
 const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const open=url=>{try{const u=new URL(url);if(!/^https?:$/.test(u.protocol))return false;window.open(u.href,'_blank','noopener');return true}catch{return false}};
 const media=url=>new URL('media?u='+encodeURIComponent(url),base).href;

 // Some audio and Bible.com requests are refused by browsers from other sites. Those go through the
 // relay's small media pass-through on this site instead. Everything else goes out unchanged.
 const plain=window.fetch.bind(window);
 const always=['drive.usercontent.google.com','www.bible.com'],fallback=['bible.helloao.org','audio.bible.helloao.org','openbible.com'];
 if(relay)window.fetch=async(input,init)=>{
  let url;try{url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href)}catch{return plain(input,init)}
  const via=()=>plain(media(url.href),{signal:init?.signal,credentials:'omit',headers:init?.headers?.Range?{Range:init.headers.Range}:undefined});
  if(always.includes(url.hostname))return via();
  if(fallback.includes(url.hostname)){try{return await plain(input,init)}catch(e){if(e?.name==='AbortError')throw e;return via()}}
  return plain(input,init)
 };

 const teaching=['https://www.derekprince.com/en/resources/ma-4016-100','https://www.derekprince.com/en/resources/ma-1018-100','https://www.derekprince.com/en/resources/ma-1021-100','https://files.derekprince.com/resources/podcast/transcript/rp-r038-103-eng.pdf','https://pastorvlad.org/mindgames/','https://pastorvlad.org/spiritual-warfare/','https://pastorvlad.org/inthespirit/','https://pastorvlad.org/fastingweapon/'];
 const running=new Map(),keyed=['OpenAI','Claude','Gemini'];
 const stored=p=>{try{return localStorage.getItem('selah.web.key.'+p)||''}catch{return ''}};
 const offline='Apple Intelligence isn’t available in the web version. Study AI uses Selah’s built-in AI here.';

 async function study(body){
  const art=body.art===true,payload=body.payload||{},p=body.provider;
  let url,headers={'Content-Type':'application/json'};
  if(p==='Selah'){
   if(!relay)throw Error('Add your OpenAI key in Connect Study AI.');
   url=new URL(body.checkDevice?'check':art?(payload.images?'images/edits':'images/generations'):'responses',base).href;
   headers.Authorization='Bearer '+token();
  }else if(!relay&&keyed.includes(p)){
   // The reader's own key goes straight to that company. Nothing passes through Selah.
   const key=body.useKeychain?stored(p):String(body.key||'');
   if(!key)throw Error('Saved key not found. Add your '+p+' key in Connect Study AI.');
   if(p==='OpenAI'){url=art?(payload.images?'https://api.openai.com/v1/images/edits':'https://api.openai.com/v1/images/generations'):'https://api.openai.com/v1/responses';headers.Authorization='Bearer '+key}
   else if(p==='Claude'){url='https://api.anthropic.com/v1/messages';headers['x-api-key']=key;headers['anthropic-version']='2026-10-21';headers['anthropic-dangerous-direct-browser-access']='true';if(payload.fallbacks)headers['anthropic-beta']='server-side-fallback-2026-07-01'}
   else{const model=String(body.model||payload.model||'');if(!/^[a-z0-9][a-z0-9.-]{1,60}$/.test(model))throw Error('Invalid model');url='https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent';headers['x-goog-api-key']=key}
  }else throw Error(relay?'On the web, Study AI uses Selah’s built-in AI.':'Choose OpenAI, Claude or Gemini in Connect Study AI.');
  const controller=new AbortController();if(body.requestID)running.set(body.requestID,controller);
  try{
   const res=await plain(url,{method:'POST',signal:controller.signal,credentials:'omit',redirect:'error',headers,body:JSON.stringify(payload)});
   let data={};try{data=await res.json()}catch{}
   if(!data||typeof data!=='object'||Array.isArray(data))data={};
   data.selahStatus=res.status;return data
  }finally{if(body.requestID)running.delete(body.requestID)}
 }

 async function commentary(b){
  const id=String(b.id||''),part=String(b.part||'');
  switch(b.op){
   case 'list':{const out=[];for(const k of await keys('commentaries'))if(String(k).endsWith('/meta.json')){const v=await get('commentaries',k);if(typeof v==='string')out.push(v)}return out}
   case 'get':{const v=await get('commentaries',id+'/'+part);return typeof v==='string'?v:''}
   case 'put':if(typeof b.value!=='string')throw Error('Invalid commentary');await put('commentaries',id+'/'+part,b.value);return true
   case 'remove':await delPrefix('commentaries',id+'/');return true
   case 'fetch':{
    const u=new URL(String(b.value||''));
    if(u.protocol!=='https:'||u.hostname!=='raw.githubusercontent.com')throw Error('Unknown commentary source');
    const r=await plain(u.href,{credentials:'omit'});if(!r.ok)throw Error('Download failed');return r.text()
   }
   case 'export':return download(String(b.name||'Commentary.json'),new Blob([String(b.value||'')],{type:'application/json'}))
  }
  throw Error('Unknown commentary request')
 }

 async function gallery(b){
  if(b.op==='list'){const out=[];for(const k of await keys('gallery'))if(String(k).endsWith('/info')){const v=await get('gallery',k);if(v)out.push(v)}return out}
  const uid=String(b.uid||'');if(!/^[0-9a-f-]{36}$/i.test(uid))throw Error('Unknown image');
  if(b.op==='get'){const v=await get('gallery',uid+'/png');if(!v)throw Error('Missing image');return v}
  if(b.op==='add'){await put('gallery',uid+'/png',String(b.data||''));await put('gallery',uid+'/info',b.meta||{});return true}
  if(b.op==='remove'){await del('gallery',uid+'/png');await del('gallery',uid+'/info');return true}
  throw Error('Unknown gallery request')
 }

 async function handle(b){
  if(!b||typeof b!=='object')throw Error('Invalid request');
  switch(b.action||''){
   case '':return study(b);
   case 'cancel16':running.get(b.requestID)?.abort();return true;
   case 'study40':if(typeof b.value!=='string')throw Error('Invalid study');await put('kv','study',b.value);return true;
   case 'translation40':
    if(!/^[A-Z0-9]{1,8}$/.test(String(b.id||'')))throw Error('Unknown translation');
    if(b.op==='put'){await put('translations',b.id,String(b.value||''));return true}
    if(b.op==='remove'){await del('translations',b.id);return true}
    throw Error('Unknown translation request');
   case 'commentary50':return commentary(b);
   case 'gallery28':return gallery(b);
   case 'credential31':{
    const p=String(b.provider||'OpenAI');
    if(relay||!keyed.includes(p)){if(b.op==='has')return false;if(b.op==='remove')return true;throw Error('Keys aren’t saved in this version.')}
    if(b.op==='has')return !!stored(p);
    if(b.op==='remove'){localStorage.removeItem('selah.web.key.'+p);return true}
    const t=String(b.token||'');
    if(b.op==='save'){if(!t||t.length>=400||/\s/.test(t))throw Error('Invalid key');localStorage.setItem('selah.web.key.'+p,t);return true}
    throw Error('Unknown operation')
   }
   case 'deviceStatus32':return {state:'unsupported',message:offline};
   case 'device':return {issue:offline};
   case 'ollama32':return {running:false,installed:false};
   case 'openOllama32':return false;
   case 'probe':if(!navigator.onLine)throw Error('Network unavailable');return {status:200};
   case 'phoneUpdate57':{const r=await navigator.serviceWorker?.getRegistration?.();await r?.update?.();alert('Selah on the web updates itself each time it opens.');return true}
   case 'openLink52':case 'openBiblePlan':return open(String(b.url||''));
   case 'aiLink32':return open({OpenAI:'https://platform.openai.com/api-keys',Claude:'https://platform.claude.com/settings/keys',Gemini:'https://aistudio.google.com/apikey'}[b.name]||'');
   case 'selahTeaching':return teaching[b.index]?open(teaching[b.index]):false;
   case 'bibleDay':{
    const url=String(b.url||'');if(!/^https:\/\/www\.bible\.com\/reading-plans\/[0-9]+(?:-[a-zA-Z0-9_-]+)?\/day\/[0-9]+$/.test(url))throw Error('Invalid plan link');
    const r=await plain(relay?media(url):url,{credentials:'omit'});if(!r.ok)throw Error('Plan page unavailable');return r.text()
   }
   case 'votd58':{
    if(!relay)return [];
    try{const r=await plain(media('https://www.bible.com/verse-of-the-day'),{credentials:'omit'});if(!r.ok)return [];
     return [...(await r.text()).matchAll(/\/bible\/[0-9]+\/([1-3A-Z]{3}\.[0-9]+\.[0-9][0-9A-Z.+-]*)/g)].slice(0,40).map(m=>m[1])}catch{return []}
   }
   case 'appearance':{
    const color=b.light?'#f5f7fa':'#121a24';
    document.querySelectorAll('meta[name="theme-color"]').forEach(m=>m.content=color);
    return true
   }
   case 'saveArt':return download(String(b.name||'Selah.png'),new Blob([b64(String(b.value||''))],{type:'image/png'}));
   case 'exportPlans':return download(b.full?'Selah-Study-'+new Date().toISOString().slice(0,10)+'.json':'Selah-Plans.json',new Blob([String(b.value||'')],{type:'application/json'}));
   case 'importPlans':return choose('.json,application/json',false);
   case 'pickArt28':return choose('image/png',true);
   case 'copy':await navigator.clipboard.writeText(String(b.value||''));return true;
   case 'share':if(navigator.share){await navigator.share({text:String(b.value||'')});return true}await navigator.clipboard.writeText(String(b.value||''));return true;
   case 'haptic76':navigator.vibrate?.(8);return true;
   // The KJV recordings come from the KJV catalog in Audio Storage on the web.
   case 'importScourby':setTimeout(()=>window.audioStorage?.(),0);return '';
   case 'scourbyChapter':return null;
   case 'sync77':throw Error('Sync isn’t available in the web version.');
  }
  throw Error('Not available in the web version')
 }
 window.webkit={messageHandlers:{selah:{postMessage:b=>handle(b)}}};
 // Pared down: no Menu or Search tabs. Settings takes their place, beside Bible and Study AI.
 if(pared)document.addEventListener('DOMContentLoaded',()=>{
  const bar=document.getElementById('tabbar');if(!bar||document.getElementById('settings112'))return;
  const b=document.createElement('button');b.id='settings112';b.setAttribute('aria-label','Settings');
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  b.onclick=()=>{window.sub62?.(0);window.hub?.(6)};
  bar.prepend(b)
 });
 // Without the relay, Study AI starts on OpenAI, waiting for the reader's key, instead of Apple Intelligence.
 if(!relay)document.addEventListener('DOMContentLoaded',()=>{
  try{if(s.provider==='Device'||s.provider==='Selah'){s.provider='OpenAI';s.model=s.model&&models32.OpenAI.some(([id])=>id===s.model)?s.model:defaults32.OpenAI;save();update()}}catch{}
 });
 // Messages that say "this iPhone" or "this Mac" mean this browser here.
 document.addEventListener('DOMContentLoaded',()=>{
  const swap=t=>t.replace(/\bon [Tt]his (?:iPhone|Mac)\b/g,'in this browser').replace(/\b([Tt])his (?:iPhone|Mac)\b/g,'$1his browser').replace(/\b(?:iPhone|Mac)’s\b/g,'browser’s');
  const fix=n=>{
   if(n.nodeType===3){if(n.parentElement?.closest('#messages,textarea,script,style'))return;const v=swap(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v;return}
   if(n.nodeType!==1||n.closest?.('#messages'))return;
   const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);let x;while((x=w.nextNode()))fix(x)
  };
  fix(document.body);
  new MutationObserver(list=>{for(const m of list){if(m.type==='characterData')fix(m.target);else m.addedNodes.forEach(fix)}}).observe(document.body,{childList:true,subtree:true,characterData:true});
 });
})();
