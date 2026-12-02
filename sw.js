// No skipWaiting/clients.claim: an in-progress lesson keeps one coherent app version.
const CACHE='career-clue30-shell-20261202-icon-3';
const FILES=['./','./index.html','./app-base.html','./report.js','./report.css','./storage.js','./safety.js','./safety.css','./pwa.js','./manifest.webmanifest','./privacy.html','./icons/icon-192-v3.png','./icons/icon-512-v3.png','./icons/icon-maskable-512-v3.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(FILES.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('career-clue30-shell-')&&name!==CACHE)await caches.delete(name);
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url),scope=new URL(self.registration.scope);
  if(event.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  const relative='./'+url.pathname.slice(scope.pathname.length);
  if(!FILES.includes(relative))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    return await cache.match(new URL(relative,scope).href) || fetch(event.request);
  })());
});
