const V = 'ea-v5', A = ['./', 'index.html', 'style.css', 'app.js', 'excel.js', 'vendor/xlsx.full.min.js', 'manifest.webmanifest?v=2', 'icons/logo-v2-192.png', 'icons/logo-v2-512.png', 'icons/logo-v2-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.all(A.map(u => c.add(u).catch(() => { })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok) caches.open(V).then(c => c.put(e.request, r.clone())); return r; }).catch(() => hit);
    return hit || net;
  }));
});
