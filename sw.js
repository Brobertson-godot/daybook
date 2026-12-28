// Offline support: the app shell is cached; food lookups always go to the network.
const VERSION = 'daybook-v1.3.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/data.js', 'js/util.js', 'js/calc.js', 'js/ui.js', 'js/timer.js',
  'js/food-api.js', 'js/today.js', 'js/train.js', 'js/eat.js', 'js/progress.js', 'js/settings.js',
  'js/effort.js', 'js/swim.js', 'js/run.js', 'js/videos.js', 'js/plan.js', 'js/ift.js', 'js/fitbit.js',
  'js/skins.js', 'js/feedback.js', 'js/quicklog.js', 'js/poolside.js', 'js/mock.js', 'js/swipe.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's HTTP cache so an update never stores stale files.
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (location.hostname === 'localhost') return;                 // always fresh files while developing
  const url = new URL(req.url);
  if (url.hostname.endsWith('openfoodfacts.org')) return;       // live data, never cached

  const cacheable = url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$|unpkg\.com$|cdnjs\.cloudflare\.com$/.test(url.hostname);
  if (!cacheable) return;

  // Stale-while-revalidate: answer from cache instantly, refresh in the background.
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(req, { ignoreSearch: url.origin === location.origin });
    const network = fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(network); return cached; }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') return cache.match('index.html');
    return new Response('', { status: 504 });
  }));
});
