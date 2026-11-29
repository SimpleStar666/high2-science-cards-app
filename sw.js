const CACHE = 'kc-cards-v2';
const CORE = [
  './', './index.html', './style.css', './app.js', './data.js',
  './manifest.json', './icon.svg', './katex.min.js', './katex.min.css'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => {
      // 预缓存 KaTeX 字体（仅 woff2）
      return fetch('./katex.min.css').then((r) => r.text()).then((css) => {
        const fonts = [...new Set((css.match(/fonts\/[A-Za-z0-9_-]+\.woff2/g) || []))].map((p) => './' + p);
        return c.addAll(fonts).catch(() => {});
      }).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((resp) => {
        if (resp && resp.ok && (resp.type === 'basic' || resp.type === 'opaque')) {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        }
        return resp;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
