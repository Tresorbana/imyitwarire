const STATIC_CACHE='imyitwarire-static-v1';
const PRECACHE=['/offline.html','/icons/icon-192.png','/icons/icon-512.png'];

self.addEventListener('install',event=>{
 event.waitUntil(caches.open(STATIC_CACHE).then(cache=>cache.addAll(PRECACHE)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('imyitwarire-static-')&&key!==STATIC_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(url.pathname.startsWith('/api/'))return;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).catch(()=>caches.match('/offline.html')));
  return;
 }
 if(!/\.(?:css|js|png|svg|webp|woff2|webmanifest)$/i.test(url.pathname))return;
 event.respondWith(caches.match(request).then(cached=>{
  if(cached)return cached;
  return fetch(request).then(async response=>{
   if(response.ok&&response.type==='basic'&&response.headers.get('Cache-Control')!=='no-store'){
    const copy=response.clone();await caches.open(STATIC_CACHE).then(cache=>cache.put(request,copy));
   }
   return response;
  });
 }));
});
