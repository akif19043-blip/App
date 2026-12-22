// Offline support. The shell is cached on install; surah files are cached the
// first time they are read, so whatever was opened once opens without internet.
// Bump VERSION whenever a shipped file changes.
const VERSION = 'kuran-13';
const SHELL = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'data/meta.json', 'data/1.json', 'data/ses.json', 'data/gunler.json',
  'img/icon.svg', 'img/cini.svg', 'fonts/scheherazade-new-500.woff2',
  'fonts/alegreya-latin-wght-normal.woff2', 'fonts/alegreya-latin-ext-wght-normal.woff2',
  'fonts/alegreya-latin-wght-italic.woff2', 'fonts/alegreya-latin-ext-wght-italic.woff2',
  'fonts/alegreya-sans-latin-400-normal.woff2', 'fonts/alegreya-sans-latin-ext-400-normal.woff2',
  'fonts/alegreya-sans-latin-500-normal.woff2', 'fonts/alegreya-sans-latin-ext-500-normal.woff2',
  'fonts/alegreya-sans-latin-700-normal.woff2', 'fonts/alegreya-sans-latin-ext-700-normal.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kuran-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // recitation streams straight from its host
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && res.status === 200) cache.put(e.request, res.clone());
    return res;
  }));
});
