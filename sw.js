// Lets the app open with no internet. Always tries the network first, so updates arrive by themselves.
const CACHE = 'edgebook-v4';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['app', 'blobs', 'charts', 'github', 'stats', 'store', 'ui', 'util'].map(f => `js/${f}.js`),
  ...['calendar', 'dashboard', 'journal', 'reports', 'settings', 'trades'].map(f => `js/views/${f}.js`),
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Only Edgebook's own old copies: other apps on the same github.io address keep theirs.
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('edgebook') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      if (res.ok) caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('index.html')))
  );
});
