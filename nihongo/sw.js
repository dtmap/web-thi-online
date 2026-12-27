/* Nihongo offline: app shell + bundle (chứa toàn bộ dữ liệu từ điển) + hero.
   Cache-first cho GET cùng origin trong /nihongo/, cập nhật nền khi có mạng. */
const CACHE = 'dtg-nihongo-v4';
const CORE = [
  './',
  './index.html',
  './assets/index-CiRU94fP.js',
  './assets/index-DgQMkBbe.css',
  './hero.js',
  './hero-m.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.pathname.includes('/nihongo/')) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
