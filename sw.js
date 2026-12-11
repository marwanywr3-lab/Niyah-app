// نيّة — خدمة العمل بدون إنترنت
const VERSION = 'nia-v15';
const SHELL = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'review-core.js',
  'review.js',
  'adhkar.js',
  'share.js',
  'data/adhkar.json',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-180.png',
  'fonts/ui/amiri-arabic-400-normal.woff2',
  'fonts/ui/amiri-arabic-700-normal.woff2',
  'data/index.json',
  'data/font-map.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// cache-first for pages and fonts (they never change), network for the rest
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      try {
        const res = await fetch(e.request);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      } catch (err) {
        return hit || Response.error();
      }
    })
  );
});
