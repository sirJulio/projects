const CACHE = 'sharebus-step1-v1';
const FILES = ['./', './index.html','./manifest.json','./icon.svg','../shared/sharebus-evidence.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
 if (e.request.method !== 'GET' || !FILES.some(f => new URL(f,self.registration.scope).href === e.request.url)) return;
 e.respondWith((async () => {
   const c = await caches.open(CACHE);
   try { const r = await fetch(e.request); if (r.ok) await c.put(e.request,r.clone()); return r; }
   catch (_) { return (await c.match(e.request)) || Response.error(); }
 })());
});
