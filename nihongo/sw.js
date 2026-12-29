/* Nihongo offline v10: index/sw network-first (không kẹt bản cũ), asset hash cache-first. */
const CACHE = 'dtg-nihongo-v10';
const CORE = ['./','./index.html','./assets/index-C_6N7PKr.js','./assets/index-CX9sRQkz.css','./enhance.js']; // hero theo thiết bị: runtime-cache khi tải thật, không precache cả 2 bản
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.pathname.includes('/nihongo/')) return;
  const isShell = e.request.mode === 'navigate' || url.pathname.endsWith('/nihongo/') || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/sw.js');
  if (isShell) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); }
      return res;
    }).catch(() => caches.match('./index.html', { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => {
    const net = fetch(e.request).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
