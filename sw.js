const base=new URL('./',self.location.href);
const cacheName='fliptape-'+base.pathname+'-v3';
const names=['./','./index.html','./style.css?v=3','./app.mjs?v=3','./core.mjs?v=3','./heritage.mjs?v=3','./heritage.css?v=3','./demo-anthem.ogg','./db.mjs','./icon.svg','./icon-192.png','./icon-512.png','./manifest.webmanifest','./demo-amber.mp3','./demo-violet.mp3','./demo-night.mp3','./demo-dawn.mp3'];
const allowed=new Set(names.map(p=>new URL(p,base).href));
self.addEventListener('install',ev=>ev.waitUntil(caches.open(cacheName).then(c=>c.addAll(names.map(p=>new Request(new URL(p,base),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',ev=>ev.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('fliptape-'+base.pathname+'-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',ev=>{
 const r=ev.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return;
 // No personal files ever enter Service Worker storage; only explicitly listed app files.
 if(r.mode==='navigate'){
  const fallback=()=>caches.open(cacheName).then(c=>c.match('./'));
  ev.respondWith(fetch(r).then(res=>res.ok?res:fallback()).catch(fallback));return;
 }
 if(!allowed.has(u.href))return;
 ev.respondWith(caches.open(cacheName).then(async c=>{
  const hit=await c.match(u.href);if(!hit)return fetch(r);
  const range=r.headers.get('Range');
  if(!range)return hit;
  const bytes=await hit.arrayBuffer(),m=/^bytes=(\d*)-(\d*)$/.exec(range),n=bytes.byteLength;
  let start=m?.[1]?Number(m[1]):Math.max(0,n-Number(m?.[2])),end=m?.[1]&&m?.[2]?Math.min(n-1,Number(m[2])):n-1;
  if(!m||!Number.isFinite(start)||!Number.isFinite(end)||start>=n||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}});
  return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Range':'bytes '+start+'-'+end+'/'+n,'Content-Length':String(end-start+1),'Content-Type':hit.headers.get('Content-Type')??'audio/mpeg','Accept-Ranges':'bytes'}});
 }));
});
