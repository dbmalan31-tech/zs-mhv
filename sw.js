// Offline support: every file the app needs (including the slip-reading engine) is cached on first visit.
const VERSION = 'mhv-v50';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/db.js', 'js/store.js', 'js/calc.js', 'js/ui.js', 'js/ocr.js',
  'js/views-money.js', 'js/sync.js', 'js/poh.js', 'js/part91.js', 'js/forecast.js', 'js/maint.js', 'js/views-ops.js', 'js/views-docs.js', 'js/views-settings.js', 'js/views-extra.js', 'js/charts.js', 'js/views-convert.js', 'js/geo.js', 'js/banner.js', 'js/views-activity.js', 'js/views-export.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js',
  'vendor/tesseract/tesseract-core-simd-lstm.wasm.js', 'vendor/tesseract/tesseract-core-lstm.wasm.js',
  'vendor/tesseract/eng.traineddata.gz'
];

self.addEventListener('install', e => {
  // take over as soon as the new files are cached, so open apps don't keep running an old version
  // cache: 'reload' skips the browser's HTTP cache (GitHub Pages lets browsers keep files for 10 min),
  // so a new version never stores the previous version's files
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Cache first (instant + offline), then refresh the cache in the background when online.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    return res || (req.mode === 'navigate' ? cache.match('index.html') : new Response('', { status: 504 }));
  }));
});
